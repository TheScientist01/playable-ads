import { clamp01 } from '../../../../runtime/easing';

import { isFurniture, type PieceId } from '../catalog';
import { REMOVE_ZONE_TOP, TIMING } from '../config';
import { cardAt, piecesOfTab } from '../layout';
import { drawOrder, pieceSize, standingSpot } from '../room';
import { COLORS } from './theme';

import type { Hint } from '../tutorial';
import type { GameState } from '../types';

export type PieceImages = Partial<Record<PieceId, HTMLImageElement>>;

const SQUASH = 0.16;
const DRAG_LIFT = 1.08;
const FRIEND_SWAY_SPEED = 2;
const FRIEND_SWAY = 0.03;
const CHEER_HOP = 26;
const CHEER_SPEED = 9;
const HALF = 2;

const drawShadow = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
) => {
  context.beginPath();
  context.ellipse(x, y, width * 0.42, width * 0.09, 0, 0, Math.PI * 2);
  context.fillStyle = COLORS.shadow;
  context.fill();
};

/** A piece with its feet at (x, y): a squash-and-stretch bounce right after it lands. */
const drawPiece = (
  context: CanvasRenderingContext2D,
  image: HTMLImageElement | undefined,
  piece: PieceId,
  x: number,
  y: number,
  options: { dropAge: number; lift: number; tilt: number },
) => {
  if (!image) return;
  const { width, height } = pieceSize(piece);
  const progress = clamp01(options.dropAge / TIMING.dropSeconds);
  const wobble =
    progress < 1
      ? Math.sin(progress * Math.PI * 3) * (1 - progress) * SQUASH
      : 0;
  context.save();
  context.translate(x, y);
  context.rotate(options.tilt);
  context.scale((1 + wobble) * options.lift, (1 - wobble) * options.lift);
  context.drawImage(image, -width / HALF, -height, width, height);
  context.restore();
};

/** The invitation shows a finished example without populating the player's inventory. */
export const drawRoomPreview = (
  context: CanvasRenderingContext2D,
  images: PieceImages,
  clock: number,
) => {
  const show = (piece: PieceId, x: number, y: number, tilt = 0) => {
    drawShadow(context, x, y, pieceSize(piece).width);
    drawPiece(context, images[piece], piece, x, y, {
      dropAge: TIMING.dropSeconds,
      lift: 1,
      tilt,
    });
  };
  show('windowBamboo', 263, 474);
  show('foxCorner', 125, 526);
  show('readingNook', 407, 536);
  show('bunny', 254, 570, Math.sin(clock * FRIEND_SWAY_SPEED) * FRIEND_SWAY);
};

export const drawPlacementGuide = (
  context: CanvasRenderingContext2D,
  state: GameState,
  images: PieceImages,
  hint: Hint | null,
) => {
  const pieces = piecesOfTab(state.tab);
  const index =
    hint?.gesture === 'drag' ? cardAt(hint.from, pieces.length) : null;
  const piece =
    state.drag?.piece ?? (index === null ? undefined : pieces[index]);
  const point = state.drag ?? (hint?.gesture === 'drag' ? hint.to : null);
  if (!piece || !point || point.y >= REMOVE_ZONE_TOP) return;
  const spot = standingSpot(piece, point.x, point.y);
  const { width } = pieceSize(piece);
  const pulse = Math.sin(state.clock * 5);
  context.save();
  context.beginPath();
  context.ellipse(
    spot.x,
    spot.y,
    width * 0.48,
    16 + pulse * 3,
    0,
    0,
    Math.PI * 2,
  );
  context.fillStyle = COLORS.tabActive;
  context.globalAlpha = 0.55;
  context.fill();
  context.globalAlpha = 1;
  context.setLineDash([10, 6]);
  context.lineDashOffset = -state.clock * 22;
  context.strokeStyle = COLORS.white;
  context.lineWidth = 4;
  context.stroke();
  context.globalAlpha = 0.32 + pulse * 0.1;
  drawPiece(context, images[piece], piece, spot.x, spot.y, {
    dropAge: TIMING.dropSeconds,
    lift: 1,
    tilt: 0,
  });
  context.restore();
};

export const drawPlacedPieces = (
  context: CanvasRenderingContext2D,
  state: GameState,
  images: PieceImages,
) => {
  const isCheering =
    !state.options.isAd &&
    (state.phase === 'finishing' || state.phase === 'done');
  drawOrder(state).forEach((placed) => {
    if (state.drag?.placedId === placed.id) return;
    const { width } = pieceSize(placed.piece);
    drawShadow(context, placed.x, placed.y, width);
    const isFriend = !isFurniture(placed.piece);
    const hop =
      isFriend && isCheering
        ? Math.abs(Math.sin(state.clock * CHEER_SPEED + placed.id)) * CHEER_HOP
        : 0;
    drawPiece(
      context,
      images[placed.piece],
      placed.piece,
      placed.x,
      placed.y - hop,
      {
        dropAge: placed.dropAge,
        lift: 1,
        tilt: isFriend
          ? Math.sin(state.clock * FRIEND_SWAY_SPEED + placed.id) * FRIEND_SWAY
          : 0,
      },
    );
  });
};

/** The piece under the finger: lifted, with a shadow where it would land (red over the panel). */
export const drawDraggedPiece = (
  context: CanvasRenderingContext2D,
  state: GameState,
  images: PieceImages,
) => {
  const drag = state.drag;
  if (!drag) return;
  const { width, height } = pieceSize(drag.piece);
  const isRemoving = drag.y >= REMOVE_ZONE_TOP;
  if (!isRemoving) {
    const spot = standingSpot(drag.piece, drag.x, drag.y);
    drawShadow(context, spot.x, spot.y, width);
  }
  context.globalAlpha = isRemoving ? 0.55 : 1;
  drawPiece(
    context,
    images[drag.piece],
    drag.piece,
    drag.x,
    drag.y + height / HALF,
    {
      dropAge: TIMING.dropSeconds,
      lift: DRAG_LIFT,
      tilt: Math.sin(state.clock * 6) * 0.03,
    },
  );
  context.globalAlpha = 1;
};
