import { spawn, type ChildProcess } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { keyEnv, type Keys } from './keys.ts';
import type { Store } from './runs.ts';

export type Job = { runId: string; args: string[]; keys: Keys };

/** Server variables a run may see. Anything else (an operator's own API keys, tokens, cloud credentials) stays out. */
const PASSED = ['PATH', 'LANG', 'LC_ALL', 'TZ', 'UV_CACHE_DIR', 'UV_PYTHON_INSTALL_DIR', 'PLAYWRIGHT_BROWSERS_PATH', 'FACTORY_CHROME', 'SSL_CERT_FILE', 'NODE_EXTRA_CA_CERTS'];

export const childEnv = (base: NodeJS.ProcessEnv, keys: Keys, home: string, tmp: string): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(PASSED.filter((name) => base[name]).map((name) => [name, base[name]])),
  HOME: home,
  TMPDIR: tmp,
  LANG: base.LANG ?? 'C.UTF-8',
  // A fresh HOME would otherwise make uv fetch Python and the packages again for every run.
  UV_CACHE_DIR: base.UV_CACHE_DIR ?? join(homedir(), '.cache', 'uv'),
  UV_PYTHON_INSTALL_DIR: base.UV_PYTHON_INSTALL_DIR ?? join(homedir(), '.local', 'share', 'uv', 'python'),
  FACTORY_HEADLESS: '1',
  DISABLE_AUTOUPDATER: '1',
  ...keyEnv(keys),
});

/** Keys never reach a log, even if a tool echoes one back in an error. */
export const redact = (text: string, keys: Keys) =>
  Object.values(keys).reduce((out, key) => (key && key.length >= 8 ? out.split(key).join('[key]') : out), text);

export type WorkerOptions = {
  store: Store;
  concurrency: number;
  maxQueue: number;
  /** The factory CLI, relative to the workspace (tests swap in a stand-in). */
  entry?: string;
  env?: NodeJS.ProcessEnv;
  onExit?: (job: Job, code: number, tail: string) => void | Promise<void>;
};

export const createWorker = ({ store, concurrency, maxQueue, entry = 'factory/cli.ts', env = process.env, onExit }: WorkerOptions) => {
  const queue: Job[] = [];
  /** null while a job's workspace is being prepared. */
  const active = new Map<string, ChildProcess | null>();
  // Its own process group, so stopping a run also stops the code agent and Python it started.
  const stop = (child: ChildProcess | null | undefined) => {
    if (!child?.pid) return;
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  };

  const launch = async (job: Job) => {
    const home = store.home(job.runId);
    const tmp = store.tmp(job.runId);
    await mkdir(home, { recursive: true });
    await mkdir(tmp, { recursive: true });
    const log = createWriteStream(store.log(job.runId), { flags: 'a' });
    log.write(`\n=== ${new Date().toISOString()} ${job.args[0]}\n`);
    const child = spawn(process.execPath, [entry, ...job.args], {
      cwd: store.workspace(job.runId),
      env: childEnv(env, job.keys, home, tmp),
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    active.set(job.runId, child);
    let tail = '';
    const keep = (chunk: Buffer) => {
      const text = redact(chunk.toString('utf8'), job.keys);
      log.write(text);
      tail = (tail + text).slice(-4000);
    };
    child.stdout?.on('data', keep);
    child.stderr?.on('data', keep);
    const code = await new Promise<number>((resolve) => {
      child.on('error', (error) => {
        keep(Buffer.from(`\n${error.message}\n`));
        resolve(1);
      });
      child.on('close', (exit) => resolve(exit ?? 1));
    });
    log.end(`\n=== exit ${code}\n`);
    active.delete(job.runId);
    await onExit?.(job, code, tail);
  };

  const pump = () => {
    while (active.size < concurrency && queue.length) {
      const job = queue.shift()!;
      active.set(job.runId, null);
      void launch(job).finally(pump);
    }
  };

  return {
    /** Queues a job; false when this run already has one, or the queue is full. */
    enqueue: (job: Job) => {
      if (active.has(job.runId) || queue.some((queued) => queued.runId === job.runId)) return { ok: false as const, reason: 'busy' as const };
      if (queue.length >= maxQueue) return { ok: false as const, reason: 'full' as const };
      queue.push(job);
      pump();
      return { ok: true as const };
    },
    isRunning: (runId: string) => active.has(runId),
    /** 1 for next in line, 0 when not waiting. */
    positionOf: (runId: string) => queue.findIndex((job) => job.runId === runId) + 1,
    cancel: (runId: string) => {
      const index = queue.findIndex((job) => job.runId === runId);
      if (index >= 0) queue.splice(index, 1);
      stop(active.get(runId));
    },
    stopAll: () => {
      queue.length = 0;
      for (const child of active.values()) stop(child);
    },
  };
};

export type Worker = ReturnType<typeof createWorker>;
