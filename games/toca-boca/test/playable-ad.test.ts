import { expect, it } from 'vitest';

import { HUD, TIMING } from '../game/config';
import { cardCenter, tabCenter } from '../game/layout';
import { revealFrame } from '../game/reveal';
import { handlePointer, startRound, stepGame } from '../game/session';
import { createGame } from '../game/setup';
import { currentHint } from '../game/tutorial';

import type { Point } from '../../../runtime/types';

const round = () => {
  const state = createGame({ isAd: true, seed: 81, wallpaper: 'sky' });
  startRound(state);
  return state;
};

it('waits for the check, then locks the rearranged room throughout the reveal', () => {
  const state = round();
  const tap = (point: Point) =>
    handlePointer(state, { phase: 'down', ...point });
  const drag = (from: Point, to: Point) => {
    tap(from);
    handlePointer(state, { phase: 'move', ...to });
    handlePointer(state, { phase: 'up', ...to });
  };
  expect(currentHint(state)?.kind).toBe('drag');
  drag(cardCenter(0), { x: 150, y: 400 });
  tap(HUD.done);
  expect(state.phase).toBe('playing');
  drag(cardCenter(1), { x: 410, y: 450 });
  drag({ x: 150, y: 400 }, { x: 205, y: 440 });
  tap(tabCenter('paint'));
  tap(cardCenter(1));
  stepGame(state, 90);
  expect(state.phase).toBe('playing');
  expect(currentHint(state)?.kind).toBe('done');
  expect(state.wallpaper).toBe('mint');
  expect(state.placed[0]?.x).toBe(205);
  const layout = state.placed.map(({ piece, x, y }) => ({ piece, x, y }));
  tap(HUD.done);
  expect(state.phase).toBe('finishing');
  expect(revealFrame(state)).toEqual({ panelExit: 0, sweep: 0 });
  tap(cardCenter(0));
  drag({ x: 205, y: 440 }, cardCenter(0));
  stepGame(state, 0.6);
  expect(revealFrame(state)).toEqual({ panelExit: 1, sweep: 0 });
  stepGame(state, 0.8);
  expect(revealFrame(state)?.sweep).toBeGreaterThan(0);
  expect(revealFrame(state)?.sweep).toBeLessThan(1);
  stepGame(state, TIMING.finishSeconds - 1.4);
  expect(state.phase).toBe('finishing');
  stepGame(state, 1);
  expect(state.phase).toBe('done');
  expect(revealFrame(state)).toEqual({ panelExit: 1, sweep: 1 });
  expect(state.wallpaper).toBe('mint');
  expect(state.placed.map(({ piece, x, y }) => ({ piece, x, y }))).toEqual(
    layout,
  );
  expect(round()).toMatchObject({
    placed: [],
    wallpaper: 'sky',
    phase: 'playing',
  });
});
