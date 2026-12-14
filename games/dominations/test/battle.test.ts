import { describe, expect, it } from 'vitest';

import { ROUND_SECONDS, UNITS } from '../game/config';
import {
  cardRect,
  createBattle,
  deployPoint,
  END_BUTTON,
  finished,
  handlePointer,
  hasTroops,
  hintPoint,
  isOutside,
  isStoreTarget,
  showHint,
  step,
  wallY,
  type Battle,
} from '../game/session';

import type { Point } from '../../../runtime/types';

const DT = 1 / 30;

const tap = (s: Battle, p: Point) => handlePointer(s, { phase: 'down', x: p.x, y: p.y });

const run = (s: Battle, seconds: number, onTick?: (s: Battle) => void) => {
  for (let t = 0; t < seconds && !finished(s); t += DT) {
    onTick?.(s);
    step(s, DT);
  }
  return s;
};

/** Taps where the tutorial hand points whenever a squad is ready, like a viewer following it. */
const followTheHand = (seed: number) => {
  const s = createBattle(seed);
  let last = -10;
  return run(s, ROUND_SECONDS + 5, (state) => {
    if (state.time - last < 1.2) return;
    last = state.time;
    tap(state, hintPoint(state));
  });
};

describe('DomiNations battle playable', () => {
  it('a viewer who follows the hand destroys the Town Center and wins', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = followTheHand(seed);
      expect(s.phase).toBe('won');
      expect(s.centerDownAt).not.toBeNull();
      expect(s.badges[0]).not.toBeNull();
      expect(s.gold + s.food).toBeGreaterThan(5000);
    }
  });

  it('the raid is short enough for an ad', () => {
    const times = Array.from({ length: 10 }, (_, i) => followTheHand(i + 1).centerDownAt ?? Infinity);
    expect(Math.max(...times)).toBeLessThan(45);
  });

  it('a viewer who never taps still sees squads march in and the round end', () => {
    const s = run(createBattle(7), ROUND_SECONDS + 10);
    expect(s.deploys).toBeGreaterThan(3);
    expect(finished(s)).toBe(true);
  });

  it('troops always land in the meadow outside the walls', () => {
    const s = createBattle(3);
    for (const p of [
      { x: 270, y: 300 },
      { x: 10, y: 380 },
      { x: 530, y: 900 },
      { x: 200, y: 560 },
    ]) {
      const at = deployPoint(s, p);
      expect(isOutside(at)).toBe(true);
      expect(at.y).toBeGreaterThan(wallY(at.x));
    }
  });

  it('a tap deploys one squad of the selected card and spends its stock', () => {
    const s = createBattle(1);
    tap(s, cardRect(s, 'archer'));
    expect(s.selected).toBe('archer');
    const card = cardRect(s, 'archer');
    expect(s.units).toHaveLength(0);
    tap(s, { x: 300, y: 680 });
    expect(s.units).toHaveLength(UNITS.archer.squad);
    expect(s.units.every((u) => u.kind === 'archer')).toBe(true);
    expect(s.stock.archer).toBe(UNITS.archer.stock - UNITS.archer.squad);
    expect(card.y).toBeGreaterThan(680);
  });

  it('the hint stops asking for troops once every card is empty', () => {
    const s = createBattle(4);
    for (let i = 0; i < 40 && hasTroops(s); i++) {
      for (const kind of ['infantry', 'archer', 'rider'] as const) tap(s, cardRect(s, kind));
      tap(s, { x: 300, y: 680 });
    }
    expect(hasTroops(s)).toBe(false);
    s.idle = 10;
    expect(showHint(s)).toBe(false);
  });

  it('End Battle before any damage counts as a defeat', () => {
    const s = createBattle(1);
    tap(s, { x: END_BUTTON.x + 10, y: END_BUTTON.y + 10 });
    expect(s.phase).toBe('lost');
  });

  it('the store opens only once the result card is up', () => {
    const s = followTheHand(2);
    expect(s.phase).toBe('won');
    expect(isStoreTarget(s)).toBe(false);
    run(s, 0);
    for (let t = 0; t < 1.2; t += DT) step(s, DT);
    expect(isStoreTarget(s)).toBe(true);
  });
});
