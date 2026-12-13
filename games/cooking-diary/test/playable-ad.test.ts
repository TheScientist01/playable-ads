import { expect, it } from 'vitest';

import { isWaiting } from '../game/customers';
import { applianceCenter, slotCenter } from '../game/layout';
import { handlePointer, startRound, stepGame } from '../game/session';
import { createGame } from '../game/setup';
import { bestMove, currentHint } from '../game/tutorial';

import type { GameState } from '../game/types';

const round = () => {
  const state = createGame({
    isAd: true,
    seed: 53,
    roundSeconds: 60,
    difficulty: 'normal',
  });
  startRound(state);
  return state;
};

const advance = (state: GameState, seconds: number) => {
  for (let frame = 0; frame < seconds * 60; frame += 1) stepGame(state, 1 / 60);
};

const tapNext = (state: GameState) => {
  const move = bestMove(state);
  if (!move) return;
  const point =
    move.kind === 'cook'
      ? applianceCenter(move.station)
      : slotCenter(move.station, move.slot);
  handlePointer(state, { phase: 'down', ...point });
};

const serveNext = (state: GameState) => {
  const before = state.servedCount;
  for (let tap = 0; tap < 24 && state.servedCount === before; tap += 1) {
    tapNext(state);
    advance(state, 0.25);
  }
  expect(state.servedCount).toBe(before + 1);
};

it('previews the first order without starting the clock or adding a second customer on play', () => {
  const state = createGame({
    isAd: true,
    seed: 53,
    roundSeconds: 60,
    difficulty: 'normal',
  });
  const before = state.timeLeft;
  expect(state.customers).toHaveLength(1);
  advance(state, 30);
  expect(state.timeLeft).toBe(before);
  startRound(state);
  expect(state.customers).toHaveLength(1);
  expect(state.customers[0].patience).toBe(state.customers[0].maxPatience);
});

it('guides the first order, opens a rush after two and waits for the final tip', () => {
  const state = round();
  expect(currentHint(state)?.kind).toBe('cook');
  serveNext(state);
  advance(state, 1);
  expect(state.coins).toBeGreaterThan(state.goal);
  expect(state.phase).toBe('playing');
  expect(state.customers.filter(isWaiting)).toHaveLength(1);
  serveNext(state);
  advance(state, 1.5);
  expect(state.customers.filter(isWaiting)).toHaveLength(2);
  const before = state.coins;
  serveNext(state);
  expect(state.phase).toBe('finishing');
  expect(state.coins).toBe(before);
  advance(state, 2);
  expect(state.coins).toBeGreaterThan(before);
  expect(state.phase).toBe('won');
  expect(round().servedCount).toBe(0);
});

it('replaces a missed first order and permits recovery', () => {
  const state = round();
  advance(state, 10);
  expect(state.angryCount).toBe(1);
  serveNext(state);
  serveNext(state);
  serveNext(state);
  advance(state, 2);
  expect(state.phase).toBe('won');
});

it('times out even with the tutorial untouched', () => {
  const state = round();
  advance(state, 26);
  expect(state.servedCount).toBe(0);
  expect(state.phase).toBe('lost');
});

it('opens both rush orders in one frame even if the first is pre-cooked', () => {
  const state = round();
  serveNext(state);
  handlePointer(state, { phase: 'down', ...applianceCenter(0) });
  handlePointer(state, { phase: 'down', ...applianceCenter(1) });
  advance(state, 3.1);
  serveNext(state);
  for (
    let frame = 0;
    frame < 60 && !state.customers.some(isWaiting);
    frame += 1
  ) {
    stepGame(state, 1 / 60);
  }
  const rush = state.customers.filter(isWaiting);
  expect(rush.map((customer) => customer.age)).toEqual([0, 0]);
  handlePointer(state, { phase: 'down', ...slotCenter(0, 0) });
  handlePointer(state, { phase: 'down', ...slotCenter(1, 0) });
  expect(state.servedCount).toBe(3);
  expect(state.phase).toBe('finishing');
});

it('finishes in 15–25 seconds at one decision every 1.25 seconds', () => {
  const state = round();
  for (let frame = 1; frame <= 25 * 60 && state.phase !== 'won'; frame += 1) {
    stepGame(state, 1 / 60);
    if (frame % 75 === 0) tapNext(state);
  }
  expect(state.phase).toBe('won');
  expect(state.clock).toBeGreaterThanOrEqual(15);
  expect(state.clock).toBeLessThanOrEqual(25);
});
