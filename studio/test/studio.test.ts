import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { withViteInput } from '../../factory/stages/generate.ts';
import { parseGame } from '../game-id.ts';
import { checkKeys, keyEnv, parseKeys } from '../keys.ts';
import { uploadExtension } from '../runs.ts';
import { createStudio } from '../server.ts';
import { loadSettings, REPO } from '../settings.ts';
import { publicError } from '../view.ts';
import { childEnv, redact } from '../worker.ts';
import { createWorkspace, studioModels, WORKSPACE_VITE } from '../workspace.ts';

describe('game id', () => {
  it('reads a Play Store link, a package id or a plain name', () => {
    expect(parseGame('https://play.google.com/store/apps/details?id=com.nexonm.dominations.adk&hl=en').package).toBe('com.nexonm.dominations.adk');
    expect(parseGame('com.example.game').package).toBe('com.example.game');
    expect(parseGame('Clash of Clans!')).toEqual({ package: 'studio.clash_of_clans', name: 'Clash of Clans!' });
    expect(parseGame('2048').package).toBe('studio.game_2048');
    expect(() => parseGame('  ')).toThrow(/Name the game/);
    expect(() => parseGame('https://example.com/nothing')).toThrow(/no app id/);
  });
});

describe('keys', () => {
  it('needs an Anthropic key and maps keys to the variables the factory reads', () => {
    expect(() => parseKeys({ openai: 'sk-x' })).toThrow(/Anthropic/);
    const keys = parseKeys({ anthropic: ' sk-ant-1 ', openai: '', gemini: 'AIza1' });
    expect(keys).toEqual({ anthropic: 'sk-ant-1', gemini: 'AIza1' });
    expect(keyEnv(keys)).toEqual({ ANTHROPIC_API_KEY: 'sk-ant-1', GEMINI_API_KEY: 'AIza1' });
    expect(() => parseKeys({ anthropic: 'sk ant' })).toThrow(/does not look like/);
  });

  it('asks each provider about its key and says which one was rejected', async () => {
    const asked: string[] = [];
    const fetcher = (async (url: string) => {
      asked.push(new URL(url).host);
      return new Response('{}', { status: url.includes('openai') ? 401 : 200 });
    }) as unknown as typeof fetch;
    expect(await checkKeys({ anthropic: 'a', openai: 'b' }, fetcher)).toEqual(['OpenAI rejected the key.']);
    expect(asked.sort()).toEqual(['api.anthropic.com', 'api.openai.com']);
  });

  it('gives a run only its own keys, never the server’s, and keeps keys out of the log', () => {
    const env = childEnv({ PATH: '/bin', OPENAI_API_KEY: 'operator-key', AWS_SECRET_ACCESS_KEY: 'aws' }, { anthropic: 'sk-ant-user' }, '/run/home', '/run/tmp');
    expect(env.ANTHROPIC_API_KEY).toBe('sk-ant-user');
    expect(env.OPENAI_API_KEY).toBeUndefined();
    expect(env.AWS_SECRET_ACCESS_KEY).toBeUndefined();
    expect(env.HOME).toBe('/run/home');
    expect(redact('error: bad key sk-ant-user!', { anthropic: 'sk-ant-user' })).toBe('error: bad key [key]!');
  });
});

describe('workspace', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'studio-ws-'));
    await createWorkspace(REPO, join(dir, 'ws'));
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it('holds the runtime and the reference game, and nothing of other games, runs or secrets', () => {
    const ws = join(dir, 'ws');
    for (const path of ['runtime/playable/mount-playable.ts', 'games/dominations/main.ts', 'scripts/export-playable.mjs', 'factory/cli.ts', 'factory/py/bhg.py', 'vite.config.ts']) {
      expect(existsSync(join(ws, path)), path).toBe(true);
    }
    for (const path of ['games/dominations2', 'games/ludus', 'games/toca-boca', 'factory/runs', 'factory/.env.local', 'factory/test', 'studio', '.git']) {
      expect(existsSync(join(ws, path)), path).toBe(false);
    }
    expect(lstatSync(join(ws, 'node_modules')).isSymbolicLink()).toBe(true);
  });

  it('offers the factory only models the user’s keys pay for', () => {
    const config = JSON.parse(readFileSync(join(dir, 'ws', 'factory', 'factory.config.json'), 'utf8'));
    const backends = Object.entries(config.models as Record<string, { backend: string }[]>).flatMap(([role, choices]) => choices.map((choice) => `${role}:${choice.backend}`));
    expect(backends.some((name) => name.includes('cursor-cli'))).toBe(false);
    expect(backends.filter((name) => name.endsWith('claude-cli'))).toEqual(['code:claude-cli']);
    expect(config.models.video.at(-1)).toEqual({ backend: 'anthropic', model: 'claude-opus-5-5' });
    expect(studioModels({ play: [], asset: [{ backend: 'claude-cli', model: 'm' }, { backend: 'anthropic', model: 'm' }], video: [], code: [] }).asset).toEqual([{ backend: 'anthropic', model: 'm' }]);
  });

  it('keeps a Vite input list the factory can add a game to', () => {
    expect(withViteInput(WORKSPACE_VITE, 'raid')).toContain("'dominations.html',\n        'raid.html',");
  });
});

describe('what a user may see', () => {
  it('turns provider failures into causes and keeps server paths and agent words out', () => {
    expect(publicError('catalog', 'api.anthropic.com answered 401: invalid x-api-key', [])).toMatch(/rejected the API key/);
    expect(publicError('extract', 'uv exited 1: /data/runs/abc/workspace/factory/py/extract_unity.py failed', ['/data/runs/abc/workspace'])).not.toContain('/data');
    expect(publicError('generate', 'The code agent failed (1): edited games/x/session.ts', [])).not.toContain('session.ts');
  });

  it('accepts only the file types the factory understands', () => {
    expect(uploadExtension('apk', 'Game.XAPK')).toBe('xapk');
    expect(uploadExtension('apk', 'game.zip')).toBeNull();
    expect(uploadExtension('video', 'raid.mov')).toBe('mov');
  });
});

describe('the studio server', () => {
  let dataDir: string;
  let base: string;
  let studio: ReturnType<typeof createStudio>;
  const checked: string[] = [];

  beforeAll(async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'studio-data-'));
    process.env.STUDIO_TEST_SECRET = 'server-only';
    const settings = { ...loadSettings({}), dataDir, accessCode: 'letmein', maxApkBytes: 1000, maxVideoBytes: 1000 };
    studio = createStudio({
      settings,
      entry: join(import.meta.dirname, 'fake-factory.mjs'),
      checkKeys: async (keys) => {
        checked.push(keys.anthropic);
        return keys.anthropic === 'sk-ant-bad' ? ['Anthropic rejected the key.'] : [];
      },
      log: () => {},
    });
    await new Promise<void>((resolve) => studio.server.listen(0, resolve));
    base = `http://127.0.0.1:${(studio.server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    studio.server.close();
    delete process.env.STUDIO_TEST_SECRET;
    await rm(dataDir, { recursive: true, force: true });
  });

  const call = async (path: string, init: RequestInit = {}, code = 'letmein') => {
    const response = await fetch(`${base}${path}`, { ...init, headers: { 'x-access-code': code, ...(init.body && typeof init.body === 'string' ? { 'content-type': 'application/json' } : {}), ...init.headers } });
    return { status: response.status, headers: response.headers, body: response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text() };
  };
  const until = async (id: string, status: string) => {
    for (let i = 0; i < 100; i++) {
      const { body } = await call(`/api/runs/${id}`);
      if (body.status === status) return body;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`run never reached ${status}`);
  };

  it('takes a run from upload to storyboards to a sandboxed, downloadable playable', async () => {
    expect((await call('/api/runs', { method: 'POST', body: '{"game":"x"}' }, 'wrong')).status).toBe(401);
    const { body: created } = await call('/api/runs', { method: 'POST', body: JSON.stringify({ game: 'Test Game' }) });
    const id = created.id as string;

    expect((await call(`/api/runs/${id}/files/apk`, { method: 'PUT', body: 'x', headers: { 'x-file-name': 'game.zip' } })).status).toBe(400);
    expect((await call(`/api/runs/${id}/files/video`, { method: 'PUT', body: 'x'.repeat(2000), headers: { 'x-file-name': 'raid.mp4' } })).status).toBe(413);
    expect((await call(`/api/runs/${id}/files/apk`, { method: 'PUT', body: 'apk-bytes', headers: { 'x-file-name': 'game.xapk' } })).body).toEqual({ name: 'game.xapk', bytes: 9 });
    expect((await call(`/api/runs/${id}/start`, { method: 'POST', body: JSON.stringify({ keys: { anthropic: 'sk-ant-user' }, ownerConfirmed: true }) })).status).toBe(400);
    await call(`/api/runs/${id}/files/video`, { method: 'PUT', body: 'mp4', headers: { 'x-file-name': 'raid.mp4' } });

    expect((await call(`/api/runs/${id}/start`, { method: 'POST', body: JSON.stringify({ keys: { anthropic: 'sk-ant-user' } }) })).body.error).toMatch(/permission/);
    expect((await call(`/api/runs/${id}/start`, { method: 'POST', body: JSON.stringify({ keys: { anthropic: 'sk-ant-bad' }, ownerConfirmed: true }) })).body.error).toBe('Anthropic rejected the key.');
    expect((await call(`/api/runs/${id}/start`, { method: 'POST', body: JSON.stringify({ keys: { anthropic: 'sk-ant-user' }, ownerConfirmed: true }) })).status).toBe(202);

    const waiting = await until(id, 'storyboards');
    expect(waiting.storyboards.map((board: { title: string }) => board.title)).toEqual(['Raid', 'Build']);
    expect(JSON.stringify(waiting)).not.toContain('/secret/path');

    const workspace = studio.store.workspace(id);
    const env = JSON.parse(await readFile(join(workspace, 'env-run.json'), 'utf8'));
    expect(env.anthropic).toBe('sk-ant-user');
    expect(env.secret).toBeNull();
    expect(env.home).toBe(studio.store.home(id));
    expect(env.args.slice(0, 2)).toEqual(['studio.test_game', '--apk']);

    expect((await call(`/api/runs/${id}/pick`, { method: 'POST', body: JSON.stringify({ pick: 3, keys: { anthropic: 'sk-ant-user' } }) })).status).toBe(400);
    expect((await call(`/api/runs/${id}/pick`, { method: 'POST', body: JSON.stringify({ pick: 2, keys: { anthropic: 'sk-ant-user' } }) })).status).toBe(202);
    const ready = await until(id, 'ready');
    expect(JSON.parse(await readFile(join(workspace, 'env-pick.json'), 'utf8')).args).toEqual(['R1', '2']);
    expect(ready.result).toMatchObject({ passed: true, costUsd: 1.5, checks: [{ name: 'Type check', ok: true }], shots: [`/api/runs/${id}/shots/iphone-landscape-end.png`] });
    expect(JSON.stringify(ready)).not.toContain('secret.ts');

    const playable = await call(ready.result.playable, {}, '');
    expect(playable.status).toBe(200);
    expect(playable.headers.get('content-security-policy')).toMatch(/^sandbox allow-scripts/);
    expect((await call(ready.result.download, {}, '')).headers.get('content-disposition')).toBe('attachment; filename="test-game-playable.html"');
    expect((await call(ready.result.shots[0], {}, '')).body).toBe('png');
    expect((await call(`/api/runs/${id}/shots/..%2Frun.json`, {}, '')).status).toBe(404);

    const stored = await readFile(join(studio.store.dir(id), 'meta.json'), 'utf8');
    expect(stored).not.toContain('sk-ant-user');
    expect(checked).toContain('sk-ant-user');

    expect((await call(`/api/runs/${id}`, { method: 'DELETE' })).status).toBe(200);
    expect((await call(`/api/runs/${id}`)).status).toBe(404);
    expect(existsSync(studio.store.dir(id))).toBe(false);
  });

  it('serves the pages under a strict content policy', async () => {
    const home = await call('/', {}, '');
    expect(home.status).toBe(200);
    expect(home.headers.get('content-security-policy')).toContain("script-src 'self'");
    expect((await call('/static/../server.ts', {}, '')).status).toBe(404);
    expect((await call('/api/config', {}, '')).body.accessRequired).toBe(true);
  });
});
