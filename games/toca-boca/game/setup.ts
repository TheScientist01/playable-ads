import { createRandom } from '../../../runtime/random';

import { REVEAL, TIMING } from './config';

import type { GameOptions, GameState } from './types';

export const createGame = (options: GameOptions): GameState => ({
  options,
  random: createRandom(options.seed),
  cues: [],
  clock: 0,
  phase: 'ready',
  phaseTime: 0,
  finishSeconds: options.isAd ? REVEAL.finishSeconds : TIMING.finishSeconds,
  tab: 'furniture',
  wallpaper: options.wallpaper,
  repaints: 0,
  placed: [],
  drag: null,
  poofs: [],
  floaters: [],
  particles: [],
  cozyAge: Number.POSITIVE_INFINITY,
  idleTime: 0,
  hasPlacedOnce: false,
  nextId: 0,
});
