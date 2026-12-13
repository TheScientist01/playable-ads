import { tapSlot, tapStation } from '../game/kitchen';
import { startRound, stepGame } from '../game/session';
import { createGame } from '../game/setup';
import { bestMove } from '../game/tutorial';

import type { Difficulty, GameState } from '../game/types';

/** Seconds a simulated player needs between two taps; `null` never taps. */
export type Strategy = 'idle' | 'slow' | 'casual' | 'skilled';

const REACTION_SECONDS: Record<Strategy, number | null> = {
  idle: null,
  slow: 1.4,
  casual: 0.9,
  skilled: 0.45,
};

const FRAME_SECONDS = 1 / 30;
const MAX_FRAMES = 30 * 400;
const DEFAULT_ROUND_SECONDS = 60;

const playMove = (state: GameState) => {
  const move = bestMove(state);
  if (!move) return false;
  if (move.kind === 'cook') return tapStation(state, move.station);
  return tapSlot(state, move.station, move.slot);
};

/** Plays one round headlessly and returns its final state. */
export const simulateRound = (
  difficulty: Difficulty,
  strategy: Strategy,
  seed: number,
) => {
  const state = createGame({
    difficulty,
    seed,
    roundSeconds: DEFAULT_ROUND_SECONDS,
  });
  startRound(state);
  const reaction = REACTION_SECONDS[strategy];
  let cooldown = 0;
  for (let frame = 0; frame < MAX_FRAMES; frame += 1) {
    if (state.phase === 'won' || state.phase === 'lost') break;
    cooldown -= FRAME_SECONDS;
    if (reaction !== null && cooldown <= 0 && playMove(state)) {
      cooldown = reaction;
    }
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
