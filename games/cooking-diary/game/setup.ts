import { createRandom } from '../../../runtime/random';

import { AD, DIFFICULTY, TIMING } from './config';
import { spawnCustomer } from './customers';
import { STATION_ORDER } from './dishes';

import type { GameOptions, GameState, SlotState } from './types';

const SLOTS_PER_STATION = 2;

const emptySlots = (): SlotState[] =>
  Array.from({ length: SLOTS_PER_STATION }, () => ({ status: 'empty' }));

const initialState = (options: GameOptions): GameState => ({
  options: options.isAd
    ? { ...options, roundSeconds: AD.roundSeconds }
    : options,
  random: createRandom(options.seed),
  cues: [],
  goal: options.isAd ? AD.customers : DIFFICULTY[options.difficulty].goal,
  clock: 0,
  phase: 'ready',
  phaseTime: 0,
  timeLeft: options.isAd ? AD.roundSeconds : options.roundSeconds,
  coins: 0,
  customers: [],
  arrivalCooldown: TIMING.firstArrivalSeconds,
  stations: STATION_ORDER.map((dish) => ({
    dish,
    slots: emptySlots(),
    tapAge: Number.POSITIVE_INFINITY,
  })),
  dishFlights: [],
  coinFlights: [],
  floaters: [],
  particles: [],
  tutorial: 'cook',
  idleTime: 0,
  nextId: 0,
  customersArrived: 0,
  servedCount: 0,
  angryCount: 0,
  combo: 0,
  bestCombo: 0,
  sinceLastServed: Number.POSITIVE_INFINITY,
  comboBurstAge: Number.POSITIVE_INFINITY,
});

export const createGame = (options: GameOptions) => {
  const state = initialState(options);
  // The first order is already visible behind Play. Patience starts only on tap.
  if (options.isAd) spawnCustomer(state);
  return state;
};
