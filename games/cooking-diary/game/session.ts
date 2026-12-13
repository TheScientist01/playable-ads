import { TIMING } from './config';
import { isGoalReached, isWaiting, spawnCustomer } from './customers';
import { hasPendingCoins, spawnBurst, stepEffects } from './effects';
import { stepStations, tapSlot, tapStation } from './kitchen';
import { applianceAt, customerCenter, slotAt } from './layout';

import type { Customer, GameState, Phase } from './types';
import type { GamePointerEvent } from '../../../runtime/types';

const ANGRY_COLOR = '#ff5a5a';

export const startRound = (state: GameState) => {
  if (state.phase !== 'ready') return;
  state.phase = 'playing';
  state.phaseTime = 0;
};

/** The clock and patience wait while the scripted first order is being taught. */
const isTutorialRunning = (state: GameState) =>
  !state.options.isAd && state.tutorial !== 'free';

const walkOut = (state: GameState, customer: Customer) => {
  customer.leaving = 'angry';
  customer.leaveAge = 0;
  state.angryCount += 1;
  state.combo = 0;
  const center = customerCenter(customer.slot);
  spawnBurst(state, center.x, center.y, ANGRY_COLOR, {
    count: 12,
    speed: 140,
    size: 6,
    lifetime: 0.5,
  });
};

const stepCustomers = (state: GameState, deltaSeconds: number) => {
  state.customers.forEach((customer) => {
    customer.age += deltaSeconds;
    if (!isWaiting(customer)) {
      customer.leaveAge += deltaSeconds;
      return;
    }
    if (isTutorialRunning(state) || state.phase === 'finishing') return;
    customer.patience = Math.max(0, customer.patience - deltaSeconds);
    if (customer.patience === 0) walkOut(state, customer);
  });
  state.customers = state.customers.filter(
    (customer) =>
      isWaiting(customer) || customer.leaveAge < TIMING.leaveSeconds,
  );

  if (state.phase === 'finishing') return;
  let arrivals = 1;
  if (state.options.isAd) {
    const queueSize = state.servedCount === state.goal - 1 ? 2 : 1;
    arrivals = queueSize - state.customers.filter(isWaiting).length;
    if (arrivals <= 0 || state.timeLeft === 0) return;
  }
  state.arrivalCooldown -= deltaSeconds;
  const mayArrive = !isTutorialRunning(state) || state.customersArrived === 0;
  if (!mayArrive || state.arrivalCooldown > 0) return;
  for (let i = 0; i < arrivals; i += 1) spawnCustomer(state);
};

const finish = (state: GameState) => {
  state.phase = 'finishing';
  state.phaseTime = 0;
};

const stepPlaying = (state: GameState, deltaSeconds: number) => {
  state.idleTime += deltaSeconds;
  state.sinceLastServed += deltaSeconds;
  if (!isTutorialRunning(state)) {
    state.timeLeft = Math.max(0, state.timeLeft - deltaSeconds);
  }
  stepCustomers(state, deltaSeconds);
  stepStations(state, deltaSeconds);

  const isOutOfTime =
    state.timeLeft === 0 && (state.options.isAd || !hasPendingCoins(state));
  if (isGoalReached(state) || isOutOfTime) finish(state);
};

const stepFinishing = (state: GameState, deltaSeconds: number) => {
  if (state.options.isAd) {
    state.sinceLastServed += deltaSeconds;
    stepCustomers(state, deltaSeconds);
  }
  if (state.phaseTime < TIMING.finishSeconds) return;
  state.phase = isGoalReached(state) ? 'won' : 'lost';
  state.cues.push(state.phase === 'won' ? 'win' : 'lose');
  state.phaseTime = 0;
};

const PHASE_STEPS: Partial<
  Record<Phase, (state: GameState, deltaSeconds: number) => void>
> = {
  playing: stepPlaying,
  finishing: stepFinishing,
};

export const stepGame = (state: GameState, deltaSeconds: number) => {
  state.clock += deltaSeconds;
  state.phaseTime += deltaSeconds;
  PHASE_STEPS[state.phase]?.(state, deltaSeconds);
  stepEffects(state, deltaSeconds);
};

/** Every input of the round is a tap: on a plate (serve / throw away) or an appliance (cook). */
export const handlePointer = (state: GameState, event: GamePointerEvent) => {
  if (state.phase !== 'playing' || event.phase !== 'down') return;
  state.idleTime = 0;
  const point = { x: event.x, y: event.y };
  const slot = slotAt(point, state.stations.length);
  // An empty pan sits on its appliance: a tap there that serves nothing falls through to cooking.
  if (slot && tapSlot(state, slot.station, slot.slot)) {
    if (state.options.isAd && isGoalReached(state)) finish(state);
    return;
  }
  const station = applianceAt(point, state.stations.length);
  if (station !== null) tapStation(state, station);
};
