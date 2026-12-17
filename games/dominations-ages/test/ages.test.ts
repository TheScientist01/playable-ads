import { describe, expect, it } from 'vitest';

import { AGES, TRACK } from '../game/config';
import { createRun, finished, gateX, handlePointer, isStoreTarget, nextRow, step, toScreen, type Run } from '../game/session';

const DT = 1 / 30;

const runUntil = (s: Run, done: (s: Run) => boolean, limit = 120, onTick?: (s: Run) => void) => {
  for (let t = 0; t < limit && !done(s); t += DT) {
    onTick?.(s);
    step(s, DT);
  }
  return s;
};

/** Holds a finger down and drags the army to the given gate side, as a viewer steering would. */
const steerTo = (s: Run, side: 0 | 1) => {
  const from = toScreen(s, { x: s.army.x, y: s.army.y });
  handlePointer(s, { phase: 'down', x: from.x, y: from.y });
  const to = toScreen(s, { x: gateX(side), y: s.army.y });
  handlePointer(s, { phase: 'move', x: from.x + (to.x - from.x) / 1.35, y: from.y });
  handlePointer(s, { phase: 'up', x: to.x, y: from.y });
};

describe('DomiNations army-through-the-ages playable', () => {
  it('a viewer who never touches the screen still marches through every age, bombs the stronghold and wins', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = runUntil(createRun(seed), finished);
      expect(s.phase).toBe('won');
      expect(s.retries).toBe(0);
      expect(s.army.age).toBe(AGES.length - 1);
      expect(s.fortress.brokenAt).not.toBeNull();
      expect(s.kills).toBeGreaterThan(300);
      expect(s.time).toBeLessThan(45);
    }
  });

  it('every pair of gates is passed and each age gate taken on the way', () => {
    const s = runUntil(createRun(2), finished);
    expect(s.rows.every((row) => row.passedAt !== null)).toBe(true);
    const ageGates = s.rows.filter((row) => row.gates[row.taken ?? 0].kind === 'age');
    expect(ageGates).toHaveLength(AGES.length - 1);
  });

  it('taking the worse gate every time loses the army, and it marches out again', () => {
    const s = createRun(3);
    let fell = false;
    runUntil(s, (state) => fell || finished(state), 60, (state) => {
      if (state.scene === 'fallen') fell = true;
      const row = nextRow(state);
      if (!row || state.army.y - row.y > 140) return;
      // The worse of the pair: the minus gate where there is one, else the smaller number.
      const worse: 0 | 1 = row.gates[0].kind === 'sub' ? 0 : row.gates[1].kind === 'sub' ? 1 : row.gates[0].kind === 'age' ? 1 : 0;
      if (Math.sign(state.army.target) !== (worse ? 1 : -1)) steerTo(state, worse);
    });
    expect(fell).toBe(true);
    runUntil(s, (state) => state.retries > 0, 5);
    expect(s.retries).toBe(1);
    expect(s.army.count).toBeGreaterThan(0);
    expect(s.army.age).toBe(0);
  });

  it('the air strike can be called with a tap as soon as it is asked for', () => {
    const s = createRun(4);
    runUntil(s, (state) => state.scene === 'strike');
    const t = s.time;
    handlePointer(s, { phase: 'down', x: 480, y: 400 });
    handlePointer(s, { phase: 'up', x: 480, y: 400 });
    expect(s.bombersAt).toBeCloseTo(t, 5);
    runUntil(s, finished);
    expect(s.phase).toBe('won');
  });

  it('the store opens only once the victory screen is up', () => {
    const s = createRun(5);
    runUntil(s, finished);
    expect(isStoreTarget(s)).toBe(false);
    runUntil(s, isStoreTarget, 5);
    expect(isStoreTarget(s)).toBe(true);
  });

  it('the track is laid out north of the start in order', () => {
    expect(TRACK.map((stop) => stop.at)).toEqual([...TRACK.map((stop) => stop.at)].sort((a, b) => a - b));
  });
});
