import { join, resolve } from 'node:path';

export const REPO = resolve(import.meta.dirname, '..', '..');
export const FACTORY = join(REPO, 'factory');
export const RUNS = join(FACTORY, 'runs');

export const STAGES = ['fetch', 'play', 'harvest', 'extract', 'catalog', 'understand', 'generate', 'verify'] as const;
export type Stage = (typeof STAGES)[number];

export type RunPaths = {
  root: string;
  state: string;
  /** A path inside a stage's folder. */
  stage: (stage: Stage, ...parts: string[]) => string;
};

export const runPaths = (root: string): RunPaths => ({
  root,
  state: join(root, 'run.json'),
  stage: (stage, ...parts) => join(root, stage, ...parts),
});
