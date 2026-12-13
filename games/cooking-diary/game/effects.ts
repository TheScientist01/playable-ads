import {
  type BurstOptions,
  spawnBurst as spawnLayerBurst,
  spawnFloater as spawnLayerFloater,
  stepEffectsLayer,
} from '../../../runtime/effects';

import { TIMING } from './config';
import { coinIconCenter } from './layout';

import type { GameState } from './types';

const COIN_FLOATER_SIZE = 28;
const COIN_FLOATER_OFFSET = 34;
const COIN_COLOR = '#ffcf3f';

export const spawnFloater = (
  state: GameState,
  x: number,
  y: number,
  text: string,
  color: string,
  size: number,
) => spawnLayerFloater(state, { x, y, text, color, size });

export const spawnBurst = (
  state: GameState,
  x: number,
  y: number,
  color: string,
  options: BurstOptions,
) => spawnLayerBurst(state, state.random, x, y, color, options);

/** Ages every effect; coins are credited (and the goal checked) as their flight lands. */
export const stepEffects = (state: GameState, deltaSeconds: number) => {
  stepEffectsLayer(state, deltaSeconds);
  state.comboBurstAge += deltaSeconds;

  state.dishFlights.forEach((flight) => {
    flight.age += deltaSeconds;
  });
  state.dishFlights = state.dishFlights.filter(
    (flight) => flight.age < TIMING.dishFlightSeconds,
  );

  state.coinFlights.forEach((flight) => {
    flight.age += deltaSeconds;
    if (flight.isCredited || flight.age < TIMING.coinFlightSeconds) return;
    flight.isCredited = true;
    state.coins += flight.amount;
    spawnFloater(
      state,
      coinIconCenter.x + COIN_FLOATER_OFFSET,
      coinIconCenter.y + COIN_FLOATER_OFFSET,
      `+${flight.amount}`,
      COIN_COLOR,
      COIN_FLOATER_SIZE,
    );
  });
  state.coinFlights = state.coinFlights.filter((flight) => !flight.isCredited);
};

export const hasPendingCoins = (state: GameState) =>
  state.coinFlights.some((flight) => !flight.isCredited);
