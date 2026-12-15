import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { completeJson } from '../../models/json.ts';
import type { Model } from '../../models/model.ts';
import type { Device } from '../../tools/adb.ts';
import { describeAction, guardPurchase, parseDecision, toDevice, type Action, type Decision } from './actions.ts';
import { SYSTEM, stepPrompt, type Goal } from './prompts.ts';
import { createStuckDetector } from './stuck.ts';

export type Vision = {
  shrink: (png: Buffer) => Promise<{ jpeg: Buffer; scale: number; width: number; height: number }>;
  hash: (png: Buffer) => Promise<string>;
};

export type PlayDeps = {
  device: Device;
  model: Model;
  vision: Vision;
  log: (message: string) => void;
  /** Milliseconds since the run's clock started; shared with the recorder. */
  clock: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Save and restore the emulator, so a stuck agent can go back to the last goal it reached. */
  checkpoint?: (name: string) => Promise<void>;
  restore?: (name: string) => Promise<void>;
};

export type PlayOptions = {
  pkg: string;
  goals: Goal[];
  maxSteps: number;
  maxMs: number;
  stuckRepeats: number;
  settleMs: number;
  /** A screen of one flat colour for this long means the game is not drawing (often a GPU problem). */
  blankMs?: number;
  screensDir: string;
  actionsFile: string;
};

export type PlayOutcome = {
  goalsReached: string[];
  steps: number;
  stoppedBecause: 'goals' | 'steps' | 'time' | 'blank';
  notes: string[];
  relaunches: number;
};

const HISTORY = 8;
const NOTES = 12;

const perform = async (device: Device, action: Action, sleep: (ms: number) => Promise<void>) => {
  switch (action.type) {
    case 'tap':
      return device.tap(action.x, action.y);
    case 'long_press':
      return device.swipe(action.x, action.y, action.x, action.y, action.ms);
    case 'swipe':
      return device.swipe(action.x, action.y, action.x2, action.y2, action.ms);
    case 'wait':
      return sleep(action.seconds * 1000);
    case 'back':
      return device.back();
    case 'text':
      return device.text(action.text);
    case 'stuck':
      return undefined;
  }
};

/** The average hash of a screen of one colour. */
const FLAT = '0'.repeat(16);

export const playGame = async (deps: PlayDeps, options: PlayOptions): Promise<PlayOutcome> => {
  const { device, model, vision, log, clock } = deps;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  await mkdir(options.screensDir, { recursive: true });
  const stuck = createStuckDetector(options.stuckRepeats);
  const history: string[] = [];
  const notes: string[] = [];
  const reached: string[] = [];
  let goalIndex = 0;
  let relaunches = 0;
  let hint: string | undefined;
  let blankSince: number | undefined;
  const started = clock();

  const record = (entry: Record<string, unknown>) => appendFile(options.actionsFile, `${JSON.stringify({ t: clock(), ...entry })}\n`);

  const relaunch = async (why: string) => {
    relaunches++;
    log(`  relaunching: ${why}`);
    await device.stop(options.pkg);
    await device.launch(options.pkg);
    await record({ event: 'relaunch', why });
    await sleep(5000);
  };

  for (let step = 1; step <= options.maxSteps; step++) {
    if (clock() - started > options.maxMs) return { goalsReached: reached, steps: step - 1, stoppedBecause: 'time', notes, relaunches };

    if ((await device.foreground()) !== options.pkg) await relaunch('the game was not in the foreground');

    const png = await device.screenshot();
    // A flat screen has nothing to decide on: wait without asking the model, and give up if it lasts.
    if ((await vision.hash(png)) === FLAT) {
      blankSince ??= clock();
      if (clock() - blankSince > (options.blankMs ?? 90_000)) {
        await writeFile(join(options.screensDir, 'blank.png'), png);
        return { goalsReached: reached, steps: step, stoppedBecause: 'blank', notes, relaunches };
      }
      await record({ step, event: 'blank' });
      await sleep(5000);
      continue;
    }
    blankSince = undefined;
    const view = await vision.shrink(png);
    const frame = { width: view.width, height: view.height };
    const goal = options.goals[goalIndex];

    let decision: Decision;
    try {
      decision = guardPurchase(
        await completeJson(
          model,
          {
            system: SYSTEM,
            prompt: stepPrompt({ goal, goalIndex, goalCount: options.goals.length, frame, history, notes, hint }),
            images: [{ data: view.jpeg, mediaType: 'image/jpeg' }],
          },
          (value) => parseDecision(value, frame),
        ),
      );
    } catch (error) {
      log(`  step ${step}: unusable answer (${error instanceof Error ? error.message : error}); waiting`);
      await record({ step, goal: goal.id, error: String(error) });
      await sleep(options.settleMs);
      continue;
    }
    hint = undefined;

    const action = toDevice(decision.action, view.scale);
    log(`  ${step} [${goal.id}] ${decision.screen}: ${describeAction(decision.action)}  ${decision.observation.slice(0, 90)}`);
    if (step % 10 === 1 || decision.goalDone) await writeFile(join(options.screensDir, `step-${String(step).padStart(4, '0')}.png`), png);
    await record({ step, goal: goal.id, screen: decision.screen, observation: decision.observation, action, goalDone: decision.goalDone });
    if (decision.note) notes.push(decision.note);
    if (notes.length > NOTES) notes.splice(0, notes.length - NOTES);

    if (decision.goalDone) {
      reached.push(goal.id);
      stuck.progress();
      history.length = 0;
      await record({ event: 'goal', goal: goal.id });
      log(`  ✓ goal "${goal.id}"`);
      await deps.checkpoint?.(`goal-${goal.id}`).catch((error: unknown) => log(`  could not save a checkpoint: ${error}`));
      if (++goalIndex >= options.goals.length) return { goalsReached: reached, steps: step, stoppedBecause: 'goals', notes, relaunches };
      continue;
    }

    await perform(device, action, sleep);
    history.push(`${decision.screen}: ${describeAction(decision.action)}`);
    if (history.length > HISTORY) history.shift();
    if (action.type === 'wait') continue;
    await sleep(options.settleMs);

    stuck.push(await vision.hash(await device.screenshot()));
    if (action.type === 'stuck' || stuck.stuck()) {
      const level = stuck.escalate();
      await record({ event: 'stuck', level });
      if (level === 1) hint = 'The screen has not changed after your last actions. Try something different: another button, a swipe, back, or waiting.';
      else if (level === 2) await device.back();
      else if (level === 3) await relaunch('stuck on one screen');
      else {
        const last = reached.at(-1);
        if (last && deps.restore) {
          log(`  restoring the checkpoint after "${last}"`);
          await deps.restore(`goal-${last}`);
          stuck.progress();
        } else await relaunch('still stuck');
      }
    }
  }
  return { goalsReached: reached, steps: options.maxSteps, stoppedBecause: 'steps', notes, relaunches };
};
