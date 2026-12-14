import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FactoryConfig } from '../config.ts';
import type { Model } from '../models/model.ts';
import type { Tools } from '../tools/sdk.ts';
import { parseEnv } from '../config.ts';
import { STAGES, type Stage } from '../run/paths.ts';
import { completeByHand, runPipeline, type Runners, type StageRunner } from '../run/pipeline.ts';
import { createRun, findRun, freeSlug, loadRun, nextStage, readManifest, saveRun, slugFor, writeManifest } from '../run/state.ts';

const base = () => mkdtemp(join(tmpdir(), 'factory-'));
const done: StageRunner = async () => ({ status: 'done' });
const runnersFrom = (make: (stage: Stage) => StageRunner) => Object.fromEntries(STAGES.map((stage) => [stage, make(stage)])) as Runners;
const allDone = () => runnersFrom(() => done);
const context = { config: {} as FactoryConfig, env: {}, tools: {} as Tools, models: () => ({}) as Model, log: () => {} };

describe('run state', () => {
  it('names the game after the meaningful part of its package', () => {
    expect(slugFor('com.nexonm.dominations.adk')).toBe('dominations');
    expect(slugFor('com.supercell.clashofclans')).toBe('clashofclans');
    expect(slugFor('com.king.candy_crush.android')).toBe('candy-crush');
  });

  it('never reuses the folder of a game already in the repo', () => {
    const taken = new Set(['dominations', 'dominations-2']);
    expect(freeSlug('dominations', (slug) => taken.has(slug))).toBe('dominations-3');
    expect(freeSlug('ludo', (slug) => taken.has(slug))).toBe('ludo');
  });

  it('starts with every stage pending and is found again by id', async () => {
    const root = await base();
    const { state, paths } = await createRun('com.example.game', { source: 'apk-pure', slug: 'example' }, new Date(), root);
    expect(STAGES.every((stage) => state.stages[stage].status === 'pending')).toBe(true);
    expect(state.options).toEqual({ source: 'apk-pure' });
    expect((await findRun(state.id, root)).root).toBe(paths.root);
    expect(nextStage(state)).toBe('fetch');
  });

  it('rejects something that is not a package id', async () => {
    await expect(createRun('not a package', {}, new Date(), await base())).rejects.toThrow('package');
  });

  it('round-trips manifests', async () => {
    const { paths } = await createRun('com.example.game', {}, new Date(), await base());
    await writeManifest(paths, 'fetch', { files: ['a.apk'] });
    expect(await readManifest(paths, 'fetch')).toEqual({ files: ['a.apk'] });
    await expect(readManifest(paths, 'play')).rejects.toThrow('no manifest');
  });

  it('reads .env files without quotes or comments', () => {
    expect(parseEnv('# note\nA=1\nexport B="two words"\nC = \'x\'\n')).toEqual({ A: '1', B: 'two words', C: 'x' });
  });
});

describe('pipeline', () => {
  it('runs every stage in order to the end', async () => {
    const { paths } = await createRun('com.example.game', {}, new Date(), await base());
    const order: string[] = [];
    const runners = runnersFrom((stage) => async () => (order.push(stage), { status: 'done' }));
    const outcome = await runPipeline(paths, runners, context);
    expect(outcome.reason).toBe('finished');
    expect(order).toEqual([...STAGES]);
  });

  it('records a failure and retries that stage on resume', async () => {
    const { paths } = await createRun('com.example.game', {}, new Date(), await base());
    let attempts = 0;
    const flaky: StageRunner = async () => {
      if (++attempts === 1) throw new Error('adb went away');
      return { status: 'done' };
    };
    const first = await runPipeline(paths, { ...allDone(), play: flaky }, context);
    expect(first).toMatchObject({ reason: 'failed', stoppedAt: 'play' });
    expect((await loadRun(paths)).stages.play).toMatchObject({ status: 'failed', error: 'adb went away' });
    expect((await loadRun(paths)).stages.fetch.status).toBe('done');
    const second = await runPipeline(paths, { ...allDone(), play: flaky }, context);
    expect(second.reason).toBe('finished');
  });

  it('stops at a checkpoint and stays there until a person answers', async () => {
    const { paths } = await createRun('com.example.game', {}, new Date(), await base());
    const ask: StageRunner = async () => ({ status: 'waiting', note: 'pick a moment' });
    expect(await runPipeline(paths, { ...allDone(), understand: ask }, context)).toMatchObject({ reason: 'waiting', stoppedAt: 'understand' });
    let asked = 0;
    const again: StageRunner = async () => (asked++, { status: 'done' });
    expect(await runPipeline(paths, { ...allDone(), understand: again }, context)).toMatchObject({ reason: 'waiting' });
    expect(asked).toBe(0);
  });

  it('lets a person complete the play stage by hand', async () => {
    const { paths, state } = await createRun('com.example.game', {}, new Date(), await base());
    completeByHand(state, 'play', 'recording added by hand');
    await saveRun(paths, state);
    const ran: string[] = [];
    const runners = runnersFrom((stage) => async () => (ran.push(stage), { status: 'done' }));
    await runPipeline(paths, runners, context);
    expect(ran).not.toContain('play');
    expect((await loadRun(paths)).stages.play.note).toBe('recording added by hand');
  });
});
