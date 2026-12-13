import { roundRectPath } from '../../../../runtime/canvas-text';
import { fillViewport, viewportBounds } from '../../../../runtime/stage-fit';

import { ROOM, STAGE } from '../config';
import { COLORS, OUTLINE, type WallpaperStyle } from './theme';

const STRIPE = 26;
const MOTIF_STEP = 52;
const PLANK = 26;
const ROOM_RADIUS = 22;
const RUG_RINGS = 4;
const BACKDROP_DOT_STEP = 46;

export const heartPath = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) => {
  const half = size / 2;
  context.beginPath();
  context.moveTo(x, y + half * 0.85);
  context.bezierCurveTo(
    x - half * 1.25,
    y - half * 0.05,
    x - half * 0.6,
    y - half * 1.05,
    x,
    y - half * 0.4,
  );
  context.bezierCurveTo(
    x + half * 0.6,
    y - half * 1.05,
    x + half * 1.25,
    y - half * 0.05,
    x,
    y + half * 0.85,
  );
  context.closePath();
};

export const starPath = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
) => {
  context.beginPath();
  for (let point = 0; point < 10; point += 1) {
    const radius = point % 2 === 0 ? outer : outer * 0.48;
    const angle = (point * Math.PI) / 5 - Math.PI / 2;
    context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  context.closePath();
};

const MOTIFS: Record<
  WallpaperStyle['motif'],
  (context: CanvasRenderingContext2D, x: number, y: number) => void
> = {
  hearts: (context, x, y) => {
    heartPath(context, x, y, 14);
    context.fill();
  },
  dots: (context, x, y) => {
    context.beginPath();
    context.arc(x, y, 5, 0, Math.PI * 2);
    context.fill();
  },
  stars: (context, x, y) => {
    starPath(context, x, y, 7);
    context.fill();
  },
  stripes: (context, x, y) => {
    context.fillRect(x - 2, y - 10, 4, 20);
  },
};

/** Wallpaper inside a rectangle — also used, small, on the paint swatches. */
export const drawWallpaper = (
  context: CanvasRenderingContext2D,
  style: WallpaperStyle,
  x: number,
  y: number,
  width: number,
  height: number,
  scale = 1,
) => {
  context.fillStyle = style.base;
  context.fillRect(x, y, width, height);
  context.fillStyle = style.stripe;
  for (let stripeX = x; stripeX < x + width; stripeX += STRIPE * 2 * scale) {
    context.fillRect(stripeX, y, STRIPE * scale, height);
  }
  context.fillStyle = style.motifColor;
  for (
    let motifY = y + MOTIF_STEP * scale * 0.5;
    motifY < y + height;
    motifY += MOTIF_STEP * scale
  ) {
    const row = Math.round((motifY - y) / (MOTIF_STEP * scale));
    for (
      let motifX = x + STRIPE * scale * (row % 2 === 0 ? 1.5 : 0.5);
      motifX < x + width;
      motifX += STRIPE * 2 * scale
    ) {
      context.save();
      context.translate(motifX, motifY);
      context.scale(scale, scale);
      MOTIFS[style.motif](context, 0, 0);
      context.restore();
    }
  }
};

export const drawBackdrop = (context: CanvasRenderingContext2D) => {
  const { left, top, right, bottom } = viewportBounds(context);
  context.fillStyle = COLORS.backdrop;
  fillViewport(context);
  context.fillStyle = COLORS.backdropDots;
  const step = BACKDROP_DOT_STEP;
  context.beginPath();
  for (let row = Math.floor(top / step); row * step < bottom; row++) {
    const y = 20 + row * step;
    const offset = row % 2 === 0 ? 20 : 43;
    for (let x = (Math.floor(left / step) - 1) * step + offset; x < right + 7; x += step) {
      context.moveTo(x + 7, y);
      context.arc(x, y, 7, 0, Math.PI * 2);
    }
  }
  context.fill();
};

const drawFloor = (context: CanvasRenderingContext2D) => {
  const floor = context.createLinearGradient(0, ROOM.floorTop, 0, ROOM.bottom);
  floor.addColorStop(0, COLORS.floorDark);
  floor.addColorStop(1, COLORS.floor);
  context.fillStyle = floor;
  context.fillRect(
    ROOM.left,
    ROOM.floorTop,
    ROOM.right - ROOM.left,
    ROOM.bottom - ROOM.floorTop,
  );
  context.strokeStyle = COLORS.floorLine;
  context.lineWidth = 2;
  for (let y = ROOM.floorTop + PLANK; y < ROOM.bottom; y += PLANK) {
    context.beginPath();
    context.moveTo(ROOM.left, y);
    context.lineTo(ROOM.right, y);
    context.stroke();
    const offset = ((y - ROOM.floorTop) / PLANK) % 2 === 0 ? 0 : 60;
    for (let x = ROOM.left + 40 + offset; x < ROOM.right; x += 120) {
      context.beginPath();
      context.moveTo(x, y - PLANK);
      context.lineTo(x, y);
      context.stroke();
    }
  }
};

/** The round peppermint rug in the middle of the floor. */
const drawRug = (context: CanvasRenderingContext2D) => {
  const { x, y, radiusX, radiusY } = ROOM.rug;
  for (let ring = 0; ring < RUG_RINGS; ring += 1) {
    const share = 1 - ring / RUG_RINGS;
    context.beginPath();
    context.ellipse(x, y, radiusX * share, radiusY * share, 0, 0, Math.PI * 2);
    context.fillStyle = ring % 2 === 0 ? COLORS.rug : COLORS.rugStripe;
    context.fill();
  }
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  context.lineWidth = OUTLINE.thin;
  context.strokeStyle = COLORS.ink;
  context.stroke();
};

/** The whole static room for one wallpaper, drawn once into an offscreen layer. */
export const createRoomLayer = (
  style: WallpaperStyle,
  pixelRatio: number,
): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null;
  const layer = document.createElement('canvas');
  layer.width = Math.round(STAGE.width * pixelRatio);
  layer.height = Math.round(STAGE.height * pixelRatio);
  const context = layer.getContext('2d');
  if (!context) return null;
  context.scale(pixelRatio, pixelRatio);

  context.save();
  roundRectPath(
    context,
    ROOM.left,
    ROOM.top,
    ROOM.right - ROOM.left,
    ROOM.bottom - ROOM.top,
    ROOM_RADIUS,
  );
  context.clip();
  drawWallpaper(
    context,
    style,
    ROOM.left,
    ROOM.top,
    ROOM.right - ROOM.left,
    ROOM.wallBottom - ROOM.top,
  );
  context.fillStyle = COLORS.baseboard;
  context.fillRect(
    ROOM.left,
    ROOM.wallBottom,
    ROOM.right - ROOM.left,
    ROOM.floorTop - ROOM.wallBottom,
  );
  drawFloor(context);
  context.strokeStyle = COLORS.ink;
  context.lineWidth = OUTLINE.thin;
  [ROOM.wallBottom, ROOM.floorTop].forEach((y) => {
    context.beginPath();
    context.moveTo(ROOM.left, y);
    context.lineTo(ROOM.right, y);
    context.stroke();
  });
  drawRug(context);
  context.restore();
  roundRectPath(
    context,
    ROOM.left,
    ROOM.top,
    ROOM.right - ROOM.left,
    ROOM.bottom - ROOM.top,
    ROOM_RADIUS,
  );
  context.lineWidth = OUTLINE.regular;
  context.strokeStyle = COLORS.ink;
  context.stroke();
  return layer;
};
