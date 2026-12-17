import { describe, expect, it } from 'vitest';

import { WALL } from '../game/config';
import {
  aliveRaiders,
  createBattle,
  finished,
  handlePointer,
  hintPoint,
  homesSaved,
  IDEAL,
  isStoreTarget,
  RAIDERS_TOTAL,
  step,
  toScreen,
  type Battle,
} from '../game/session';

import type { Point } from '../../../runtime/types';

const DT = 1 / 30;

const runUntil = (s: Battle, done: (s: Battle) => boolean, limit = 90, onTick?: (s: Battle) => void) => {
  for (let t = 0; t < limit && !done(s); t += DT) {
    onTick?.(s);
    step(s, DT);
  }
  return s;
};

/** A finger dragged from one world point to another over the stage, a step a frame. */
const drag = (s: Battle, from: Point, to: Point, steps = 24) => {
  const a = toScreen(s, from);
  handlePointer(s, { phase: 'down', x: a.x, y: a.y });
  for (let i = 1; i <= steps; i++) {
    const p = toScreen(s, { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
    handlePointer(s, { phase: 'move', x: p.x, y: p.y });
    step(s, DT);
  }
  const b = toScreen(s, to);
  handlePointer(s, { phase: 'up', x: b.x, y: b.y });
};

const tap = (s: Battle, p: Point) => {
  handlePointer(s, { phase: 'down', x: p.x, y: p.y });
  handlePointer(s, { phase: 'up', x: p.x, y: p.y });
};

describe('DomiNations hold-the-wall playable', () => {
  it('a viewer who never touches the screen still sees the wall rise, the horde fall and the victory screen', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = runUntil(createBattle(seed), finished);
      expect(s.phase).toBe('won');
      expect(s.walls.length).toBeGreaterThan(8);
      expect(s.kills).toBe(RAIDERS_TOTAL);
      expect(s.time).toBeLessThan(40);
    }
  });

  it('a wall drawn across the pass stops the charge short of the town', () => {
    const s = createBattle(3);
    step(s, DT);
    drag(s, IDEAL.from, IDEAL.to);
    expect(s.walls.length).toBeGreaterThan(8);
    expect(s.stone).toBeLessThan(WALL.stone);
    runUntil(s, (state) => state.chargedAt !== null, 3);
    expect(s.chargedAt).not.toBeNull();
    // A while into the charge, the horde is at the wall, not past it.
    runUntil(s, (state) => state.time > (state.chargedAt ?? 0) + 4);
    expect(aliveRaiders(s).some((r) => r.state === 'wall')).toBe(true);
  });

  it('following the hand wins quicker than waiting, and saves the town', () => {
    const idle = runUntil(createBattle(2), finished);
    for (let seed = 1; seed <= 6; seed++) {
      const s = createBattle(seed);
      step(s, DT);
      drag(s, IDEAL.from, IDEAL.to);
      let last = -10;
      runUntil(s, finished, 90, (state) => {
        const at = hintPoint(state);
        if (!at || state.time - last < 0.4) return;
        last = state.time;
        tap(state, at);
      });
      expect(s.phase).toBe('won');
      expect(s.time).toBeLessThan(idle.time);
      expect(homesSaved(s)).toBeGreaterThan(8);
    }
  });

  it('the store opens only once the victory screen is up', () => {
    const s = createBattle(4);
    expect(isStoreTarget(s)).toBe(false);
    runUntil(s, finished);
    expect(isStoreTarget(s)).toBe(false);
    runUntil(s, isStoreTarget, 5);
    expect(isStoreTarget(s)).toBe(true);
  });
});
