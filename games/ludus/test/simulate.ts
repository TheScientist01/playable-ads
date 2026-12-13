import { startBattle } from '../game/battle';
import {
  canSummon,
  findMergePair,
  hasPendingCoins,
  mergeUnits,
  summon,
} from '../game/prep';
import { startRound, stepGame } from '../game/session';
import { createGame } from '../game/setup';

import type { Difficulty, GameState } from '../game/types';

/** How a simulated player spends the preparation phase. */
export type Strategy = 'idle' | 'summon-only' | 'merge';

const FRAME_SECONDS = 1 / 60;
const MAX_FRAMES = 60 * 60;
const DEFAULT_COINS = 12;
const DEFAULT_PREP_SECONDS = 30;

const playPrep = (state: GameState, strategy: Strategy) => {
  if (strategy === 'idle') return;
  for (let frame = 0; frame < MAX_FRAMES; frame += 1) {
    const pair = strategy === 'merge' ? findMergePair(state) : null;
    if (pair) {
      mergeUnits(state, pair[0], pair[1]);
    } else if (canSummon(state)) {
      summon(state);
    } else if (!hasPendingCoins(state)) {
      return;
    }
    stepGame(state, FRAME_SECONDS);
  }
};

/** Plays one round headlessly and returns its final state (`won` or `lost`). */
export const simulateRound = (
  difficulty: Difficulty,
  strategy: Strategy,
  seed: number,
) => {
  const state = createGame({
    difficulty,
    seed,
    startCoins: DEFAULT_COINS,
    prepSeconds: DEFAULT_PREP_SECONDS,
  });
  startRound(state);
  playPrep(state, strategy);
  startBattle(state);
  for (let frame = 0; frame < MAX_FRAMES; frame += 1) {
    if (state.phase === 'won' || state.phase === 'lost') break;
    stepGame(state, FRAME_SECONDS);
  }
  return state;
};

export const winRate = (
  difficulty: Difficulty,
  strategy: Strategy,
  rounds: number,
) => {
  let wins = 0;
  for (let seed = 1; seed <= rounds; seed += 1) {
    if (simulateRound(difficulty, strategy, seed).phase === 'won') wins += 1;
  }
  return wins / rounds;
};
