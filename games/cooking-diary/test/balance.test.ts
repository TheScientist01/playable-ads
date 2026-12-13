import { describe, expect, it } from 'vitest';

import { simulateRound, winRate } from './simulate';

const ROUNDS = 200;

/**
 * The restaurant is a playable ad: a player who keeps cooking and serving at a relaxed pace wins on
 * the default difficulty with some time to spare, a slow one usually does not, an idle one never.
 * Re-run after touching prices, timings, goals or patience (`src/game/config.ts`, `dishes.ts`).
 */
describe('balance', () => {
  it('a casual player always reaches the goal on normal', () => {
    expect(winRate('normal', 'casual', ROUNDS)).toBeGreaterThanOrEqual(0.95);
  });

  it('a slow player usually misses it on normal, an idle one always does', () => {
    expect(winRate('normal', 'slow', ROUNDS)).toBeLessThanOrEqual(0.4);
    expect(winRate('normal', 'idle', ROUNDS)).toBe(0);
  });

  it('easy forgives a slow player, hard needs a casual pace', () => {
    expect(winRate('easy', 'slow', ROUNDS)).toBeGreaterThanOrEqual(0.9);
    expect(winRate('hard', 'casual', ROUNDS)).toBeGreaterThanOrEqual(0.8);
    expect(winRate('hard', 'slow', ROUNDS)).toBeLessThanOrEqual(0.05);
  });

  it('a casual round on normal keeps some tension (the goal is not reached in the first half)', () => {
    const state = simulateRound('normal', 'casual', 1);
    expect(state.phase).toBe('won');
    expect(state.timeLeft).toBeLessThan(30);
  });

  it('the tutorial customer is served and combos happen', () => {
    const state = simulateRound('normal', 'casual', 2);
    expect(state.servedCount).toBeGreaterThanOrEqual(5);
    expect(state.bestCombo).toBeGreaterThanOrEqual(2);
  });
});
