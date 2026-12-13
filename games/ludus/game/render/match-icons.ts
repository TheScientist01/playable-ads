import { COLORS } from './theme';

/** Source rectangles in match-icons.webp. Button captions and counters stay live. */
const SPRITES = {
  battle: [0, 0, 244, 254],
  heart: [248, 0, 70, 64],
  emptyHeart: [324, 0, 66, 63],
  coin: [398, 0, 96, 96],
  versus: [248, 74, 110, 85],
  swords: [248, 164, 89, 87],
  speed: [348, 166, 82, 70],
  summon: [0, 260, 432, 159],
  toggle: [0, 424, 203, 135],
} as const;

export type MatchIcons = HTMLImageElement | undefined;

export const drawMatchIcon = (
  context: CanvasRenderingContext2D,
  icons: MatchIcons,
  name: keyof typeof SPRITES,
  x: number,
  y: number,
  width: number,
  height?: number,
) => {
  if (!icons) return false;
  const [sx, sy, sw, sh] = SPRITES[name];
  const h = height ?? (width * sh) / sw;
  context.drawImage(icons, sx, sy, sw, sh, x - width / 2, y - h / 2, width, h);
  return true;
};

export const drawHeart = (
  context: CanvasRenderingContext2D,
  icons: MatchIcons,
  x: number,
  y: number,
  size: number,
  full: boolean,
) => {
  if (drawMatchIcon(context, icons, full ? 'heart' : 'emptyHeart', x, y, size))
    return;
  context.save();
  context.translate(x, y);
  context.scale(size / 30, size / 30);
  context.beginPath();
  context.moveTo(0, 13);
  context.bezierCurveTo(-26, -1, -10, -20, 0, -9);
  context.bezierCurveTo(10, -20, 26, -1, 0, 13);
  context.fillStyle = full ? COLORS.heart : COLORS.heartEmpty;
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = COLORS.heartEdge;
  context.stroke();
  context.restore();
};
