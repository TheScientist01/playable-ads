import { describe, expect, it } from 'vitest';

import { AGE_UP_ARMED } from '../game/session';
import { ECONOMY, FELLING, RAID_TOWERS } from '../game/config';
import {
  ageButton,
  ageProgress,
  createVillage,
  finished,
  handlePointer,
  hintPoint,
  isStoreTarget,
  RAIDERS_TOTAL,
  step,
  toScreen,
  treeMiddle,
  type Village,
} from '../game/session';
import { AGES, HOMES, MEDIEVAL_TOWERS, TOWER_SLOTS, WALL_PIECES } from '../game/village-art';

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
    if (!at || state.time - last < 0.5 || state.time - state.sceneAt < 0.45) return;
    last = state.time;
    tap(state, at);
  });
  return s;
};

const middle = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const standingSprites = (s: Village) => s.buildings.filter((b) => b.goneAt === null).map((b) => b.sprite);

describe('DomiNations rise-of-an-empire playable', () => {
  it('a viewer who never taps still sees the whole story and the victory screen', () => {
    const s = runUntil(createVillage(1), finished);
    expect(s.phase).toBe('won');
    expect(s.age).toBe(2);
    expect(s.trees.every((t) => t.goneAt !== null)).toBe(true);
    expect(s.towers).toBe(RAID_TOWERS);
    expect(s.time).toBeLessThan(50);
  });

  it('following the hand is quicker than waiting, and ends with the totals of the video', () => {
    const idle = runUntil(createVillage(2), finished);
    for (let seed = 1; seed <= 10; seed++) {
      const s = followTheHand(seed);
      expect(s.phase).toBe('won');
      expect(s.time).toBeLessThan(idle.time);
      expect({ gold: s.gold, food: s.food }).toEqual(ECONOMY.final);
    }
  });

  it('every barbarian falls before the town rises to the Medieval Age', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = createVillage(seed);
      runUntil(s, (state) => state.age === 2);
      expect(s.kills).toBe(RAIDERS_TOTAL);
      expect(s.raiders.filter((r) => r.diedAt === null)).toHaveLength(0);
    }
  });

  it('the first tap sets the tribe chopping, and the viewer\'s own taps fell a tree', () => {
    const s = createVillage(3);
    runUntil(s, (state) => state.time > 0.3);
    expect(s.scene).toBe('hook');
    expect(s.peons.every((p) => p.tree === null)).toBe(true);
    const tree = s.trees[s.trees.length - 1];
    tap(s, toScreen(s, treeMiddle(tree)));
    expect(s.scene).toBe('clearing');
    expect(s.peons.every((p) => p.tree !== null)).toBe(true);
    expect(tree.hits).toBe(FELLING.treeHits - 1);
    tap(s, toScreen(s, treeMiddle(tree)));
    expect(tree.fellAt).not.toBeNull();
    expect(s.gold).toBe(ECONOMY.tree);
  });

  it('each age waits for its AGE UP: the forest first, then the raid', () => {
    const s = createVillage(4);
    tap(s, { x: 480, y: 270 });
    runUntil(s, (state) => state.scene === 'ageUp');
    expect(ageProgress(s)).toBe(1);
    expect(s.trees.every((t) => t.goneAt !== null)).toBe(true);
    expect(standingSprites(s)).toEqual(AGES.camp.map((b) => b.sprite));
    step(s, AGE_UP_ARMED + 0.05);
    tap(s, middle(ageButton(s)));
    expect(s.age).toBe(1);
    runUntil(s, (state) => state.scene === 'raid');
    expect(standingSprites(s)).toEqual(AGES.stone.map((b) => b.sprite));
    step(s, 0.5);
    for (let i = RAID_TOWERS - 1; i >= 0; i--) tap(s, toScreen(s, TOWER_SLOTS[i]));
    expect(s.towers).toBe(RAID_TOWERS);
    runUntil(s, (state) => state.scene === 'ageUp');
    expect(s.kills).toBe(RAIDERS_TOTAL);
    step(s, AGE_UP_ARMED + 0.05);
    tap(s, middle(ageButton(s)));
    expect(s.age).toBe(2);
    runUntil(s, finished);
    const towers = s.buildings.filter((b) => b.kind === 'tower' && b.goneAt === null).map((b) => b.sprite);
    expect(towers).toEqual(MEDIEVAL_TOWERS.map((t) => t.sprite));
  });

  it('the Medieval town has every home and the whole stone wall, and the store opens only once the screen is up', () => {
    const s = followTheHand(5);
    expect(s.buildings.filter((b) => b.kind === 'home' && b.goneAt === null)).toHaveLength(HOMES.length);
    expect(s.walls.filter((w) => w.goneAt === null)).toHaveLength(WALL_PIECES.length);
    expect(isStoreTarget(s)).toBe(false);
    for (let t = 0; t < 2; t += DT) step(s, DT);
    expect(isStoreTarget(s)).toBe(true);
  });
});
