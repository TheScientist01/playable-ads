import { BOARD, CONTROLS, HUD, STAGE } from './config';

import type { Cell, Side } from './types';
import type { Point } from '../../../runtime/types';

const HALF = 2;

export const isPlayerRow = (row: number) => row >= BOARD.rowsPerSide;

export const isSameCell = (first: Cell, second: Cell) =>
  first.column === second.column && first.row === second.row;

const tileTop = (row: number) =>
  isPlayerRow(row)
    ? BOARD.top +
      BOARD.halfHeight +
      BOARD.middleGap +
      (row - BOARD.rowsPerSide) * BOARD.tileHeight
    : BOARD.top + row * BOARD.tileHeight;

export const tileOrigin = ({ column, row }: Cell): Point => ({
  x: BOARD.left + column * BOARD.tileWidth,
  y: tileTop(row),
});

export const cellCenter = (cell: Cell): Point => {
  const origin = tileOrigin(cell);
  return {
    x: origin.x + BOARD.tileWidth / HALF,
    y: origin.y + BOARD.tileHeight / HALF,
  };
};

/** The cell under a point; `null` off the board or on the neutral row. */
export const cellAt = (x: number, y: number): Cell | null => {
  const column = Math.floor((x - BOARD.left) / BOARD.tileWidth);
  if (column < 0 || column >= BOARD.columns) return null;
  const playerTop = BOARD.top + BOARD.halfHeight + BOARD.middleGap;
  const isPlayerHalf = y >= playerTop - BOARD.middleGap / HALF;
  const halfTop = isPlayerHalf ? playerTop : BOARD.top;
  const halfRow = Math.floor((y - halfTop) / BOARD.tileHeight);
  if (halfRow < -1 || halfRow > BOARD.rowsPerSide) return null;
  const clampedRow = Math.min(Math.max(halfRow, 0), BOARD.rowsPerSide - 1);
  return {
    column,
    row: isPlayerHalf ? clampedRow + BOARD.rowsPerSide : clampedRow,
  };
};

/** The up-to-8 cells around a cell, on the same half of the board. */
export const neighbourCells = (cell: Cell): Cell[] => {
  const offsets = [-1, 0, 1];
  return offsets
    .flatMap((rowOffset) =>
      offsets.map((columnOffset) => ({
        column: cell.column + columnOffset,
        row: cell.row + rowOffset,
      })),
    )
    .filter(
      (candidate) =>
        !isSameCell(candidate, cell) &&
        candidate.column >= 0 &&
        candidate.column < BOARD.columns &&
        candidate.row >= 0 &&
        candidate.row < BOARD.rows &&
        isPlayerRow(candidate.row) === isPlayerRow(cell.row),
    );
};

export const playerCells = (): Cell[] =>
  Array.from({ length: BOARD.rowsPerSide * BOARD.columns }, (_, index) => ({
    column: index % BOARD.columns,
    row: BOARD.rowsPerSide + Math.floor(index / BOARD.columns),
  }));

/** The middle of the strip between the two halves: banners and hints are centred here. */
export const boardMiddle: Point = {
  x: STAGE.width / HALF,
  y: BOARD.top + BOARD.halfHeight + BOARD.middleGap / HALF,
};

const heartsGroupWidth =
  HUD.heartCount * HUD.heartSize + (HUD.heartCount - 1) * HUD.heartGap;

/** Hearts: the player's group on the left (empty ones outermost), the rival's on the right. */
export const heartCenter = (side: Side, index: number): Point => {
  const groupLeft =
    side === 'player'
      ? HUD.barInset + HUD.heartGap
      : STAGE.width - HUD.barInset - HUD.heartGap - heartsGroupWidth;
  return {
    x:
      groupLeft + index * (HUD.heartSize + HUD.heartGap) + HUD.heartSize / HALF,
    y: HUD.heartsY,
  };
};

/** Which heart index a side loses when its count drops from `heartsBefore`. */
export const lostHeartIndex = (side: Side, heartsBefore: number) =>
  side === 'player' ? HUD.heartCount - heartsBefore : heartsBefore - 1;

export const coinCounterCenter: Point = {
  x: STAGE.width / HALF,
  y: CONTROLS.coinsY,
};

export const isInSummonButton = (x: number, y: number) => {
  const button = CONTROLS.summon;
  return (
    x >= button.x &&
    x <= button.x + button.width &&
    y >= button.y &&
    y <= button.y + button.height
  );
};

export const isInBattleButton = (x: number, y: number) => {
  const button = CONTROLS.battle;
  return Math.hypot(x - button.x, y - button.y) <= button.radius;
};

export const summonButtonCenter: Point = {
  x: CONTROLS.summon.x + CONTROLS.summon.width / HALF,
  y: CONTROLS.summon.y + CONTROLS.summon.height / HALF,
};
