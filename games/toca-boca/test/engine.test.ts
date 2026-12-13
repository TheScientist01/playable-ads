import { describe, expect, it } from 'vitest';

import { GOAL, REMOVE_ZONE_TOP, ROOM, TIMING } from '../game/config';
import { cardCenter, tabCenter } from '../game/layout';
import { isCozy } from '../game/room';
import { handlePointer, startRound, stepGame } from '../game/session';
import { createGame } from '../game/setup';
import { currentHint } from '../game/tutorial';

import type { GameState } from '../game/types';
import type { Point } from '../../../runtime/types';

const ROOM_POINT: Point = { x: 270, y: 400 };
const DONE_POINT: Point = { x: 52, y: 50 };

const newRound = () => {
  const state = createGame({ seed: 1, wallpaper: 'candy' });
  startRound(state);
  return state;
};

const drag = (state: GameState, from: Point, to: Point) => {
  handlePointer(state, { phase: 'down', ...from });
  handlePointer(state, { phase: 'move', ...to });
  handlePointer(state, { phase: 'up', ...to });
};

const tap = (state: GameState, at: Point) => {
  handlePointer(state, { phase: 'down', ...at });
  handlePointer(state, { phase: 'up', ...at });
};

describe('home designer', () => {
  it('drags a set from the panel into the room, standing on the floor', () => {
    const state = newRound();
    drag(state, cardCenter(0), ROOM_POINT);
    expect(state.placed).toHaveLength(1);
    const [placed] = state.placed;
    expect(placed?.piece).toBe('foxCorner');
    expect(placed?.y).toBeGreaterThanOrEqual(ROOM.standMin);
    expect(placed?.y).toBeLessThanOrEqual(ROOM.standMax);
  });

  it('places each piece once, and a drop on the panel takes it back out', () => {
    const state = newRound();
    drag(state, cardCenter(0), ROOM_POINT);
    drag(state, cardCenter(0), ROOM_POINT);
    expect(state.placed).toHaveLength(1);
    const placed = state.placed[0];
    if (!placed) throw new Error('nothing placed');
    drag(
      state,
      { x: placed.x, y: placed.y - 40 },
      { x: 270, y: REMOVE_ZONE_TOP + 60 },
    );
    expect(state.placed).toHaveLength(0);
  });

  it('friends come from their tab, wallpapers from the paint tab', () => {
    const state = newRound();
    tap(state, tabCenter('friends'));
    drag(state, cardCenter(1), ROOM_POINT);
    expect(state.placed.map((placed) => placed.piece)).toEqual(['bunny']);
    tap(state, tabCenter('paint'));
    tap(state, cardCenter(2));
    expect(state.wallpaper).toBe('sky');
    expect(state.repaints).toBe(1);
  });

  it('the room turns cozy at the goal and the check finishes the round as done', () => {
    const state = newRound();
    tap(state, DONE_POINT);
    expect(state.phase).toBe('playing');
    for (let index = 0; index < GOAL.sets; index += 1) {
      drag(state, cardCenter(index), { x: 120 + index * 90, y: 400 });
    }
    expect(isCozy(state)).toBe(true);
    expect(Number.isFinite(state.cozyAge)).toBe(true);
    tap(state, DONE_POINT);
    expect(state.phase).toBe('finishing');
    stepGame(state, TIMING.finishSeconds + 0.1);
    expect(state.phase).toBe('done');
  });

  it('the tutorial hand drags the first set until something is placed, then points at the check', () => {
    const state = newRound();
    expect(currentHint(state)?.kind).toBe('drag');
    for (let index = 0; index < GOAL.sets; index += 1) {
      drag(state, cardCenter(index), { x: 120 + index * 90, y: 400 });
    }
    stepGame(state, TIMING.bannerSeconds + 0.1);
    expect(currentHint(state)?.kind).toBe('done');
  });
});
