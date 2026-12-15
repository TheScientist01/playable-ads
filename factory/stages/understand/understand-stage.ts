import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

import { completeJson } from '../../models/json.ts';
import { recording, totalCost, type Usage } from '../../models/model.ts';
import type { RunPaths } from '../../run/paths.ts';
import type { StageRunner } from '../../run/pipeline.ts';
import { hasManifest, readManifest, writeManifest } from '../../run/state.ts';
import { need } from '../../tools/sdk.ts';
import { makeSheets, type Catalog, type CatalogManifest } from '../catalog/catalog-stage.ts';
import type { PlayManifest } from '../play/play-stage.ts';
import type { Segment } from '../play/recorder.ts';
import { handRecordings, readActions, sampleFrames, samplingRate, type Frame } from './frames.ts';
import { catalogLines, momentsMarkdown, momentsPrompt, parseMoments, specPrompt, type Moment } from './prompts.ts';

export type UnderstandManifest = { moment: Moment; pick: number; specFile: string; frames: Frame[]; usage: { calls: number; costUsd: number } };

const FRAME_SHEET = { cols: 4, rows: 4, cell: 320 };
const SPEC_SHEET = { cols: 4, rows: 3, cell: 480 };
const SPEC_FRAMES = 72;
const MIN_BEAT_FRAMES = 8;

export const momentsFile = (paths: RunPaths) => paths.stage('understand', 'moments.json');
export const pickFile = (paths: RunPaths) => paths.stage('understand', 'pick.json');

/** The recordings to understand, and whether they are the agent's own (so its action log lines up with them). */
export const recordingsOf = async (paths: RunPaths, ffmpeg: string): Promise<{ segments: Segment[]; agent: boolean }> => {
  const recorded = hasManifest(paths, 'play') ? (await readManifest<PlayManifest>(paths, 'play')).segments : [];
  const byHand = await handRecordings(paths.stage('play', 'recordings'), ffmpeg);
  // A video someone added on purpose beats whatever the agent recorded before it gave up.
  const added = byHand.filter((segment) => !recorded.some((own) => basename(own.file) === basename(segment.file)));
  const kept = recorded.filter((segment) => existsSync(segment.file));
  return added.length || !kept.length ? { segments: added, agent: false } : { segments: kept, agent: true };
};

export const understandStage: StageRunner = async ({ run, paths, config, tools, models, log }) => {
  const ffmpeg = need(tools, 'ffmpeg');
  const { segments, agent } = await recordingsOf(paths, ffmpeg);
  if (!segments.length) throw new Error(`No recordings in ${paths.stage('play', 'recordings')}.`);
  const actions = agent ? await readActions(paths.stage('play', 'actions.jsonl')) : [];
  const totalSeconds = segments.reduce((sum, segment) => sum + (segment.endMs - segment.startMs) / 1000, 0);
  const framesDir = paths.stage('understand', 'frames');
  await mkdir(framesDir, { recursive: true });
  const usage: Usage[] = [];
  const model = recording(models('video'), usage);
  const waiting = (moments: Moment[]) => ({
    status: 'waiting' as const,
    note: `Checkpoint 1: pick a storyboard in ${paths.stage('understand', 'moments.md')}, then \`pnpm factory pick ${run.id} <1-${moments.length}>\`.`,
  });

  if (!existsSync(momentsFile(paths))) {
    const rate = samplingRate(totalSeconds, config.understand.fps, config.understand.maxFrames);
    const frames: Frame[] = [];
    for (const [i, segment] of segments.entries()) {
      frames.push(...(await sampleFrames(ffmpeg, segment, rate, `${framesDir}/overview-${String(i + 1).padStart(3, '0')}`, actions)));
    }
    log(`  ${frames.length} frames from ${Math.round(totalSeconds)} s of recording; asking ${model.name} for storyboards`);
    const sheets = await makeSheets(tools, paths.stage('understand', 'frames', 'overview-sheet'), frames.map(({ file, caption }) => ({ file, caption })), FRAME_SHEET);
    const moments = await completeJson(
      model,
      { prompt: momentsPrompt(config.understand.moments, totalSeconds), images: sheets.map((path) => ({ path })) },
      (value) => parseMoments(value, totalSeconds + 1),
    );
    await writeFile(momentsFile(paths), JSON.stringify(moments, null, 2));
    await writeFile(paths.stage('understand', 'moments.md'), momentsMarkdown(moments, run.id));
    return waiting(moments);
  }

  const moments = JSON.parse(await readFile(momentsFile(paths), 'utf8')) as Moment[];
  if (!existsSync(pickFile(paths))) return waiting(moments);
  const pick = (JSON.parse(await readFile(pickFile(paths), 'utf8')) as { pick: number }).pick;
  const moment = moments[pick - 1];
  if (!moment) throw new Error(`There is no storyboard ${pick}; pick 1–${moments.length}.`);
  if (!moment.beats?.length) throw new Error('These moments predate storyboards; delete understand/moments.json and resume to propose storyboards.');

  const frames: Frame[] = [];
  for (const [b, beat] of moment.beats.entries()) {
    const range = { fromMs: beat.startSec * 1000, toMs: beat.endSec * 1000 };
    const wanted = Math.max(MIN_BEAT_FRAMES, Math.round((SPEC_FRAMES * beat.adSec) / moment.adSeconds));
    const rate = Math.min(4, wanted / Math.max(1, beat.endSec - beat.startSec));
    for (const [i, segment] of segments.entries()) {
      const prefix = `${framesDir}/beat-${String(b + 1).padStart(2, '0')}-${String(i + 1).padStart(3, '0')}`;
      frames.push(...(await sampleFrames(ffmpeg, segment, rate, prefix, actions, range)));
    }
  }
  if (!frames.length) throw new Error(`The recording has no frames in the beats of "${moment.title}".`);
  const catalog = JSON.parse(await readFile((await readManifest<CatalogManifest>(paths, 'catalog')).file, 'utf8')) as Catalog;
  const sheets = await makeSheets(tools, paths.stage('understand', 'frames', 'moment-sheet'), frames.map(({ file, caption }) => ({ file, caption })), SPEC_SHEET);
  log(`  writing the spec for "${moment.title}" from ${frames.length} frames`);
  const answer = await model.complete({ prompt: specPrompt(moment, catalogLines(catalog), catalog.screenBackup), images: sheets.map((path) => ({ path })), maxTokens: 16000 });
  const specFile = paths.stage('understand', 'spec.md');
  await writeFile(specFile, `# ${moment.title}\n\n${answer.text.trim()}\n`);
  await writeManifest(paths, 'understand', { moment, pick, specFile, frames, usage: { calls: usage.length, costUsd: totalCost(usage) } } satisfies UnderstandManifest);
  return { status: 'done', note: `spec for "${moment.title}"` };
};
