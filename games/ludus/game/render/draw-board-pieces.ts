import {
  drawOutlinedText,
  roundRectPath,
} from '../../../../runtime/canvas-text';

import { BOARD } from '../config';
import {
  cellAt,
  cellCenter,
  isSameCell,
  neighbourCells,
  playerCells,
  tileOrigin,
} from '../layout';
import { canMerge, findMergePair, isCellFree, unitAt } from '../prep';
import { COLORS, FONT_FAMILY, OUTLINE } from './theme';

import type { GameState, Rock } from '../types';

const ROCK_SHAKE_PX = 5;
const ROCK_SHAKE_SPEED = 55;
const BADGE_RADIUS = 14;
const BADGE_TEXT = 17;
const TILE_RADIUS = 9;

const drawGem = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) => {
  context.beginPath();
  context.moveTo(x, y - size);
  context.lineTo(x + size * 0.6, y);
  context.lineTo(x, y + size * 0.55);
  context.lineTo(x - size * 0.6, y);
  context.closePath();
  context.fillStyle = COLORS.rockGem;
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = COLORS.rockEdge;
  context.stroke();
  context.fillStyle = COLORS.rockGemLight;
  context.fillRect(x - size * 0.15, y - size * 0.6, size * 0.2, size * 0.35);
};

const drawRock = (
  context: CanvasRenderingContext2D,
  rock: Rock,
  clock: number,
  crystal: HTMLImageElement | undefined,
) => {
  if (rock.isBroken) return;
  const center = cellCenter(rock.cell);
  const shake = Math.sin(clock * ROCK_SHAKE_SPEED) * rock.shake * ROCK_SHAKE_PX;

  context.save();
  context.translate(center.x + shake, center.y);

  const scale = rock.counter === 1 ? 0.65 : rock.counter < 5 ? 0.87 : 1;
  context.save();
  context.scale(scale, scale);
  context.fillStyle = COLORS.shadow;
  context.beginPath();
  context.ellipse(9, 15, 34, 15, -0.18, 0, Math.PI * 2);
  context.fill();

  if (crystal) {
    context.drawImage(crystal, -30, -35, 60, 63);
  } else {
    const body = context.createLinearGradient(0, -14, 0, 28);
    body.addColorStop(0, COLORS.rockBodyLight);
    body.addColorStop(1, COLORS.rockBodyDark);
    context.beginPath();
    context.moveTo(-18, -10);
    context.bezierCurveTo(-34, 2, -26, 26, 0, 27);
    context.bezierCurveTo(26, 26, 34, 2, 18, -10);
    context.closePath();
    context.fillStyle = body;
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = COLORS.rockEdge;
    context.stroke();

    context.beginPath();
    context.ellipse(0, -10, 20, 7, 0, 0, Math.PI * 2);
    context.fillStyle = COLORS.rockBodyDark;
    context.fill();
    context.stroke();

    drawGem(context, -9, -14, 9);
    drawGem(context, 9, -14, 9);
    drawGem(context, 0, -20, 12);
  }

  context.restore();
  context.beginPath();
  context.arc(30, 22, BADGE_RADIUS, 0, Math.PI * 2);
  context.fillStyle = 'rgba(39, 24, 12, 0.7)';
  context.fill();
  drawOutlinedText(context, `-${rock.counter}`, {
    x: 30,
    y: 23,
    size: BADGE_TEXT,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.thin,
  });
  context.restore();
};

export const drawRocks = (
  context: CanvasRenderingContext2D,
  state: GameState,
  crystal: HTMLImageElement | undefined,
) => {
  state.rocks.forEach((rock) => drawRock(context, rock, state.clock, crystal));
};

const fillTile = (
  context: CanvasRenderingContext2D,
  color: string,
  column: number,
  row: number,
) => {
  const origin = tileOrigin({ column, row });
  roundRectPath(
    context,
    origin.x,
    origin.y,
    BOARD.tileWidth,
    BOARD.tileHeight,
    TILE_RADIUS,
  );
  context.fillStyle = color;
  context.fill();
};

/**
 * While a hero is dragged: free cells it can move to, and — when it hovers a hero it can merge
 * with — the cells that merge would buff (rocks there crack), as the real game previews them.
 */
export const drawDragHighlights = (
  context: CanvasRenderingContext2D,
  state: GameState,
) => {
  const drag = state.drag;
  if (state.options.isAd && state.phase === 'prep') {
    const source = drag && state.units.find((unit) => unit.id === drag.unitId);
    const pair = source
      ? state.units.find((candidate) => canMerge(source, candidate))
      : findMergePair(state)?.[1];
    if (pair) {
      context.save();
      context.globalAlpha = 0.7 + Math.sin(state.clock * 6) * 0.25;
      const area = drag ? neighbourCells(pair.cell) : [];
      for (const cell of [pair.cell, ...area]) {
        const isRock = state.rocks.some(
          (rock) => !rock.isBroken && isSameCell(rock.cell, cell),
        );
        const isTarget = cell === pair.cell;
        const { x, y } = tileOrigin(cell);
        roundRectPath(
          context,
          x,
          y,
          BOARD.tileWidth,
          BOARD.tileHeight,
          TILE_RADIUS,
        );
        if (drag && (isRock || isTarget)) {
          context.fillStyle = 'rgba(255,207,39,0.63)';
          context.fill();
        }
        if (!isTarget) continue;
        context.strokeStyle = COLORS.mergeGlow;
        context.lineWidth = 4;
        context.stroke();
      }
      context.restore();
    }
  }
  if (!drag) return;
  const dragged = state.units.find((unit) => unit.id === drag.unitId);
  if (!dragged) return;

  playerCells()
    .filter((cell) => isCellFree(state, cell))
    .forEach((cell) =>
      fillTile(context, COLORS.dropCell, cell.column, cell.row),
    );

  const hovered = cellAt(drag.x, drag.y);
  const target = hovered && unitAt(state, hovered);
  if (!target || !canMerge(dragged, target)) return;
  neighbourCells(target.cell).forEach((cell) =>
    fillTile(context, COLORS.buffCell, cell.column, cell.row),
  );
};
