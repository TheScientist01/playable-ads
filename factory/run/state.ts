import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { REPO, RUNS, STAGES, runPaths, type RunPaths, type Stage } from './paths.ts';

export type StageStatus = 'pending' | 'running' | 'done' | 'failed' | 'waiting';

export type StageState = {
  status: StageStatus;
  startedAt?: string;
  endedAt?: string;
  error?: string;
  /** What a waiting stage needs from a person, or how a stage was completed by hand. */
  note?: string;
};

export type FetchSource = 'google-play' | 'apk-pure';

export type RunOptions = {
  source?: FetchSource;
  apkDir?: string;
  maxSteps?: number;
  maxMinutes?: number;
};

export type RunState = {
  id: string;
  package: string;
  slug: string;
  createdAt: string;
  options: RunOptions;
  stages: Record<Stage, StageState>;
};

const GENERIC = new Set(['com', 'org', 'net', 'io', 'co', 'android', 'game', 'games', 'mobile', 'app', 'free', 'adk', 'global', 'gp', 'google']);

/** A short folder name for the game: `com.nexonm.dominations.adk` → `dominations`. */
export const slugFor = (pkg: string) => {
  const parts = pkg.toLowerCase().split('.').filter((part) => part && !GENERIC.has(part));
  const name = (parts.at(-1) ?? pkg).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return name || 'game';
};

/** A slug that does not collide with a game already in the repo. */
export const freeSlug = (wanted: string, taken: (slug: string) => boolean) => {
  if (!taken(wanted)) return wanted;
  for (let n = 2; ; n++) if (!taken(`${wanted}-${n}`)) return `${wanted}-${n}`;
};

const stamp = (date: Date) => date.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');

export const createRun = async (pkg: string, options: RunOptions & { slug?: string }, at = new Date(), base = RUNS) => {
  if (!/^[A-Za-z][\w]*(\.[A-Za-z0-9_]+)+$/.test(pkg)) throw new Error(`Not an Android package id: ${pkg}`);
  const { slug: wanted, ...rest } = options;
  const id = `${stamp(at)}-${Math.random().toString(36).slice(2, 6)}`;
  const state: RunState = {
    id,
    package: pkg,
    slug: freeSlug(wanted ?? slugFor(pkg), (slug) => existsSync(join(REPO, 'games', slug))),
    createdAt: at.toISOString(),
    options: rest,
    stages: Object.fromEntries(STAGES.map((stage) => [stage, { status: 'pending' }])) as Record<Stage, StageState>,
  };
  const paths = runPaths(join(base, pkg, id));
  await saveRun(paths, state);
  return { state, paths };
};

export const loadRun = async (paths: RunPaths): Promise<RunState> => JSON.parse(await readFile(paths.state, 'utf8'));

export const saveRun = async (paths: RunPaths, state: RunState) => {
  await mkdir(paths.root, { recursive: true });
  await writeFile(paths.state, `${JSON.stringify(state, null, 2)}\n`);
};

/** A run folder from a path or a run id. */
export const findRun = async (ref: string, base = RUNS): Promise<RunPaths> => {
  if (existsSync(join(ref, 'run.json'))) return runPaths(ref);
  const matches: string[] = [];
  if (ref && existsSync(base)) {
    for (const pkg of await readdir(base)) {
      if (!existsSync(join(base, pkg))) continue;
      for (const id of await readdir(join(base, pkg)).catch(() => [])) {
        const root = join(base, pkg, id);
        if (id === ref && existsSync(join(root, 'run.json'))) return runPaths(root);
        if (id.endsWith(ref) && existsSync(join(root, 'run.json'))) matches.push(root);
      }
    }
  }
  if (matches.length === 1) return runPaths(matches[0]);
  if (matches.length > 1) throw new Error(`${ref} matches ${matches.length} runs; use more of the id`);
  throw new Error(`No run ${ref}`);
};

export const nextStage = (state: RunState): Stage | null => STAGES.find((stage) => state.stages[stage].status !== 'done') ?? null;

export const setStage = (state: RunState, stage: Stage, patch: Partial<StageState>) => {
  state.stages[stage] = { ...state.stages[stage], ...patch };
};

export const writeManifest = async (paths: RunPaths, stage: Stage, data: unknown) => {
  const file = paths.stage(stage, 'manifest.json');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
};

export const readManifest = async <T>(paths: RunPaths, stage: Stage): Promise<T> => {
  const file = paths.stage(stage, 'manifest.json');
  if (!existsSync(file)) throw new Error(`The ${stage} stage has no manifest yet.`);
  return JSON.parse(await readFile(file, 'utf8'));
};

export const hasManifest = (paths: RunPaths, stage: Stage) => existsSync(paths.stage(stage, 'manifest.json'));
