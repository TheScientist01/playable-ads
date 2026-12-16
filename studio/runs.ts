import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { RunState } from '../factory/run/state.ts';
import type { GameId } from './game-id.ts';

export type UploadKind = 'apk' | 'video';
export type Upload = { file: string; name: string; bytes: number };

export type StudioRun = {
  id: string;
  createdAt: string;
  game: GameId;
  uploads: Partial<Record<UploadKind, Upload>>;
  startedAt?: string;
  /** Why the factory could not even start, when it left no run of its own. */
  error?: string;
};

export const UPLOAD_TYPES: Record<UploadKind, { extensions: string[]; base: string }> = {
  apk: { extensions: ['apk', 'xapk', 'apkm', 'apks'], base: 'game' },
  video: { extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv'], base: 'gameplay' },
};

/** The extension the factory needs to recognise the file (split-APK bundles are told apart by it), or null. */
export const uploadExtension = (kind: UploadKind, name: string) => {
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  return extension && UPLOAD_TYPES[kind].extensions.includes(extension) ? extension : null;
};

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export type FactoryRun = { root: string; state: RunState };

/** The factory rewrites its files in place, so a read can land mid-write: try again shortly before giving up. */
export const readJson = async <T>(file: string, attempts = 4): Promise<T> => {
  for (let i = 1; ; i++) {
    try {
      return JSON.parse(await readFile(file, 'utf8')) as T;
    } catch (error) {
      if (i >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 60 * i));
    }
  }
};

export const createStore = (dataDir: string) => {
  const runsDir = join(dataDir, 'runs');
  const dir = (id: string) => join(runsDir, id);
  const metaFile = (id: string) => join(dir(id), 'meta.json');

  const store = {
    dir,
    uploads: (id: string) => join(dir(id), 'uploads'),
    workspace: (id: string) => join(dir(id), 'workspace'),
    /** HOME and TMPDIR of the factory: the claude CLI keeps its session there, away from any login on the machine. */
    home: (id: string) => join(dir(id), 'home'),
    tmp: (id: string) => join(dir(id), 'tmp'),
    log: (id: string) => join(dir(id), 'factory.log'),

    create: async (game: GameId, now = new Date()): Promise<StudioRun> => {
      const run: StudioRun = { id: randomUUID(), createdAt: now.toISOString(), game, uploads: {} };
      await mkdir(store.uploads(run.id), { recursive: true });
      await store.save(run);
      return run;
    },

    get: async (id: string): Promise<StudioRun | null> => {
      if (!ID.test(id) || !existsSync(metaFile(id))) return null;
      return JSON.parse(await readFile(metaFile(id), 'utf8')) as StudioRun;
    },

    save: async (run: StudioRun) => writeFile(metaFile(run.id), `${JSON.stringify(run, null, 2)}\n`),

    remove: async (id: string) => {
      if (ID.test(id)) await rm(dir(id), { recursive: true, force: true });
    },

    list: async (): Promise<StudioRun[]> => {
      if (!existsSync(runsDir)) return [];
      const runs = await Promise.all((await readdir(runsDir)).map((id) => store.get(id).catch(() => null)));
      return runs.filter((run): run is StudioRun => run !== null);
    },

    /** The factory's own run inside the workspace (each workspace holds exactly one). */
    factoryRun: async (id: string): Promise<FactoryRun | null> => {
      const runs = join(store.workspace(id), 'factory', 'runs');
      if (!existsSync(runs)) return null;
      for (const pkg of await readdir(runs)) {
        for (const runId of await readdir(join(runs, pkg)).catch(() => [])) {
          const root = join(runs, pkg, runId);
          if (existsSync(join(root, 'run.json'))) return { root, state: await readJson<RunState>(join(root, 'run.json')) };
        }
      }
      return null;
    },
  };
  return store;
};

export type Store = ReturnType<typeof createStore>;
