import { describe, expect, it } from 'vitest';

import { simulateRound, winRate } from './simulate';

const ROUNDS = 200;

/**
 * The arena is a playable ad: a player who does what the tutorial teaches (summon, merge, break
 * rocks) should win on the default difficulty, and skipping straight to Battle should not.
 * Re-run after touching hero stats, lineups or the economy (`src/game/config.ts`, `setup.ts`).
 */
describe('balance', () => {
  it('a merging player almost always wins on normal', () => {
    expect(winRate('normal', 'merge', ROUNDS)).toBeGreaterThanOrEqual(0.9);
  });

  it('pressing Battle straight away loses on normal', () => {
    expect(winRate('normal', 'idle', ROUNDS)).toBeLessThanOrEqual(0.05);
  });

  it('summoning without merging is a coin flip at best on normal', () => {
    expect(winRate('normal', 'summon-only', ROUNDS)).toBeLessThanOrEqual(0.6);
  });

  it('easy is winnable without merging, hard needs merging', () => {
    expect(winRate('easy', 'summon-only', ROUNDS)).toBeGreaterThanOrEqual(0.8);
    expect(winRate('hard', 'merge', ROUNDS)).toBeGreaterThanOrEqual(0.5);
    expect(winRate('hard', 'summon-only', ROUNDS)).toBeLessThanOrEqual(0.1);
  });

  it('the tutorial merge breaks the first rock and pays out a summon', () => {
    const state = simulateRound('normal', 'merge', 1);
    expect(state.rocksBroken).toBeGreaterThanOrEqual(1);
    expect(state.mergeCount).toBeGreaterThanOrEqual(2);
  });

  it('every round ends in a result within the battle time limit', () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      expect(['won', 'lost']).toContain(
        simulateRound('normal', 'merge', seed).phase,
      );
    }
  });
});
