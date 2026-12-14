import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FACTORY } from './run/paths.ts';

export type Role = 'play' | 'asset' | 'video' | 'code';
export type BackendName = 'claude-cli' | 'cursor-cli' | 'anthropic' | 'openai' | 'gemini';
export type ModelChoice = { backend: BackendName; model: string };

export type FactoryConfig = {
  /** Per role, the models to try in order; the first whose backend is available is used. */
  models: Record<Role, ModelChoice[]>;
  emulator: { avd: string; image: string; device: string; bootTimeoutSeconds: number };
  play: {
    maxSteps: number;
    maxMinutes: number;
    rounds: number;
    stuckRepeats: number;
    segmentSeconds: number;
    /** Screenshots are scaled to this width before a model sees them. */
    modelImageWidth: number;
    settleMs: number;
  };
  harvest: { maxFileMb: number; maxTotalMb: number };
  catalog: { minSide: number; batch: number };
  understand: { fps: number; maxFrames: number; moments: number };
  verify: { maxBytes: number };
};

export type Env = Record<string, string | undefined>;

export const parseEnv = (text: string): Env => {
  const env: Env = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || line.trimStart().startsWith('#')) continue;
    env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return env;
};

export const loadConfig = (dir = FACTORY): FactoryConfig => JSON.parse(readFileSync(join(dir, 'factory.config.json'), 'utf8'));

/** `factory/.env.local` under the process environment, which wins. */
export const loadEnv = (dir = FACTORY, base: Env = process.env): Env => {
  const file = join(dir, '.env.local');
  return { ...(existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}), ...base };
};
