import { describe, expect, it } from 'vitest';

import { ECONOMY, TOWER_COUNT } from '../game/config';
import {
  checkButton,
  createVillage,
  finished,
  handlePointer,
  hintPoint,
  isStoreTarget,
  peonChoice,
  step,
  trayCard,
  type Village,
} from '../game/session';
import { HOMES, VILLAGES, WALL_PIECES } from '../game/village-art';

import type { Point } from '../../../runtime/types';

const DT = 1 / 30;

const tap = (s: Village, p: Point) => {
  handlePointer(s, { phase: 'down', x: p.x, y: p.y });
  handlePointer(s, { phase: 'up', x: p.x, y: p.y });
};

const runUntil = (s: Village, done: (s: Village) => boolean, limit = 90, onTick?: (s: Village) => void) => {
  for (let t = 0; t < limit && !done(s); t += DT) {
    onTick?.(s);
    step(s, DT);
  }
  return s;
};

/** Taps where the hand would point, a beat after each step asks, like a viewer following it. */
const followTheHand = (seed: number) => {
  const s = createVillage(seed);
  let last = -10;
  runUntil(s, finished, 90, (state) => {
    const at = hintPoint(state);
    if (!at || state.time - last < 0.6 || state.time - state.sceneAt < 0.4) return;
    last = state.time;
    tap(state, at);
  });
  return s;
};

const middle = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

describe('DomiNations build-your-village playable', () => {
  it('a viewer who never taps still sees the whole story and the victory screen', () => {
    const s = runUntil(createVillage(1), finished);
    expect(s.phase).toBe('won');
    expect(s.peonKind).toBe('male');
    expect(s.village).toBe(1);
    expect(s.towers).toBe(TOWER_COUNT);
    expect(s.time).toBeLessThan(75);
  });

  it('following the hand is quicker than waiting, and ends with the totals of the video', () => {
    const idle = runUntil(createVillage(2), finished);
    for (let seed = 1; seed <= 10; seed++) {
      const s = followTheHand(seed);
      expect(s.phase).toBe('won');
      expect(s.time).toBeLessThan(idle.time);
      expect(s.time).toBeLessThan(50);
      expect({ gold: s.gold, food: s.food, speed: s.speed }).toEqual(ECONOMY.final);
    }
  });

  it('every raider falls before the town grows', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = followTheHand(seed);
      expect(s.raiders.filter((r) => r.diedAt === null)).toHaveLength(0);
      expect(s.kills).toBeGreaterThan(0);
    }
  });

  it('the picked peon, the forest, the gold and the picked village follow one another', () => {
    const s = createVillage(3);
    step(s, DT);
    tap(s, middle(peonChoice('female')));
    expect(s.peonKind).toBe('female');
    runUntil(s, (state) => state.scene === 'forest');
    expect(s.trees.length).toBeGreaterThan(0);
    expect(s.buildings).toHaveLength(0);
    tap(s, hintPoint(s) ?? { x: 0, y: 0 });
    expect(s.scene).toBe('confirm');
    tap(s, checkButton(s));
    expect(s.scene).toBe('clearing');
    runUntil(s, (state) => state.scene === 'collect');
    expect(s.trees.every((t) => t.goneAt !== null)).toBe(true);
    tap(s, { x: 480, y: 270 });
    expect(s.gold).toBe(ECONOMY.forestGold);
    runUntil(s, (state) => state.scene === 'pickVillage');
    step(s, 0.5);
    tap(s, middle(trayCard(s, 2)));
    expect(s.village).toBe(2);
    expect(s.gold).toBe(ECONOMY.forestGold - ECONOMY.villageCost);
    expect(s.buildings.map((b) => b.sprite)).toEqual(VILLAGES[2].buildings.map((b) => b.sprite));
  });

  it('the grown town has every home and the whole wall, and the store opens only once the screen is up', () => {
    const s = followTheHand(4);
    expect(s.buildings.filter((b) => b.kind === 'home')).toHaveLength(HOMES.length);
    expect(s.walls).toHaveLength(WALL_PIECES.length);
    expect(isStoreTarget(s)).toBe(false);
    for (let t = 0; t < 2; t += DT) step(s, DT);
    expect(isStoreTarget(s)).toBe(true);
  });
});
