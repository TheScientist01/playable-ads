import { ECONOMY, TIMING } from './config';
import { customerNeeding, heartsLeft } from './customers';
import { DISHES } from './dishes';
import { spawnBurst, spawnFloater } from './effects';
import {
  applianceCenter,
  customerCenter,
  orderDishCenter,
  slotCenter,
} from './layout';

import type { Customer, GameState, SlotState, Station } from './types';

const SPARK_COLOR = '#fff3b0';
const SMOKE_COLOR = '#6b6b6b';
const HAPPY_COLOR = '#ffd84a';
const COMBO_MIN = 2;

const firstEmptySlot = (station: Station) =>
  station.slots.findIndex((slot) => slot.status === 'empty');

export const hasFreeSlot = (station: Station) => firstEmptySlot(station) >= 0;

/** Tap on an appliance: start a dish in its first empty slot (instant dishes are ready at once). */
export const tapStation = (state: GameState, stationIndex: number) => {
  const station = state.stations[stationIndex];
  if (!station) return false;
  const slotIndex = firstEmptySlot(station);
  if (slotIndex < 0) return false;
  state.cues.push('tap');
  const spec = DISHES[station.dish];
  station.slots[slotIndex] =
    spec.cookSeconds === 0
      ? { status: 'ready', age: 0 }
      : { status: 'cooking', progress: 0 };
  station.tapAge = 0;
  const center = applianceCenter(stationIndex);
  spawnBurst(state, center.x, center.y, SPARK_COLOR, {
    count: 8,
    speed: 120,
    size: 4,
    lifetime: 0.35,
  });
  if (state.tutorial === 'cook' && station.dish === 'juice') {
    state.tutorial = 'wait';
  }
  return true;
};

const pay = (state: GameState, customer: Customer) => {
  const isCombo = state.sinceLastServed <= TIMING.comboWindowSeconds;
  state.combo = isCombo ? state.combo + 1 : 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  state.sinceLastServed = 0;
  state.cues.push(state.combo >= COMBO_MIN ? 'sparkle' : 'coin');
  if (state.combo >= COMBO_MIN) state.comboBurstAge = 0;

  const dishes = customer.items.reduce(
    (total, item) => total + DISHES[item.dish].price,
    0,
  );
  const tip = heartsLeft(customer) * ECONOMY.tipPerHeart;
  const comboSteps = Math.min(state.combo - 1, ECONOMY.maxComboBonusSteps);
  const comboBonus =
    state.combo >= COMBO_MIN ? comboSteps * ECONOMY.comboBonusPerStep : 0;
  const center = customerCenter(customer.slot);
  if (state.options.isAd && tip > 0) {
    spawnFloater(state, center.x, center.y - 55, `+${tip}`, HAPPY_COLOR, 28);
  }
  state.coinFlights.push({
    fromX: center.x,
    fromY: center.y,
    amount: dishes + tip + comboBonus,
    age: 0,
    isCredited: false,
  });
  spawnBurst(state, center.x, center.y, HAPPY_COLOR, {
    count: 18,
    speed: 200,
    size: 6,
    lifetime: 0.6,
  });
  customer.leaving = 'happy';
  customer.leaveAge = 0;
  state.servedCount += 1;
};

const serve = (
  state: GameState,
  station: Station,
  stationIndex: number,
  slotIndex: number,
) => {
  const customer = customerNeeding(state, station.dish);
  if (!customer) return false;
  state.cues.push('pop');
  const itemIndex = customer.items.findIndex(
    (item) => item.dish === station.dish && !item.isServed,
  );
  const item = customer.items[itemIndex];
  if (!item) return false;
  item.isServed = true;
  station.slots[slotIndex] = { status: 'empty' };

  const from = slotCenter(stationIndex, slotIndex);
  const to = orderDishCenter(customer.slot, itemIndex, customer.items.length);
  state.dishFlights.push({
    dish: station.dish,
    fromX: from.x,
    fromY: from.y,
    toX: to.x,
    toY: to.y,
    age: 0,
  });
  if (state.tutorial === 'serve') state.tutorial = 'free';
  if (customer.items.every((orderItem) => orderItem.isServed))
    pay(state, customer);
  return true;
};

/** Tap on a plate: serve a ready dish to whoever needs it, or throw a burnt one away. */
export const tapSlot = (
  state: GameState,
  stationIndex: number,
  slotIndex: number,
) => {
  const station = state.stations[stationIndex];
  const slot = station?.slots[slotIndex];
  if (!station || !slot) return false;
  if (slot.status === 'burnt') {
    station.slots[slotIndex] = { status: 'empty' };
    const center = slotCenter(stationIndex, slotIndex);
    spawnBurst(state, center.x, center.y, SMOKE_COLOR, {
      count: 10,
      speed: 90,
      size: 7,
      lifetime: 0.5,
    });
    return true;
  }
  if (slot.status !== 'ready') return false;
  return serve(state, station, stationIndex, slotIndex);
};

const stepSlot = (
  state: GameState,
  station: Station,
  stationIndex: number,
  slotIndex: number,
  deltaSeconds: number,
): SlotState => {
  const slot = station.slots[slotIndex] ?? { status: 'empty' };
  const spec = DISHES[station.dish];
  if (slot.status === 'cooking') {
    const progress = slot.progress + deltaSeconds;
    if (progress < spec.cookSeconds) return { status: 'cooking', progress };
    const center = slotCenter(stationIndex, slotIndex);
    spawnBurst(state, center.x, center.y, SPARK_COLOR, {
      count: 10,
      speed: 110,
      size: 4,
      lifetime: 0.4,
    });
    if (state.tutorial === 'wait' && station.dish === 'juice')
      state.tutorial = 'serve';
    return { status: 'ready', age: 0 };
  }
  if (slot.status === 'ready') {
    const age = slot.age + deltaSeconds;
    if (spec.burnSeconds !== null && age >= spec.burnSeconds) {
      const center = slotCenter(stationIndex, slotIndex);
      spawnFloater(state, center.x, center.y - 30, '!', SMOKE_COLOR, 30);
      return { status: 'burnt', age: 0 };
    }
    return { status: 'ready', age };
  }
  if (slot.status === 'burnt')
    return { status: 'burnt', age: slot.age + deltaSeconds };
  return slot;
};

export const stepStations = (state: GameState, deltaSeconds: number) => {
  state.stations.forEach((station, stationIndex) => {
    station.tapAge += deltaSeconds;
    station.slots = station.slots.map((_, slotIndex) =>
      stepSlot(state, station, stationIndex, slotIndex, deltaSeconds),
    );
  });
};
