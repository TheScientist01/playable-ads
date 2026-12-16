import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import type { Stage } from '../factory/run/paths.ts';
import type { StageState } from '../factory/run/state.ts';
import type { Moment } from '../factory/stages/understand/prompts.ts';
import type { VerifyManifest } from '../factory/stages/verify/verify-stage.ts';
import { readJson, type FactoryRun, type StudioRun } from './runs.ts';

export type Status = 'uploading' | 'queued' | 'running' | 'storyboards' | 'ready' | 'failed' | 'interrupted';

/** The steps a person sees. Play and harvest are the device path; a run here always brings its own video. */
export const STEPS: { stage: Stage; label: string }[] = [
  { stage: 'fetch', label: 'Reading the APK' },
  { stage: 'extract', label: "Pulling out the game's art" },
  { stage: 'catalog', label: 'Sorting and labelling the art' },
  { stage: 'understand', label: 'Watching your video' },
  { stage: 'generate', label: 'Building the playable' },
  { stage: 'verify', label: 'Testing it on six screen sizes' },
];

export type StepView = { label: string; status: StageState['status']; seconds?: number; note?: string };
export type Storyboard = Pick<Moment, 'title' | 'why' | 'loop' | 'adSeconds'> & { beats: { title: string; adSec: number; viewer: string }[] };

export type RunView = {
  id: string;
  game: string;
  createdAt: string;
  status: Status;
  queuePosition?: number;
  uploads: { apk?: { name: string; bytes: number }; video?: { name: string; bytes: number } };
  steps: StepView[];
  storyboards?: Storyboard[];
  result?: { playable?: string; download?: string; shots: string[]; checks: { name: string; ok: boolean }[]; passed: boolean; costUsd?: number };
  error?: string;
};

/** The single-file ad the factory exported for this run. */
export const playablePath = (workspace: string, factory: FactoryRun) => join(workspace, 'dist', `${factory.state.slug}-playable.html`);

const SHOT = /^[a-z0-9-]+-(start|mid|end)\.png$/;
export const isShotName = (name: string) => SHOT.test(name);

const seconds = (state: StageState) => {
  if (!state.startedAt) return undefined;
  const end = state.endedAt ? Date.parse(state.endedAt) : Date.now();
  return Math.max(0, Math.round((end - Date.parse(state.startedAt)) / 1000));
};

/** Problems a person can act on, from whatever a provider or tool said. */
const HINTS: [RegExp, string][] = [
  [/credit balance|billing|quota|insufficient/i, 'The model account is out of credit or over its quota.'],
  [/\b401\b|\b403\b|invalid.{0,20}(api.?key|x-api-key)|authentication/i, 'A model provider rejected the API key.'],
  [/\b429\b|rate.?limit/i, 'A model provider is rate limiting this key. Retry in a few minutes.'],
  [/overloaded|\b529\b|\b503\b/i, 'The model provider is overloaded right now. Retry in a few minutes.'],
  [/No model available/i, 'None of the given keys can do this step.'],
];

/** A failure as the user may read it: a known cause, or the first line with every server path taken out. */
export const publicError = (stage: Stage | null, error: string, hidden: string[]) => {
  const hint = HINTS.find(([pattern]) => pattern.test(error))?.[1];
  if (hint) return hint;
  // The code agent's and the checks' own words talk about the source: they stay on the server.
  if (stage === 'generate') return 'The code agent stopped before the playable was finished. Retry, or try another storyboard or a clearer video.';
  if (stage === 'verify') return 'The playable could not be checked. Retry to build and check it again.';
  return scrub(error.split('\n').find((part) => part.trim()) ?? error, hidden);
};

/** One line with the given server paths, and anything else shaped like a path, taken out. */
export const scrub = (text: string, hidden: string[]) =>
  hidden
    .reduce((out, path) => out.split(path).join('…'), text)
    .replace(/\/?[\w.-]+(\/[\w.-]+)+/g, '…')
    .slice(0, 240);

export type ViewInput = {
  run: StudioRun;
  factory: FactoryRun | null;
  running: boolean;
  queuePosition: number;
  workspace: string;
  base: string;
};

export const runView = async ({ run, factory, running, queuePosition, workspace, base }: ViewInput): Promise<RunView> => {
  const view: RunView = {
    id: run.id,
    game: run.game.name,
    createdAt: run.createdAt,
    status: 'uploading',
    uploads: Object.fromEntries(Object.entries(run.uploads).map(([kind, upload]) => [kind, { name: upload.name, bytes: upload.bytes }])),
    steps: STEPS.map(({ label }) => ({ label, status: 'pending' })),
  };
  if (queuePosition) view.queuePosition = queuePosition;
  if (factory) {
    view.steps = STEPS.map(({ stage, label }) => {
      const state = factory.state.stages[stage];
      const note = state.status === 'done' && stage === 'extract' && state.note ? scrub(state.note, [workspace]) : '';
      // The factory's approval checkpoint: here the user approves by downloading.
      const status = stage === 'verify' && state.status === 'waiting' ? 'done' : state.status;
      return { label, status, seconds: seconds(state), ...(note ? { note } : {}) };
    });
  }
  const stages = factory?.state.stages;
  const failed = stages ? STEPS.find(({ stage }) => stages[stage].status === 'failed')?.stage : undefined;
  const stuck = stages ? STEPS.find(({ stage }) => stages[stage].status === 'running')?.stage : undefined;

  if (queuePosition) view.status = 'queued';
  else if (running) view.status = 'running';
  else if (!run.startedAt) view.status = 'uploading';
  else if (failed) {
    view.status = 'failed';
    view.error = publicError(failed, stages![failed].error ?? '', [workspace]);
  } else if (stuck) {
    view.status = 'interrupted';
    view.error = 'The server restarted while this step was running. Retry to continue from it.';
  } else if (stages?.verify.status === 'waiting' || stages?.verify.status === 'done') view.status = 'ready';
  else if (stages?.understand.status === 'waiting') view.status = 'storyboards';
  else if (run.error) {
    view.status = 'failed';
    view.error = publicError(null, run.error, [workspace]);
  } else view.status = 'running';

  if (factory && (view.status === 'storyboards' || stages?.understand.status === 'waiting')) {
    const file = join(factory.root, 'understand', 'moments.json');
    if (existsSync(file)) {
      const moments = await readJson<Moment[]>(file);
      view.storyboards = moments.map((moment) => ({
        title: moment.title,
        why: moment.why,
        loop: moment.loop,
        adSeconds: moment.adSeconds,
        beats: (moment.beats ?? []).map((beat) => ({ title: beat.title, adSec: beat.adSec, viewer: beat.viewer })),
      }));
    }
  }

  if (factory && view.status === 'ready') {
    const manifest = join(factory.root, 'verify', 'manifest.json');
    const verified = existsSync(manifest) ? await readJson<VerifyManifest>(manifest) : null;
    const shotsDir = join(factory.root, 'verify', 'shots');
    const shots = existsSync(shotsDir) ? (await readdir(shotsDir)).filter(isShotName).sort() : [];
    const generated = join(factory.root, 'generate', 'manifest.json');
    const costUsd = existsSync(generated) ? (await readJson<{ costUsd?: number }>(generated)).costUsd : undefined;
    const exported = existsSync(playablePath(workspace, factory));
    view.result = {
      ...(exported ? { playable: `${base}/playable`, download: `${base}/playable?download=1` } : {}),
      shots: shots.map((name) => `${base}/shots/${name}`),
      checks: (verified?.gates ?? []).map((gate) => ({ name: gate.name, ok: gate.ok })),
      passed: verified?.passed ?? false,
      ...(costUsd ? { costUsd } : {}),
    };
  }
  return view;
};
