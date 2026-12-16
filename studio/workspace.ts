import { cp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';

import type { FactoryConfig, ModelChoice, Role } from '../factory/config.ts';

/**
 * What a run's workspace holds: the runtime, the one game the code agent is told to follow, the export script and
 * the factory itself (so the factory's repo root is the workspace). No other game, no run of anyone else, no secrets.
 */
export const WORKSPACE_ENTRIES = ['package.json', 'tsconfig.json', 'README.md', 'runtime', 'scripts', 'games/dominations', 'dominations.html', 'factory'];

const SKIPPED = new Set(['runs', 'node_modules', '__pycache__', '.DS_Store']);

export const keepInWorkspace = (repo: string, path: string) => {
  const parts = relative(repo, path).split(sep);
  if (parts.some((part) => SKIPPED.has(part) || part.startsWith('.env'))) return false;
  return !(parts[0] === 'factory' && parts[1] === 'test');
};

/** Vite only needs a list the factory can add the new game's page to. */
export const WORKSPACE_VITE = `import { defineConfig } from 'vite';

export default defineConfig({
  appType: 'mpa',
  build: {
    rollupOptions: {
      input: [
        'dominations.html',
      ],
    },
  },
});
`;

/**
 * Only the user's keys: HTTP backends for the model roles and the claude CLI (driven by ANTHROPIC_API_KEY) for the
 * code agent. CLI logins on the server machine are never offered to a run.
 */
export const studioModels = (models: FactoryConfig['models']): FactoryConfig['models'] => {
  const roles = Object.keys(models) as Role[];
  const choose = (role: Role, choices: ModelChoice[]): ModelChoice[] => {
    if (role === 'code') return choices.filter((choice) => choice.backend === 'claude-cli');
    const http = choices
      .filter((choice) => choice.backend !== 'cursor-cli')
      .map((choice): ModelChoice => (choice.backend === 'claude-cli' ? { backend: 'anthropic', model: choice.model } : choice));
    return http.filter((choice, i) => http.findIndex((other) => other.backend === choice.backend && other.model === choice.model) === i);
  };
  return Object.fromEntries(roles.map((role) => [role, choose(role, models[role])])) as FactoryConfig['models'];
};

export const createWorkspace = async (repo: string, dir: string) => {
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, 'games'), { recursive: true });
  for (const entry of WORKSPACE_ENTRIES) {
    await cp(join(repo, entry), join(dir, entry), { recursive: true, filter: (path) => keepInWorkspace(repo, path) });
  }
  await writeFile(join(dir, 'vite.config.ts'), WORKSPACE_VITE);
  const configFile = join(dir, 'factory', 'factory.config.json');
  const config = JSON.parse(await readFile(configFile, 'utf8')) as FactoryConfig;
  await writeFile(configFile, `${JSON.stringify({ ...config, models: studioModels(config.models) }, null, 2)}\n`);
  await symlink(join(repo, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return { dir, name: basename(dir) };
};
