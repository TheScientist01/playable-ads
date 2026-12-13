import { roundRectPath } from '../../../../runtime/canvas-text';

import { BOARD, CONTROLS, STAGE } from '../config';
import { tileOrigin } from '../layout';
import { COLORS } from './theme';

const FRAME_RADIUS = 20;
const FRAME_EDGE_WIDTH = 4;
const TILE_RADIUS = 9;
const TILE_HIGHLIGHT_HEIGHT = 6;
const TILE_SHADE_HEIGHT = 7;
const ORNAMENT_SIZE = 11;
const BAND_FADE = 22;

/** Soft scenery around the board when no arena art is configured. */
const CLOUDS = [
  { x: 40, y: 150, radiusX: 70, radiusY: 26 },
  { x: 500, y: 190, radiusX: 80, radiusY: 30 },
  { x: 60, y: 520, radiusX: 60, radiusY: 22 },
  { x: 490, y: 600, radiusX: 70, radiusY: 24 },
] as const;

const BUSHES = [
  { x: 18, y: 700, radius: 44, color: COLORS.bush },
  { x: 36, y: 760, radius: 34, color: COLORS.bushLight },
  { x: 524, y: 690, radius: 46, color: COLORS.bush },
  { x: 508, y: 770, radius: 32, color: COLORS.bushLight },
] as const;

const drawCover = (
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
) => {
  const scale = Math.max(
    STAGE.width / image.naturalWidth,
    STAGE.height / image.naturalHeight,
  );
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(
    image,
    (STAGE.width - width) / 2,
    (STAGE.height - height) / 2,
    width,
    height,
  );
};

const drawScenery = (context: CanvasRenderingContext2D) => {
  const sky = context.createLinearGradient(0, 0, 0, STAGE.height);
  sky.addColorStop(0, COLORS.skyTop);
  sky.addColorStop(0.35, COLORS.skyMiddle);
  sky.addColorStop(0.7, COLORS.meadow);
  sky.addColorStop(1, COLORS.meadowDeep);
  context.fillStyle = sky;
  context.fillRect(0, 0, STAGE.width, STAGE.height);

  context.fillStyle = COLORS.cloud;
  CLOUDS.forEach(({ x, y, radiusX, radiusY }) => {
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    context.fill();
  });

  BUSHES.forEach(({ x, y, radius, color }) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  });
};

const drawControlsBand = (context: CanvasRenderingContext2D) => {
  const band = context.createLinearGradient(
    0,
    CONTROLS.bandTop - BAND_FADE,
    0,
    STAGE.height,
  );
  band.addColorStop(0, 'rgba(20, 16, 56, 0)');
  band.addColorStop(0.3, COLORS.band);
  band.addColorStop(1, COLORS.bandDeep);
  context.fillStyle = band;
  context.fillRect(0, CONTROLS.bandTop - BAND_FADE, STAGE.width, STAGE.height);

  context.strokeStyle = COLORS.bandGlow;
  context.lineWidth = 3;
  context.lineCap = 'round';
  [0, 18].forEach((offset) => {
    context.beginPath();
    context.moveTo(0, CONTROLS.bandTop + 20 + offset);
    context.bezierCurveTo(
      140,
      CONTROLS.bandTop - 10 + offset,
      300,
      CONTROLS.bandTop + 50 + offset,
      STAGE.width,
      CONTROLS.bandTop + 10 + offset,
    );
    context.stroke();
  });
};

const drawOrnament = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
) => {
  context.fillStyle = COLORS.ornament;
  context.strokeStyle = COLORS.frameEdge;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x, y - ORNAMENT_SIZE);
  context.lineTo(x + ORNAMENT_SIZE * 0.7, y);
  context.lineTo(x, y + ORNAMENT_SIZE);
  context.lineTo(x - ORNAMENT_SIZE * 0.7, y);
  context.closePath();
  context.fill();
  context.stroke();
};

const drawTile = (context: CanvasRenderingContext2D, x: number, y: number) => {
  const size = BOARD.tileSize;
  const fill = context.createLinearGradient(0, y, 0, y + size);
  fill.addColorStop(0, COLORS.tileLight);
  fill.addColorStop(1, COLORS.tileDark);
  roundRectPath(context, x, y, BOARD.tileWidth, size, TILE_RADIUS);
  context.fillStyle = fill;
  context.fill();

  context.fillStyle = COLORS.tileEdge;
  roundRectPath(
    context,
    x + 4,
    y + size - TILE_SHADE_HEIGHT,
    BOARD.tileWidth - 8,
    4,
    2,
  );
  context.fill();
  context.fillStyle = 'rgba(255, 255, 255, 0.35)';
  roundRectPath(
    context,
    x + 6,
    y + 3,
    BOARD.tileWidth - 12,
    TILE_HIGHLIGHT_HEIGHT / 2,
    2,
  );
  context.fill();
};

const drawBoard = (context: CanvasRenderingContext2D) => {
  const padding = BOARD.framePadding;
  const frameX = BOARD.left - padding;
  const frameY = BOARD.top - padding;
  const frameWidth = BOARD.width + padding * 2;
  const frameHeight = BOARD.height + padding * 2;

  const frame = context.createLinearGradient(
    0,
    frameY,
    0,
    frameY + frameHeight,
  );
  frame.addColorStop(0, COLORS.frameLight);
  frame.addColorStop(1, COLORS.frameDark);
  roundRectPath(context, frameX, frameY, frameWidth, frameHeight, FRAME_RADIUS);
  context.fillStyle = frame;
  context.fill();
  context.lineWidth = FRAME_EDGE_WIDTH;
  context.strokeStyle = COLORS.frameEdge;
  context.stroke();

  roundRectPath(
    context,
    BOARD.left - 3,
    BOARD.top - 3,
    BOARD.width + 6,
    BOARD.height + 6,
    12,
  );
  context.fillStyle = COLORS.grout;
  context.fill();

  context.fillStyle = COLORS.middleStrip;
  context.fillRect(
    BOARD.left,
    BOARD.top + BOARD.halfHeight,
    BOARD.width,
    BOARD.middleGap,
  );

  for (let row = 0; row < BOARD.rows; row += 1) {
    for (let column = 0; column < BOARD.columns; column += 1) {
      const origin = tileOrigin({ column, row });
      drawTile(context, origin.x, origin.y);
    }
  }

  [
    BOARD.top + BOARD.halfHeight / 2,
    BOARD.top + BOARD.height - BOARD.halfHeight / 2,
  ].forEach((y) => {
    drawOrnament(context, frameX, y);
    drawOrnament(context, frameX + frameWidth, y);
  });
};

// The board stays fixed when the rocks disappear and combat starts.
export const createBackdropLayer = (
  arenaImage: HTMLImageElement | undefined,
  pixelRatio: number,
  templeImage: HTMLImageElement | undefined,
): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null;
  const layer = document.createElement('canvas');
  layer.width = Math.round(STAGE.width * pixelRatio);
  layer.height = Math.round(STAGE.height * pixelRatio);
  const context = layer.getContext('2d');
  if (!context) return null;
  // The viewport scale can produce fractional pixels. Fill the rounded buffer
  // exactly so extending the painting never magnifies a translucent last row.
  context.scale(layer.width / STAGE.width, layer.height / STAGE.height);

  if (!arenaImage && templeImage) {
    context.drawImage(templeImage, 0, 0, STAGE.width, STAGE.height);
    return layer;
  }
  if (arenaImage) drawCover(context, arenaImage);
  else drawScenery(context);
  drawBoard(context);
  drawControlsBand(context);
  return layer;
};
