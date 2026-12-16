import { timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { rename, rm, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';

import { parseGame } from './game-id.ts';
import { checkKeys as defaultCheckKeys, parseKeys, type Keys } from './keys.ts';
import { createStore, UPLOAD_TYPES, uploadExtension, type Store, type UploadKind } from './runs.ts';
import { loadSettings, REPO, type Settings } from './settings.ts';
import { isShotName, playablePath, runView } from './view.ts';
import { createWorker, type Worker } from './worker.ts';
import { createWorkspace } from './workspace.ts';

const PUBLIC = join(import.meta.dirname, 'public');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

const UI_POLICY = "default-src 'self'; img-src 'self' data:; frame-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
// The generated ad runs in an opaque origin: it can never read this site's storage, where a user may keep keys.
const PLAYABLE_POLICY = "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; frame-ancestors 'self'";

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

const readBody = async (req: IncomingMessage, limit = 64 * 1024): Promise<Record<string, unknown>> => {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'Request too large.');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'Send JSON.');
  }
};

const sameText = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

export type StudioOptions = {
  settings: Settings;
  store?: Store;
  worker?: Worker;
  checkKeys?: (keys: Keys) => Promise<string[]>;
  /** The factory CLI the worker runs, relative to the workspace. */
  entry?: string;
  log?: (message: string) => void;
};

export const createStudio = ({ settings, store = createStore(settings.dataDir), worker: given, checkKeys = defaultCheckKeys, entry, log = console.log }: StudioOptions) => {
  const worker =
    given ??
    createWorker({
      store,
      concurrency: settings.concurrency,
      maxQueue: settings.maxQueue,
      entry,
      onExit: async (job, code, tail) => {
        log(`run ${job.runId}: ${job.args[0]} exited ${code}`);
        if (code === 0 || (await store.factoryRun(job.runId))) return;
        // The factory left no run of its own: keep why, so the page can say so.
        const run = await store.get(job.runId);
        if (run) await store.save({ ...run, error: tail.trim().split('\n').at(-1) || `exited ${code}` });
      },
    });

  const enqueue = (runId: string, args: string[], keys: Keys) => {
    const queued = worker.enqueue({ runId, args, keys });
    if (!queued.ok) throw new HttpError(queued.reason === 'busy' ? 409 : 503, queued.reason === 'busy' ? 'This run is already working.' : 'The studio is busy. Try again in a while.');
  };

  const requireKeys = async (body: Record<string, unknown>) => {
    let keys: Keys;
    try {
      keys = parseKeys(body.keys);
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
    const problems = await checkKeys(keys);
    if (problems.length) throw new HttpError(400, problems.join(' '));
    return keys;
  };

  const viewOf = async (id: string) => {
    const run = await store.get(id);
    if (!run) throw new HttpError(404, 'No such run. Runs are deleted after a few days.');
    return runView({
      run,
      factory: await store.factoryRun(id),
      running: worker.isRunning(id),
      queuePosition: worker.positionOf(id),
      workspace: store.workspace(id),
      base: `/api/runs/${id}`,
    });
  };

  const upload = async (req: IncomingMessage, id: string, kind: UploadKind) => {
    const run = await store.get(id);
    if (!run) throw new HttpError(404, 'No such run.');
    if (run.startedAt) throw new HttpError(409, 'This run has started; its files can no longer change.');
    const name = decodeURIComponent(String(req.headers['x-file-name'] ?? '')).slice(0, 200);
    const extension = uploadExtension(kind, name);
    if (!extension) throw new HttpError(400, `Use a ${UPLOAD_TYPES[kind].extensions.map((ext) => `.${ext}`).join(', ')} file.`);
    const limit = kind === 'apk' ? settings.maxApkBytes : settings.maxVideoBytes;
    const declared = Number(req.headers['content-length']);
    if (!Number.isFinite(declared) || declared <= 0) throw new HttpError(411, 'Send the file with its length.');
    if (declared > limit) throw new HttpError(413, `That file is over the ${Math.round(limit / 1024 / 1024)} MB limit.`);
    const file = join(store.uploads(id), `${UPLOAD_TYPES[kind].base}.${extension}`);
    const partial = `${file}.part`;
    let bytes = 0;
    try {
      await pipeline(
        req,
        async function* (source: AsyncIterable<Buffer>) {
          for await (const chunk of source) {
            bytes += chunk.length;
            if (bytes > limit) throw new HttpError(413, 'The file is larger than it said.');
            yield chunk;
          }
        },
        createWriteStream(partial),
      );
    } catch (error) {
      await rm(partial, { force: true });
      throw error instanceof HttpError ? error : new HttpError(400, 'The upload was interrupted.');
    }
    const previous = run.uploads[kind];
    if (previous && previous.file !== file) await rm(previous.file, { force: true });
    await rename(partial, file);
    const fresh = (await store.get(id))!;
    await store.save({ ...fresh, uploads: { ...fresh.uploads, [kind]: { file, name, bytes } } });
    return { name, bytes };
  };

  const serveFile = async (res: ServerResponse, file: string, headers: Record<string, string> = {}) => {
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) throw new HttpError(404, 'Not found.');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': String(info.size), ...headers });
    await pipeline(createReadStream(file), res);
  };

  const page = (res: ServerResponse, name: string) => serveFile(res, join(PUBLIC, name), { 'content-security-policy': UI_POLICY, 'cache-control': 'no-cache' });

  const api = async (req: IncomingMessage, res: ServerResponse, parts: string[], url: URL) => {
    const method = req.method ?? 'GET';
    const [, , id, action, name] = parts;
    if (parts[1] === 'config' && method === 'GET') {
      return send(res, 200, { accessRequired: Boolean(settings.accessCode), maxApkMb: Math.round(settings.maxApkBytes / 1024 / 1024), maxVideoMb: Math.round(settings.maxVideoBytes / 1024 / 1024), retentionHours: settings.retentionHours });
    }
    // The ad and its screenshots load in <iframe>/<img>, which cannot send headers: the unguessable run id guards them.
    const embedded = method === 'GET' && (action === 'playable' || action === 'shots');
    if (settings.accessCode && !embedded && !sameText(String(req.headers['x-access-code'] ?? ''), settings.accessCode)) {
      throw new HttpError(401, 'Enter the access code.');
    }
    if (parts[1] !== 'runs') throw new HttpError(404, 'Not found.');

    if (!id && method === 'POST') {
      const body = await readBody(req);
      let game;
      try {
        game = parseGame(String(body.game ?? ''));
      } catch (error) {
        throw new HttpError(400, (error as Error).message);
      }
      const run = await store.create(game);
      log(`run ${run.id}: created for ${game.package}`);
      return send(res, 201, { id: run.id });
    }
    if (!id) throw new HttpError(404, 'Not found.');

    if (!action && method === 'GET') return send(res, 200, await viewOf(id));
    if (!action && method === 'DELETE') {
      if (!(await store.get(id))) throw new HttpError(404, 'No such run.');
      worker.cancel(id);
      await store.remove(id);
      log(`run ${id}: deleted by its owner`);
      return send(res, 200, { deleted: true });
    }
    if (action === 'files' && method === 'PUT' && (name === 'apk' || name === 'video')) return send(res, 200, await upload(req, id, name));

    if (action === 'start' && method === 'POST') {
      const body = await readBody(req);
      const run = await store.get(id);
      if (!run) throw new HttpError(404, 'No such run.');
      if (run.startedAt) throw new HttpError(409, 'This run has already started.');
      if (body.ownerConfirmed !== true) throw new HttpError(400, "Confirm you own the game or have the owner's permission.");
      if (!run.uploads.apk || !run.uploads.video) throw new HttpError(400, 'Upload the APK and the gameplay video first.');
      const keys = await requireKeys(body);
      await createWorkspace(settings.repo, store.workspace(id));
      await store.save({ ...run, startedAt: new Date().toISOString(), error: undefined });
      enqueue(id, ['run', run.game.package, '--apk', run.uploads.apk.file, '--video', run.uploads.video.file], keys);
      return send(res, 202, await viewOf(id));
    }

    if (action === 'pick' && method === 'POST') {
      const body = await readBody(req);
      const view = await viewOf(id);
      if (view.status !== 'storyboards' || !view.storyboards) throw new HttpError(409, 'This run is not waiting for a storyboard.');
      const pick = Number(body.pick);
      if (!Number.isInteger(pick) || pick < 1 || pick > view.storyboards.length) throw new HttpError(400, `Pick 1 to ${view.storyboards.length}.`);
      const keys = await requireKeys(body);
      const factory = (await store.factoryRun(id))!;
      enqueue(id, ['pick', factory.state.id, String(pick)], keys);
      return send(res, 202, await viewOf(id));
    }

    if (action === 'retry' && method === 'POST') {
      const body = await readBody(req);
      const view = await viewOf(id);
      if (view.status !== 'failed' && view.status !== 'interrupted') throw new HttpError(409, 'Only a failed or interrupted run can be retried.');
      const keys = await requireKeys(body);
      const run = (await store.get(id))!;
      const factory = await store.factoryRun(id);
      await store.save({ ...run, error: undefined });
      if (factory) enqueue(id, ['resume', factory.state.id], keys);
      else enqueue(id, ['run', run.game.package, '--apk', run.uploads.apk!.file, '--video', run.uploads.video!.file], keys);
      return send(res, 202, await viewOf(id));
    }

    if (action === 'playable' && method === 'GET') {
      const factory = await store.factoryRun(id);
      if (!factory) throw new HttpError(404, 'Not built yet.');
      const download = url.searchParams.get('download') === '1';
      return serveFile(res, playablePath(store.workspace(id), factory), {
        'content-security-policy': PLAYABLE_POLICY,
        'cache-control': 'no-store',
        ...(download ? { 'content-disposition': `attachment; filename="${factory.state.slug}-playable.html"` } : {}),
      });
    }
    if (action === 'shots' && method === 'GET' && name && isShotName(name)) {
      const factory = await store.factoryRun(id);
      if (!factory) throw new HttpError(404, 'Not found.');
      return serveFile(res, join(factory.root, 'verify', 'shots', name), { 'cache-control': 'no-store' });
    }
    throw new HttpError(404, 'Not found.');
  };

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    try {
      const url = new URL(req.url ?? '/', 'http://studio');
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts[0] === 'api') return await api(req, res, parts, url);
      if (req.method !== 'GET') throw new HttpError(405, 'Method not allowed.');
      if (parts.length === 0) return await page(res, 'index.html');
      if (parts[0] === 'r' && parts.length === 2) return await page(res, 'run.html');
      if (parts[0] === 'static' && parts.length === 2 && /^[\w-]+\.(css|js|svg)$/.test(parts[1])) {
        return await serveFile(res, join(PUBLIC, parts[1]), { 'cache-control': 'no-cache' });
      }
      if (url.pathname === '/healthz') return send(res, 200, { ok: true });
      throw new HttpError(404, 'Not found.');
    } catch (error) {
      if (res.headersSent) return void res.destroy();
      if (error instanceof HttpError) return send(res, error.status, { error: error.message });
      log(`error on ${req.method} ${req.url?.split('?')[0]}: ${(error as Error).stack ?? error}`);
      send(res, 500, { error: 'Something went wrong on the server.' });
    }
  };

  /** Deletes runs past their retention, unless one is working right now. */
  const sweep = async (now = Date.now()) => {
    for (const run of await store.list()) {
      const age = (now - Date.parse(run.createdAt)) / 3_600_000;
      if (age > settings.retentionHours && !worker.isRunning(run.id) && !worker.positionOf(run.id)) {
        await store.remove(run.id);
        log(`run ${run.id}: deleted after ${settings.retentionHours} h`);
      }
    }
  };

  const server = createServer((req, res) => void handle(req, res));
  server.requestTimeout = 0;
  return { server, store, worker, sweep };
};

if (import.meta.main) {
  const settings = loadSettings();
  if (!existsSync(join(REPO, 'node_modules'))) throw new Error('Run `pnpm install` first: the workspaces use this checkout’s node_modules.');
  const { server, worker, sweep } = createStudio({ settings });
  const sweeper = setInterval(() => void sweep().catch((error: unknown) => console.error(error)), 3_600_000);
  void sweep();
  server.listen(settings.port, () => {
    console.log(`Playable studio on http://localhost:${settings.port} (data in ${settings.dataDir})`);
    if (!settings.accessCode) console.log('No STUDIO_ACCESS_CODE: anyone who can reach this port can start runs.');
  });
  const shutdown = () => {
    clearInterval(sweeper);
    worker.stopAll();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}