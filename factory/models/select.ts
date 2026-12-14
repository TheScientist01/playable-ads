import type { BackendName, Env, FactoryConfig, ModelChoice, Role } from '../config.ts';
import { exec as defaultExec, type Exec } from '../tools/exec.ts';
import { claudeCli, cursorCli } from './cli-backends.ts';
import { anthropicApi, geminiApi, openaiApi } from './http-backends.ts';
import type { Model } from './model.ts';

export type Availability = { claudeCli: boolean; cursorCli: boolean; env: Env };

const geminiKey = (env: Env) => env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY;

export const backendAvailable = (backend: BackendName, availability: Availability) => {
  switch (backend) {
    case 'claude-cli':
      return availability.claudeCli;
    case 'cursor-cli':
      return availability.cursorCli;
    case 'anthropic':
      return Boolean(availability.env.ANTHROPIC_API_KEY);
    case 'openai':
      return Boolean(availability.env.OPENAI_API_KEY);
    case 'gemini':
      return Boolean(geminiKey(availability.env));
  }
};

export const pickChoice = (role: Role, choices: ModelChoice[], availability: Availability) => {
  const choice = choices.find((candidate) => backendAvailable(candidate.backend, availability));
  if (!choice) {
    const tried = choices.map((candidate) => `${candidate.backend}:${candidate.model}`).join(', ');
    throw new Error(`No model available for "${role}" (tried ${tried}). Run \`pnpm factory doctor\`.`);
  }
  return choice;
};

export const buildModel = (choice: ModelChoice, env: Env, run: Exec = defaultExec, fetcher: typeof fetch = fetch): Model => {
  switch (choice.backend) {
    case 'claude-cli':
      return claudeCli(choice.model, run);
    case 'cursor-cli':
      return cursorCli(choice.model, run);
    case 'anthropic':
      return anthropicApi(choice.model, env.ANTHROPIC_API_KEY ?? '', fetcher);
    case 'openai':
      return openaiApi(choice.model, env.OPENAI_API_KEY ?? '', fetcher);
    case 'gemini':
      return geminiApi(choice.model, geminiKey(env) ?? '', fetcher);
  }
};

const works = async (run: Exec, command: string, args: string[], loggedOut?: RegExp) => {
  try {
    const result = await run(command, args, { timeoutMs: 30_000 });
    const text = `${result.stdout.toString('utf8')}\n${result.stderr}`;
    return result.code === 0 && !(loggedOut && loggedOut.test(text));
  } catch {
    return false;
  }
};

export const detectAvailability = async (env: Env, run: Exec = defaultExec): Promise<Availability> => ({
  claudeCli: await works(run, 'claude', ['--version']),
  cursorCli: await works(run, 'cursor-agent', ['status'], /not (logged|authenticated)|authentication required/i),
  env,
});

export type ModelPicker = (role: Role) => Model;

export const modelPicker = (config: FactoryConfig, availability: Availability, run: Exec = defaultExec): ModelPicker => (role) =>
  buildModel(pickChoice(role, config.models[role], availability), availability.env, run);
