import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { execText, exec as defaultExec, type Exec } from '../../tools/exec.ts';
import { videoSeconds } from '../../tools/image.ts';
import { describeAction, type Action } from '../play/actions.ts';
import type { Segment } from '../play/recorder.ts';

export type Frame = { file: string; t: number; caption: string };
export type LoggedAction = { t: number; action?: Action; event?: string; goal?: string };

/** Frames per second that keeps the whole recording under `maxFrames`. */
export const samplingRate = (totalSeconds: number, fps: number, maxFrames: number) => Math.min(fps, maxFrames / Math.max(1, totalSeconds));

/** What the agent did around a moment, so a frame's caption explains the change it shows. */
export const actionNear = (actions: LoggedAction[], t: number, windowMs = 1500) => {
  let best: LoggedAction | undefined;
  for (const entry of actions) {
    if (!entry.action || Math.abs(entry.t - t) > windowMs) continue;
    if (!best || Math.abs(entry.t - t) < Math.abs(best.t - t)) best = entry;
  }
  return best?.action ? describeAction(best.action) : '';
};

export const readActions = async (file: string): Promise<LoggedAction[]> =>
  existsSync(file)
    ? (await readFile(file, 'utf8'))
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as LoggedAction)
    : [];

/** Recordings dropped in by hand have no clock of their own: they are laid end to end. */
export const handRecordings = async (dir: string, ffmpeg: string, run: Exec = defaultExec): Promise<Segment[]> => {
  if (!existsSync(dir)) return [];
  const files = (await readdir(dir)).filter((file) => /\.(mp4|mov|mkv|webm)$/i.test(file)).sort();
  const segments: Segment[] = [];
  let at = 0;
  for (const file of files) {
    const seconds = await videoSeconds(ffmpeg, join(dir, file), run);
    segments.push({ file: join(dir, file), startMs: at, endMs: at + seconds * 1000 });
    at += seconds * 1000;
  }
  return segments;
};

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** Samples one recording at `rate` fps, optionally only between two times on the run clock. */
export const sampleFrames = async (
  ffmpeg: string,
  segment: Segment,
  rate: number,
  prefix: string,
  actions: LoggedAction[],
  range?: { fromMs: number; toMs: number },
  run: Exec = defaultExec,
): Promise<Frame[]> => {
  const fromMs = Math.max(segment.startMs, range?.fromMs ?? segment.startMs);
  const toMs = Math.min(segment.endMs, range?.toMs ?? segment.endMs);
  if (toMs <= fromMs) return [];
  const offset = (fromMs - segment.startMs) / 1000;
  await execText(
    run,
    ffmpeg,
    ['-v', 'error', '-y', '-ss', String(offset), '-t', String((toMs - fromMs) / 1000), '-i', segment.file, '-vf', `fps=${rate},scale=480:-2`, '-q:v', '5', `${prefix}-%05d.jpg`],
    { timeoutMs: 10 * 60_000 },
  );
  const name = basename(prefix);
  const files = (await readdir(dirname(prefix))).filter((file) => file.startsWith(`${name}-`) && file.endsWith('.jpg')).sort();
  return files.map((file, i) => {
    const t = fromMs + (i * 1000) / rate;
    const did = actionNear(actions, t);
    return { file: join(dirname(prefix), file), t, caption: `${seconds(t)}${did ? ` ${did}` : ''}` };
  });
};
