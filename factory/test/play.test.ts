import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { Model } from '../models/model.ts';
import { guardPurchase, parseDecision, toDevice } from '../stages/play/actions.ts';
import { playGame, type Vision } from '../stages/play/agent.ts';
import { goalsFor } from '../stages/play/prompts.ts';
import { startRecorder } from '../stages/play/recorder.ts';
import { createStuckDetector } from '../stages/play/stuck.ts';
import type { Device } from '../tools/adb.ts';
import { escapeInputText } from '../tools/adb.ts';
import { hammingDistance, hashPixels } from '../tools/image.ts';

const frame = { width: 1000, height: 500 };

type Call = { kind: string; args: unknown[] };

const fakeDevice = (pkg: string, screens: () => string) => {
  const calls: Call[] = [];
  const log = (kind: string) => async (...args: unknown[]) => void calls.push({ kind, args });
  const device: Device = {
    serial: 'fake',
    screenshot: async () => Buffer.from(screens()),
    tap: log('tap'),
    swipe: log('swipe'),
    back: log('back'),
    text: log('text'),
    install: log('install'),
    pushObb: log('pushObb'),
    launch: log('launch'),
    stop: log('stop'),
    foreground: async () => pkg,
    shell: async () => '',
    pull: log('pull'),
    root: async () => true,
    record: async () => {},
    stopRecording: async () => {},
  };
  return { device, calls };
};

// Screenshots are fake text; the "hash" is the text itself so equal screens look equal.
const vision: Vision = {
  shrink: async () => ({ jpeg: Buffer.from('jpeg'), scale: 2, width: 500, height: 250 }),
  hash: async (png) => (png.toString() === 'same' ? '00ff00ff00ff00ff' : png.toString() === 'black' ? '0000000000000000' : Buffer.from(png).toString('hex').padEnd(16, 'f').slice(0, 16)),
};

const scripted = (answers: unknown[]): Model => ({
  name: 'fake',
  complete: async () => ({ text: JSON.stringify(answers.length > 1 ? answers.shift() : answers[0]), usage: { model: 'fake', ms: 1 } }),
});

const options = async (overrides: Partial<Parameters<typeof playGame>[1]> = {}) => {
  const dir = await mkdtemp(join(tmpdir(), 'play-'));
  return {
    pkg: 'com.example.game',
    goals: goalsFor(1),
    maxSteps: 30,
    maxMs: 60_000,
    stuckRepeats: 3,
    settleMs: 0,
    screensDir: join(dir, 'screens'),
    actionsFile: join(dir, 'actions.jsonl'),
    ...overrides,
  };
};

let tick = 0;
const deps = (device: Device, model: Model) => ({ device, model, vision, log: () => {}, clock: () => (tick += 100), sleep: async () => {} });

describe('decisions', () => {
  it('accepts each action type and maps it to device pixels', () => {
    const tap = parseDecision({ screen: 'Menu', action: { type: 'tap', x: 100, y: 50 } }, frame);
    expect(tap).toMatchObject({ screen: 'menu', goalDone: false });
    expect(toDevice(tap.action, 2)).toEqual({ type: 'tap', x: 200, y: 100 });
    const swipe = parseDecision({ action: { type: 'swipe', x: 1, y: 2, x2: 3, y2: 4 } }, frame);
    expect(swipe.action).toEqual({ type: 'swipe', x: 1, y: 2, x2: 3, y2: 4, ms: 400 });
    expect(parseDecision({ action: { type: 'wait', seconds: 99 } }, frame).action).toEqual({ type: 'wait', seconds: 15 });
  });

  it('rejects a tap outside the screenshot and an unknown action', () => {
    expect(() => parseDecision({ action: { type: 'tap', x: 2000, y: 10 } }, frame)).toThrow('outside');
    expect(() => parseDecision({ action: { type: 'fly' } }, frame)).toThrow('unknown action');
  });

  it('turns any tap on a payment screen into back', () => {
    const decision = parseDecision({ screen: 'purchase', action: { type: 'tap', x: 10, y: 10 } }, frame);
    expect(guardPurchase(decision).action).toEqual({ type: 'back' });
    expect(guardPurchase(parseDecision({ screen: 'battle', action: { type: 'tap', x: 10, y: 10 } }, frame)).action.type).toBe('tap');
  });

  it('escapes text for adb input', () => {
    expect(escapeInputText("Guest 42; rm -rf /")).toBe('Guest%s42%srm%s-rf%s');
  });
});

describe('hashes and stuck detection', () => {
  it('hashes pixels and measures differences', () => {
    const dark = hashPixels(new Uint8Array(64).map((_, i) => (i < 32 ? 0 : 255)));
    const light = hashPixels(new Uint8Array(64).map((_, i) => (i < 32 ? 255 : 0)));
    expect(hammingDistance(dark, dark)).toBe(0);
    expect(hammingDistance(dark, light)).toBe(64);
  });

  it('escalates step by step and starts over after progress', () => {
    const stuck = createStuckDetector(3);
    ['a0', 'a0'].forEach(stuck.push);
    expect(stuck.stuck()).toBe(false);
    stuck.push('a0');
    expect(stuck.stuck()).toBe(true);
    expect([stuck.escalate(), stuck.escalate(), stuck.escalate(), stuck.escalate(), stuck.escalate()]).toEqual([1, 2, 3, 4, 4]);
    stuck.progress();
    expect(stuck.escalate()).toBe(1);
  });
});

describe('play loop', () => {
  it('waits on a flat screen without asking the model, and gives up when it lasts', async () => {
    const { device } = fakeDevice('com.example.game', () => 'black');
    let asked = 0;
    const model: Model = { name: 'fake', complete: async () => (asked++, { text: '{}', usage: { model: 'fake', ms: 1 } }) };
    const outcome = await playGame(deps(device, model), await options({ blankMs: 1000 }));
    expect(outcome.stoppedBecause).toBe('blank');
    expect(asked).toBe(0);
  });

  it('works through the goals and taps in device pixels', async () => {
    let n = 0;
    const { device, calls } = fakeDevice('com.example.game', () => `screen-${n++}`);
    const tapThenDone = (screen: string) => [
      { screen, action: { type: 'tap', x: 100, y: 50 } },
      { screen, goal_done: true, action: { type: 'wait', seconds: 1 } },
    ];
    const model = scripted([...tapThenDone('consent'), ...tapThenDone('tutorial'), ...tapThenDone('menu'), ...tapThenDone('battle')]);
    const opts = await options();
    const outcome = await playGame(deps(device, model), opts);
    expect(outcome).toMatchObject({ goalsReached: ['enter', 'tutorial', 'core', 'rounds'], stoppedBecause: 'goals' });
    expect(calls.filter((call) => call.kind === 'tap').map((call) => call.args)).toEqual(Array(4).fill([200, 100]));
    const log = (await readFile(opts.actionsFile, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    expect(log.filter((entry) => entry.event === 'goal')).toHaveLength(4);
    expect(log.every((entry) => typeof entry.t === 'number')).toBe(true);
  });

  it('gets unstuck: hint, then back, then relaunch', async () => {
    const { device, calls } = fakeDevice('com.example.game', () => 'same');
    const model = scripted([{ screen: 'menu', action: { type: 'tap', x: 10, y: 10 } }]);
    const outcome = await playGame(deps(device, model), await options({ maxSteps: 9 }));
    expect(outcome.stoppedBecause).toBe('steps');
    expect(calls.some((call) => call.kind === 'back')).toBe(true);
    expect(calls.some((call) => call.kind === 'stop')).toBe(true);
    expect(outcome.relaunches).toBeGreaterThan(0);
  });

  it('never sends an out-of-bounds action to the device', async () => {
    const { device, calls } = fakeDevice('com.example.game', () => `s${Math.random()}`);
    const model = scripted([{ action: { type: 'tap', x: 9999, y: 9999 } }]);
    await playGame(deps(device, model), await options({ maxSteps: 3 }));
    expect(calls.filter((call) => call.kind === 'tap')).toHaveLength(0);
  });

  it('relaunches the game when it is not in the foreground', async () => {
    const { device, calls } = fakeDevice('com.android.launcher', () => `s${Math.random()}`);
    const model = scripted([{ action: { type: 'wait', seconds: 1 } }]);
    await playGame(deps(device, model), await options({ maxSteps: 2 }));
    expect(calls.filter((call) => call.kind === 'launch')).toHaveLength(2);
  });
});

describe('recorder', () => {
  it('records back-to-back segments on the shared clock and pulls each one', async () => {
    const pulled: string[] = [];
    let recordings = 0;
    let clock = 0;
    let release: () => void = () => {};
    const { device } = fakeDevice('x', () => '');
    device.record = () => new Promise<void>((resolve) => {
      recordings++;
      clock += 1000;
      if (recordings < 3) resolve();
      else release = resolve;
    });
    device.stopRecording = async () => release();
    device.pull = async (_remote, local) => void pulled.push(local);
    const dir = await mkdtemp(join(tmpdir(), 'rec-'));
    const recorder = startRecorder(device, dir, 170, () => clock);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const segments = await recorder.stop();
    expect(segments.map((segment) => segment.file.slice(-15))).toEqual(['segment-001.mp4', 'segment-002.mp4', 'segment-003.mp4']);
    expect(segments[1].startMs).toBe(1000);
    expect(pulled).toHaveLength(3);
  });
});
