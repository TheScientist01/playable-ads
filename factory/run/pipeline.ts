import { mkdir } from 'node:fs/promises';

import type { Env, FactoryConfig } from '../config.ts';
import type { ModelPicker } from '../models/select.ts';
import type { Tools } from '../tools/sdk.ts';
import type { RunPaths, Stage } from './paths.ts';
import { loadRun, nextStage, saveRun, setStage, type RunState } from './state.ts';

export type StageContext = {
  run: RunState;
  paths: RunPaths;
  config: FactoryConfig;
  env: Env;
  tools: Tools;
  /** The model for a role, from the config and what is available on this machine. */
  models: ModelPicker;
  log: (message: string) => void;
  /** Persists `run` mid-stage, e.g. after a checkpoint answer is recorded. */
  save: () => Promise<void>;
};

export type StageResult = { status: 'done'; note?: string } | { status: 'waiting'; note: string };
export type StageRunner = (context: StageContext) => Promise<StageResult>;
export type Runners = Record<Stage, StageRunner>;

export type PipelineOutcome = { run: RunState; stoppedAt: Stage | null; reason: 'finished' | 'waiting' | 'failed' };

export const runPipeline = async (
  paths: RunPaths,
  runners: Runners,
  base: Pick<StageContext, 'config' | 'env' | 'tools' | 'models' | 'log'>,
  now = () => new Date(),
): Promise<PipelineOutcome> => {
  const run = await loadRun(paths);
  const save = () => saveRun(paths, run);
  for (let stage = nextStage(run); stage; stage = nextStage(run)) {
    if (run.stages[stage].status === 'waiting') return { run, stoppedAt: stage, reason: 'waiting' };
    setStage(run, stage, { status: 'running', startedAt: now().toISOString(), endedAt: undefined, error: undefined, note: undefined });
    await save();
    base.log(`▶ ${stage}`);
    try {
      await mkdir(paths.stage(stage), { recursive: true });
      const result = await runners[stage]({ ...base, run, paths, save });
      setStage(run, stage, { status: result.status, endedAt: now().toISOString(), note: result.note });
      await save();
      if (result.status === 'waiting') return { run, stoppedAt: stage, reason: 'waiting' };
    } catch (error) {
      setStage(run, stage, { status: 'failed', endedAt: now().toISOString(), error: error instanceof Error ? error.message : String(error) });
      await save();
      return { run, stoppedAt: stage, reason: 'failed' };
    }
  }
  return { run, stoppedAt: null, reason: 'finished' };
};

/** Marks a stage as completed by a person, e.g. a recording dropped in by hand instead of the agent playing. */
export const completeByHand = (run: RunState, stage: Stage, note: string, now = new Date()) =>
  setStage(run, stage, { status: 'done', endedAt: now.toISOString(), error: undefined, note });
