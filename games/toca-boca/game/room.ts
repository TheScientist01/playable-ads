import { spawnBurst } from '../../../runtime/effects';

import { isFurniture, type PieceId, PIECE_HEIGHT } from './catalog';
import { GOAL, ROOM } from './config';

import type { GameState, PlacedPiece } from './types';

/** Width ÷ height of each piece's art (measured on the cut-outs), for hit boxes and clamping. */
export const PIECE_ASPECT: Record<PieceId, number> = {
  foxCorner: 0.97,
  readingNook: 1.04,
  chillCorner: 1.04,
  gamerCorner: 0.96,
  creatorCorner: 0.99,
  winterCorner: 0.94,
  windowBamboo: 0.89,
  spray: 1,
  bunny: 0.52,
};

const DROP_SPARK = '#ffffff';
const CONFETTI = [
  '#ff6b8b',
  '#ffd23f',
  '#3ed6d0',
  '#7b6bff',
  '#6bdc5f',
] as const;
const HALF = 2;

export const pieceSize = (piece: PieceId) => {
  const height = PIECE_HEIGHT[piece];
  return { width: height * PIECE_ASPECT[piece], height };
};

export const isPlaced = (state: GameState, piece: PieceId) =>
  state.placed.some((placed) => placed.piece === piece);

export const furnitureCount = (state: GameState) =>
  state.placed.filter((placed) => isFurniture(placed.piece)).length;

export const isCozy = (state: GameState) => furnitureCount(state) >= GOAL.sets;

export const canFinish = (state: GameState) =>
  state.phase === 'playing' && state.placed.length >= GOAL.minToFinish;

/** Pieces sorted back to front: the lower a piece's feet, the nearer it stands. */
export const drawOrder = (state: GameState) =>
  [...state.placed].sort((first, second) => first.y - second.y);

/** The front-most placed piece under a point. */
export const placedAt = (state: GameState, x: number, y: number) =>
  drawOrder(state)
    .reverse()
    .find((placed) => {
      const { width, height } = pieceSize(placed.piece);
      return (
        Math.abs(x - placed.x) <= width / HALF &&
        y <= placed.y &&
        y >= placed.y - height
      );
    }) ?? null;

/** Where a piece dropped with its centre at (x, y) ends up standing. */
export const standingSpot = (piece: PieceId, x: number, y: number) => {
  const { width, height } = pieceSize(piece);
  return {
    x: Math.min(
      ROOM.right - width / HALF,
      Math.max(ROOM.left + width / HALF, x),
    ),
    y: Math.min(ROOM.standMax, Math.max(ROOM.standMin, y + height / HALF)),
  };
};

const celebrate = (state: GameState) => {
  state.cozyAge = 0;
  state.cues.push('sparkle');
  CONFETTI.forEach((color, index) =>
    spawnBurst(state, state.random, 120 + index * 75, 200, color, {
      count: 10,
      speed: 260,
      size: 6,
      lifetime: 1.2,
      hasGravity: true,
    }),
  );
};

const afterChange = (state: GameState) => {
  if (isCozy(state) && !Number.isFinite(state.cozyAge)) celebrate(state);
};

export const placePiece = (
  state: GameState,
  piece: PieceId,
  x: number,
  y: number,
) => {
  if (isPlaced(state, piece)) return null;
  const spot = standingSpot(piece, x, y);
  state.nextId += 1;
  const placed: PlacedPiece = { id: state.nextId, piece, ...spot, dropAge: 0 };
  state.placed.push(placed);
  state.cues.push('pop');
  state.hasPlacedOnce = true;
  spawnBurst(state, state.random, spot.x, spot.y - 10, DROP_SPARK, {
    count: 12,
    speed: 160,
    size: 5,
    lifetime: 0.45,
  });
  afterChange(state);
  return placed;
};

export const movePiece = (
  state: GameState,
  placedId: number,
  x: number,
  y: number,
) => {
  const placed = state.placed.find((candidate) => candidate.id === placedId);
  if (!placed) return;
  Object.assign(placed, standingSpot(placed.piece, x, y), { dropAge: 0 });
};

export const removePiece = (
  state: GameState,
  placedId: number,
  x: number,
  y: number,
) => {
  state.placed = state.placed.filter((placed) => placed.id !== placedId);
  state.poofs.push({ x, y, age: 0 });
  state.cues.push('whoosh');
};
