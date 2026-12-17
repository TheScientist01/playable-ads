import { roundRectPath } from '../../../../runtime/canvas-text';
import type { HandArt } from '../../../../runtime/tutorial-hand';
import { FRAMES, WORLD_PER_HD } from '../village-art';

import type { Rect } from '../session';

export type VillageArt = {
  /** The meadow and the woods round it, baked; placed at `GROUND`. */
  ground?: HTMLImageElement;
  /** The road round the village square, baked; placed at `ROADS`. */
  roads?: HTMLImageElement;
  /** Every age's buildings, trees, walls, unit frames, icons and the parchment, laid out as `FRAMES` says. */
  sprites?: HTMLImageElement;
  logo?: HTMLImageElement;
};

export type VillageCopy = {
  headline: string;
  tapForest: string;
  chopFaster: string;
  buildTowers: string;
  raid: string;
  saved: string;
  ageUp: string;
  /** Each age's name: the camp, the Stone Age, the Medieval Age. */
  ages: readonly [string, string, string];
  victory: string;
  journey: string;
  loginToSave: string;
  loginNote: string;
  cta: string;
};

export type RenderInput = { art: VillageArt; copy: VillageCopy };

/** The game's own serif (Borgia, from the game files), with a classic serif to fall back on. */
export const SERIF = "DomiSerif, Georgia, 'Times New Roman', serif";
export const SERIF_ITALIC = "DomiSerifItalic, Georgia, 'Times New Roman', serif";
export const INK = '#1a1008';
export const CREAM = '#fff6dc';
export const LABEL_GOLD = '#f6d68b';
export const PANEL_INK = '#2e1b0c';

export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
export const easeOutBack = (t: number) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
export const formatNumber = (value: number) => Math.round(value).toLocaleString('en-US');

type TextStyle = {
  size: number;
  fill?: string | CanvasGradient;
  align?: CanvasTextAlign;
  italic?: boolean;
  /** Outline width as a share of the size; 0 for plain ink on parchment. */
  stroke?: number;
  maxWidth?: number;
  shadow?: boolean;
};

export const text = (c: CanvasRenderingContext2D, value: string, x: number, y: number, style: TextStyle) => {
  const { size, fill = CREAM, align = 'left', italic = false, stroke = 0.16 } = style;
  c.save();
  if (style.shadow) {
    c.shadowColor = 'rgba(0, 0, 0, 0.7)';
    c.shadowBlur = size * 0.3;
    c.shadowOffsetY = size * 0.08;
  }
  let px = size;
  const font = (n: number) => `${n}px ${italic ? SERIF_ITALIC : SERIF}`;
  c.font = font(px);
  if (style.maxWidth) {
    const width = c.measureText(value).width;
    if (width > style.maxWidth) px = Math.max(size * 0.55, (size * style.maxWidth) / width);
    c.font = font(px);
  }
  c.textAlign = align;
  c.textBaseline = 'middle';
  if (stroke > 0) {
    c.lineJoin = 'round';
    c.miterLimit = 2;
    c.lineWidth = px * stroke * 2;
    c.strokeStyle = INK;
    c.strokeText(value, x, y + px * 0.07);
    c.strokeText(value, x, y);
    c.shadowColor = 'transparent';
  }
  c.fillStyle = fill;
  c.fillText(value, x, y);
  c.restore();
};

/** Splits `value` into lines no wider than `width` at the current font. */
export const wrap = (c: CanvasRenderingContext2D, value: string, width: number) => {
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
};

/** One atlas frame standing on (x, y), the point the game anchors it on, at the world's scale times `scale`. */
export const sprite = (c: CanvasRenderingContext2D, sheet: HTMLImageElement, name: string, x: number, y: number, scale = 1, flip = false) => {
  const frame = FRAMES[name];
  if (!frame) return;
  const [fx, fy, fw, fh, ox, oy, k] = frame;
  const s = (WORLD_PER_HD * scale) / k;
  if (!flip) {
    c.drawImage(sheet, fx, fy, fw, fh, x - ox * s, y - oy * s, fw * s, fh * s);
    return;
  }
  c.save();
  c.translate(x, y);
  c.scale(-1, 1);
  c.drawImage(sheet, fx, fy, fw, fh, -ox * s, -oy * s, fw * s, fh * s);
  c.restore();
};

/** How far a frame reaches above the point it stands on, in world px at `scale`. */
export const spriteTop = (name: string, scale = 1) => {
  const frame = FRAMES[name];
  return frame ? (frame[5] / frame[6]) * WORLD_PER_HD * scale : 20;
};

/** An atlas frame drawn `width` px wide, centred on (x, y), whatever its anchor. */
export const piece = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, name: string, x: number, y: number, width: number) => {
  const frame = FRAMES[name];
  if (!sheet || !frame) return;
  const [fx, fy, fw, fh] = frame;
  const h = (fh / fw) * width;
  c.drawImage(sheet, fx, fy, fw, fh, x - width / 2, y - h / 2, width, h);
};

/** An atlas frame centred on (x, y), `height` px tall, for icons and the HUD. */
export const icon = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, name: string, x: number, y: number, height: number) => {
  const frame = FRAMES[name];
  if (!sheet || !frame) return;
  const [fx, fy, fw, fh] = frame;
  const w = (fw / fh) * height;
  c.drawImage(sheet, fx, fy, fw, fh, x - w / 2, y - height / 2, w, height);
};

/** [top, right, bottom, left] source px of each chrome piece that stay unstretched when it is nine-sliced. */
type Insets = readonly [number, number, number, number];
const SLICE: Record<string, Insets> = {
  plaque: [24, 26, 24, 26],
  frame: [38, 38, 38, 38],
  socket: [30, 30, 30, 30],
  button: [30, 28, 46, 28],
  pill: [24, 40, 24, 40],
};

/**
 * Draws a chrome piece over (x, y, w, h), its corners and edges kept at `corner` dest px per source px
 * and its middle stretched, as the game's UI draws its frames at any size.
 */
export const nineSlice = (
  c: CanvasRenderingContext2D,
  sheet: HTMLImageElement | undefined,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  corner: number,
) => {
  const frame = FRAMES[name];
  const insets = SLICE[name];
  if (!sheet || !frame || !insets) return;
  const [fx, fy, fw, fh] = frame;
  const [t, r, b, l] = insets;
  const k = Math.min(corner, w / (l + r), h / (t + b));
  const sx = [fx, fx + l, fx + fw - r, fx + fw];
  const sy = [fy, fy + t, fy + fh - b, fy + fh];
  const dx = [x, x + l * k, x + w - r * k, x + w];
  const dy = [y, y + t * k, y + h - b * k, y + h];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const sw = sx[i + 1] - sx[i];
      const sh = sy[j + 1] - sy[j];
      const dw = dx[i + 1] - dx[i];
      const dh = dy[j + 1] - dy[j];
      if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) continue;
      // Each middle piece reaches a hair under its neighbours, so no seam shows between them.
      const ox = i === 1 ? 0.5 : 0;
      const oy = j === 1 ? 0.5 : 0;
      c.drawImage(sheet, sx[i], sy[j], sw, sh, dx[i] - ox, dy[j] - oy, dw + ox * 2, dh + oy * 2);
    }
  }
};

/** The game's prompt: its parchment plaque inside its gold frame, the text in dark ink. */
export const drawPanel = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, r: Rect) => {
  if (!sheet) {
    c.fillStyle = '#efdcb0';
    c.fillRect(r.x, r.y, r.w, r.h);
    return;
  }
  c.save();
  roundRectPath(c, r.x - 6, r.y - 6, r.w + 12, r.h + 12, 9);
  c.clip();
  // The parchment's burnt edge tucks under the frame's rim.
  nineSlice(c, sheet, 'plaque', r.x - 10, r.y - 10, r.w + 20, r.h + 20, 0.35);
  c.restore();
  nineSlice(c, sheet, 'frame', r.x - 8, r.y - 8, r.w + 16, r.h + 16, 0.4);
};

/** A card in the game's gold-framed socket; `paint` fills the inside. */
export const drawSocket = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, r: Rect, paint: (inner: Rect) => void) => {
  nineSlice(c, sheet, 'socket', r.x - 2, r.y - 2, r.w + 4, r.h + 4, 0.4);
  const inner = { x: r.x + 4, y: r.y + 4, w: r.w - 8, h: r.h - 8 };
  c.save();
  roundRectPath(c, inner.x, inner.y, inner.w, inner.h, 6);
  c.clip();
  paint(inner);
  c.restore();
  nineSlice(c, sheet, 'frame', r.x - 6, r.y - 6, r.w + 12, r.h + 12, 0.36);
};

/** The game's dark resource slot with its gold rim, `h` px tall at its face. */
export const drawPill = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, x: number, y: number, w: number, h: number) => {
  const frame = FRAMES.pill;
  if (!sheet || !frame) return;
  // The piece has a soft shadow round its face; its face is 64 of its 84 px.
  const k = h / 64;
  nineSlice(c, sheet, 'pill', x - 0, y - 10 * k, w, frame[3] * k, k);
};

/** The game's round green confirm button, its face `radius` px round, centred on (x, y). */
export const drawCheckButton = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, x: number, y: number, radius: number) => {
  // Its face is 93 px across; the lip below makes the piece 109 px tall.
  const height = (radius * 2 * 109) / 93;
  icon(c, sheet, 'confirm', x, y + (height - radius * 2) / 2, height);
};

/**
 * One of the game's arrows, `size` px long, its tip at (x, y), pointing down or right: by default its
 * yellow tutorial arrow (the marketing team's ftue_arrow) over what is to be tapped.
 */
export const drawArrow = (
  c: CanvasRenderingContext2D,
  sheet: HTMLImageElement | undefined,
  x: number,
  y: number,
  direction: 'down' | 'right',
  size: number,
  piece = 'ftue_arrow',
) => {
  const frame = FRAMES[piece];
  if (!sheet || !frame) return;
  const [fx, fy, fw, fh] = frame;
  const w = (fw / fh) * size;
  c.save();
  c.translate(x, y);
  c.rotate(direction === 'down' ? Math.PI : Math.PI / 2);
  c.drawImage(sheet, fx, fy, fw, fh, -w / 2, 0, w, size);
  c.restore();
};

/** The game's round gold-rimmed frame, `radius` px round; `paint` fills the inside. */
export const drawMedallion = (
  c: CanvasRenderingContext2D,
  sheet: HTMLImageElement | undefined,
  x: number,
  y: number,
  radius: number,
  paint: (inner: number) => void,
) => {
  // The rim is 6 of the piece's 41 px radius.
  icon(c, sheet, 'medallion', x, y, radius * 2 * (81 / 76));
  const inner = radius * 0.86;
  c.save();
  c.beginPath();
  c.arc(x, y, inner, 0, Math.PI * 2);
  c.clip();
  paint(inner);
  c.restore();
};

/** The game's glossy green button with its cream lip, the label in cream. */
export const drawGameButton = (
  c: CanvasRenderingContext2D,
  sheet: HTMLImageElement | undefined,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  size: number,
) => {
  // The face is the top 118 of the piece's 155 px; the lip and its shadow hang below.
  const k = h / 118;
  nineSlice(c, sheet, 'button', x, y, w, 155 * k, k);
  let px = size;
  const font = (n: number) => `${n}px ${SERIF}`;
  c.save();
  c.font = font(px);
  const width = c.measureText(label).width;
  if (width > w - 24) px = Math.max(size * 0.55, (size * (w - 24)) / width);
  c.font = font(px);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = px * 0.2;
  c.strokeStyle = 'rgba(24, 64, 6, 0.9)';
  c.strokeText(label, x + w / 2, y + h * 0.5);
  c.fillStyle = '#fff8e2';
  c.fillText(label, x + w / 2, y + h * 0.5);
  c.restore();
};

/** The game's own tutorial hand (the marketing team's FtueHand) for the tap hints, its fingertip on the origin. */
export const ftueHand =
  (sheet: HTMLImageElement | undefined): HandArt =>
  (c) => {
    const frame = FRAMES.ftue_hand;
    if (!sheet || !frame) return;
    const [fx, fy, fw, fh, ox, oy] = frame;
    const k = 84 / fw;
    // A soft shadow lifts the pale hand off the grass.
    c.shadowColor = 'rgba(0, 0, 0, 0.5)';
    c.shadowBlur = 8;
    c.shadowOffsetY = 3;
    c.drawImage(sheet, fx, fy, fw, fh, -ox * k, -oy * k, fw * k, fh * k);
  };
