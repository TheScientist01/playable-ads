import {
  type BurstOptions,
  spawnBurst as spawnLayerBurst,
  spawnFloater as spawnLayerFloater,
  stepEffectsLayer,
} from '../../../runtime/effects';

import { TIMING } from './config';
import { coinCounterCenter } from './layout';

import type { GameState } from './types';

const COIN_FLOATER_SIZE = 30;
const SHAKE_DECAY_PER_SECOND = 3;
const COIN_COLOR = '#ffd84a';

export const spawnFloater = (
  state: GameState,
  x: number,
  y: number,
  text: string,
  color: string,
  size: number,
) => spawnLayerFloater(state, { x, y, text, color, size });

/** A ring of particles flying out of a point (spawns, merges, hits, rock shards, deaths). */
export const spawnBurst = (
  state: GameState,
  x: number,
  y: number,
  color: string,
  options: BurstOptions,
) => spawnLayerBurst(state, state.random, x, y, color, options);

export const addScreenShake = (state: GameState, amount: number) => {
  state.screenShake = Math.max(state.screenShake, amount);
};

/** Ages every effect, removes the finished ones, and credits coins as their flight lands. */
export const stepEffects = (state: GameState, deltaSeconds: number) => {
  state.screenShake = Math.max(
    0,
    state.screenShake - deltaSeconds * SHAKE_DECAY_PER_SECOND,
  );
  stepEffectsLayer(state, deltaSeconds);

  const previousCoins = state.coins;
  state.coinFlights.forEach((flight) => {
    flight.age += deltaSeconds;
    if (flight.isCredited || flight.age < TIMING.coinFlightSeconds) return;
    flight.isCredited = true;
    state.coins += flight.amount;
    spawnFloater(
      state,
      coinCounterCenter.x,
      coinCounterCenter.y - COIN_FLOATER_SIZE,
      `+${flight.amount}`,
      COIN_COLOR,
      COIN_FLOATER_SIZE,
    );
  });
  if (state.coins > previousCoins) state.cues.push('coin');
  state.coinFlights = state.coinFlights.filter((flight) => !flight.isCredited);
};
