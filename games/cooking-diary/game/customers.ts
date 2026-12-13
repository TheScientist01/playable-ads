import { AD, CUSTOMERS, DIFFICULTY, PATIENCE, TIMING } from './config';
import { DISH_IDS, DISHES, type DishId, SCRIPTED_ORDERS } from './dishes';

import type { Customer, GameState } from './types';

/** The faces at the counter: real Cooking Diary character art (see `src/assets/customers/`). */
export const CUSTOMER_LOOKS = [
  'lady',
  'man',
  'glam',
  'rabbit',
  'unicorn',
] as const;

export type CustomerLook = (typeof CUSTOMER_LOOKS)[number];

const unlockedDishes = (state: GameState): DishId[] =>
  DISH_IDS.filter(
    (dish) => DISHES[dish].unlockAfterServed <= state.servedCount,
  );

const createOrder = (state: GameState): DishId[] => {
  if (state.options.isAd) {
    // A missed order gets another try at the same step, even during the lesson.
    if (state.servedCount === 0) return ['juice'];
    if (state.servedCount === 1) return ['sandwich', 'donut'];
    return state.customers.some(
      (customer) =>
        customer.leaving === null &&
        customer.items.some((item) => item.dish === 'chicken'),
    )
      ? ['sandwich', 'donut']
      : ['chicken', 'juice'];
  }
  const scripted = SCRIPTED_ORDERS[state.customersArrived];
  if (scripted) return [...scripted];
  const menu = unlockedDishes(state);
  const isDouble =
    state.random.next() <
    DIFFICULTY[state.options.difficulty].doubleOrderChance;
  const first = state.random.pick(menu);
  return isDouble ? [first, state.random.pick(menu)] : [first];
};

const freeSlot = (state: GameState) => {
  if (state.options.isAd && state.customersArrived === 0) return 1;
  for (let slot = 0; slot < CUSTOMERS.slotCount; slot += 1) {
    if (!state.customers.some((customer) => customer.slot === slot)) {
      return slot;
    }
  }
  return null;
};

export const spawnCustomer = (state: GameState) => {
  const slot = freeSlot(state);
  if (slot === null) return;
  const patience = state.options.isAd
    ? AD.patienceSeconds
    : DIFFICULTY[state.options.difficulty].patienceSeconds;
  state.nextId += 1;
  state.customers.push({
    id: state.nextId,
    slot,
    look:
      CUSTOMER_LOOKS[state.customersArrived % CUSTOMER_LOOKS.length] ?? 'lady',
    items: createOrder(state).map((dish) => ({ dish, isServed: false })),
    patience,
    maxPatience: patience,
    age:
      state.options.isAd && state.customersArrived === 0
        ? TIMING.popSeconds
        : 0,
    leaving: null,
    leaveAge: 0,
  });
  state.customersArrived += 1;
  state.arrivalCooldown = state.options.isAd
    ? AD.arrivalDelay
    : TIMING.arrivalDelaySeconds;
};

/** Hearts still full, 0…5. */
export const heartsLeft = (customer: Customer) =>
  Math.ceil((customer.patience / customer.maxPatience) * PATIENCE.hearts);

export const isWaiting = (customer: Customer) => customer.leaving === null;

export const isGoalReached = (state: GameState) =>
  (state.options.isAd ? state.servedCount : state.coins) >= state.goal;

/**
 * The waiting customer a dish should go to: among those still needing it, the one with the least
 * patience left (the real game sends it to whoever is about to leave).
 */
export const customerNeeding = (state: GameState, dish: DishId) =>
  state.customers
    .filter(
      (customer) =>
        isWaiting(customer) &&
        customer.items.some((item) => item.dish === dish && !item.isServed),
    )
    .sort((first, second) => first.patience - second.patience)[0] ?? null;

/** How many of a dish waiting customers still need. */
export const demandFor = (state: GameState, dish: DishId) =>
  state.customers
    .filter(isWaiting)
    .flatMap((customer) => customer.items)
    .filter((item) => item.dish === dish && !item.isServed).length;
