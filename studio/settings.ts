import { join, resolve } from 'node:path';

export const REPO = resolve(import.meta.dirname, '..');

export type Settings = {
  port: number;
  /** Runs, uploads and workspaces. Keys are never written here. */
  dataDir: string;
  /** The checkout the per-run workspaces are copied from. */
  repo: string;
  /** When set, every API call needs it in `x-access-code`. */
  accessCode: string | null;
  /** Runs building at the same time; each one is a code agent plus a headless browser. */
  concurrency: number;
  maxQueue: number;
  maxApkBytes: number;
  maxVideoBytes: number;
  retentionHours: number;
};

const number = (value: string | undefined, fallback: number) => (value && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback);

export const loadSettings = (env: NodeJS.ProcessEnv = process.env): Settings => ({
  port: number(env.PORT, 8080),
  dataDir: resolve(env.STUDIO_DATA ?? join(REPO, 'studio', 'data')),
  repo: REPO,
  accessCode: env.STUDIO_ACCESS_CODE?.trim() || null,
  concurrency: number(env.STUDIO_CONCURRENCY, 1),
  maxQueue: number(env.STUDIO_MAX_QUEUE, 10),
  maxApkBytes: number(env.STUDIO_MAX_APK_MB, 4096) * 1024 * 1024,
  maxVideoBytes: number(env.STUDIO_MAX_VIDEO_MB, 1024) * 1024 * 1024,
  retentionHours: number(env.STUDIO_RETENTION_HOURS, 72),
});
