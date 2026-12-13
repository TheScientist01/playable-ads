import {
  spawnBurst,
  stepEffectsLayer,
} from '../../../runtime/effects';

import { REMOVE_ZONE_TOP, ROOM, TIMING } from './config';
import {
  cardAt,
  isOnDoneButton,
  piecesOfTab,
  tabAt,
  wallpaperAt,
} from './layout';
import { revealFrame } from './reveal';
import {
  canFinish,
  isPlaced,
  movePiece,
  placedAt,
  placePiece,
  removePiece,
} from './room';

import type { Drag, GameState, Phase } from './types';
import type {
  GamePointerEvent,
  Point,
} from '../../../runtime/types';

const CONFETTI = [
  '#ff6b8b',
  '#ffd23f',
  '#3ed6d0',
  '#7b6bff',
  '#6bdc5f',
] as const;
const CONFETTI_EVERY = 0.12;
const PAINT_SPARK = '#ffffff';

export const startRound = (state: GameState) => {
  if (state.phase !== 'ready') return;
  state.phase = 'playing';
  state.phaseTime = 0;
};

const finish = (state: GameState) => {
  state.phase = 'finishing';
  state.phaseTime = 0;
  state.drag = null;
};

const stepFinishing = (state: GameState, deltaSeconds: number) => {
  const before = Math.floor((state.phaseTime - deltaSeconds) / CONFETTI_EVERY);
  const reveal = revealFrame(state);
  const isSweeping = !reveal || (reveal.sweep > 0 && reveal.sweep < 1);
  if (isSweeping && Math.floor(state.phaseTime / CONFETTI_EVERY) > before) {
    spawnBurst(
      state,
      state.random,
      reveal
        ? ROOM.left + (ROOM.right - ROOM.left) * reveal.sweep
        : state.random.between(40, 500),
      reveal
        ? state.random.between(ROOM.top + 40, ROOM.wallBottom)
        : ROOM.top + 10,
      state.random.pick(CONFETTI),
      {
        count: 6,
        speed: 200,
        size: 6,
        lifetime: reveal ? 0.75 : 1.4,
        hasGravity: true,
      },
    );
  }
  if (state.phaseTime >= state.finishSeconds) {
    state.phase = 'done';
    state.cues.push('win');
    state.phaseTime = 0;
  }
};

const PHASE_STEPS: Partial<
  Record<Phase, (state: GameState, deltaSeconds: number) => void>
> = {
  playing: (state, deltaSeconds) => {
    state.idleTime += deltaSeconds;
  },
  finishing: stepFinishing,
};

export const stepGame = (state: GameState, deltaSeconds: number) => {
  state.clock += deltaSeconds;
  state.phaseTime += deltaSeconds;
  state.cozyAge += deltaSeconds;
  state.placed.forEach((placed) => {
    placed.dropAge += deltaSeconds;
  });
  state.poofs.forEach((poof) => {
    poof.age += deltaSeconds;
  });
  state.poofs = state.poofs.filter((poof) => poof.age < TIMING.poofSeconds);
  PHASE_STEPS[state.phase]?.(state, deltaSeconds);
  stepEffectsLayer(state, deltaSeconds);
};

const repaint = (state: GameState, point: Point) => {
  const wallpaper = wallpaperAt(point);
  if (!wallpaper || wallpaper === state.wallpaper) return;
  state.wallpaper = wallpaper;
  state.repaints += 1;
  state.cues.push('tap');
  spawnBurst(state, state.random, point.x, point.y, PAINT_SPARK, {
    count: 10,
    speed: 120,
    size: 4,
    lifetime: 0.4,
  });
};

/** A tap on the panel: a tab, a wallpaper swatch, or a card to drag a piece out of. */
const pressPanel = (state: GameState, point: Point): Drag | null => {
  const tab = tabAt(point);
  if (tab) {
    state.tab = tab;
    return null;
  }
  if (state.tab === 'paint') {
    repaint(state, point);
    return null;
  }
  const pieces = piecesOfTab(state.tab);
  const index = cardAt(point, pieces.length);
  const piece = index === null ? undefined : pieces[index];
  if (!piece || isPlaced(state, piece)) return null;
  return { piece, placedId: null, ...point };
};

const press = (state: GameState, point: Point) => {
  if (isOnDoneButton(point)) {
    if (canFinish(state)) finish(state);
    return;
  }
  const placed = placedAt(state, point.x, point.y);
  if (placed && point.y < REMOVE_ZONE_TOP) {
    state.drag = { piece: placed.piece, placedId: placed.id, ...point };
    return;
  }
  state.drag = pressPanel(state, point);
};

const release = (state: GameState, drag: Drag) => {
  state.drag = null;
  const isOverPanel = drag.y >= REMOVE_ZONE_TOP;
  if (drag.placedId === null) {
    if (!isOverPanel) placePiece(state, drag.piece, drag.x, drag.y);
    return;
  }
  if (isOverPanel) {
    removePiece(state, drag.placedId, drag.x, drag.y);
    return;
  }
  movePiece(state, drag.placedId, drag.x, drag.y);
};

/** Every input of the round: tabs, swatches, dragging pieces in, around and back out, the check. */
export const handlePointer = (state: GameState, event: GamePointerEvent) => {
  if (state.phase !== 'playing') return;
  state.idleTime = 0;
  const point = { x: event.x, y: event.y };
  if (event.phase === 'down') {
    press(state, point);
    return;
  }
  if (!state.drag) return;
  if (event.phase === 'move') {
    state.drag.x = point.x;
    state.drag.y = point.y;
    return;
  }
  if (event.phase === 'cancel') {
    state.drag = null;
    return;
  }
  release(state, state.options.isAd ? { ...state.drag, ...point } : state.drag);
};
