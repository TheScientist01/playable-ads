import { roundRectPath } from '../../../../runtime/canvas-text';
import { SPRITES, type Frame, type SpriteName } from '../atlas';
import { ATLAS_TO_WORLD, BASE_FRAMES } from '../base-art';

export type BattleArt = {
  /** The baked battlefield: grass, building pads, forest. */
  ground?: HTMLImageElement;
  /** Buildings, walls, rubble, traps, troop frames and card portraits. */
  base?: HTMLImageElement;
  /** HUD and effect sprites. */
  sprites?: HTMLImageElement;
};

export type BattleCopy = {
  endBattle: string;
  returnHome: string;
  battleStarts: string;
  timeRemaining: string;
  destruction: string;
  availableLoot: string;
  defeat: string;
  chanceAt: string;
  nextMatch: string;
  hintDeployPikeman: string;
  hintPikemenDone: string;
  hintDeployLongbow: string;
  hintLongbowDone: string;
  hintRally: string;
  trapAmbush: string;
  trapSpikes: string;
  trapCaltrops: string;
  banner50: string;
  bannerCenter: string;
  bannerTreaty: string;
  victory: string;
  damageDone: string;
  medals: string;
  star50: string;
  star75: string;
  starCenter: string;
  bonuses: string;
  bonusGold: string;
  loot: string;
  tradeGoods: string;
  troopsLost: string;
  goHome: string;
  playNow: string;
};

export type RenderInput = { art: BattleArt; copy: BattleCopy };

/** The game's lettering (Borgia, from the game files), with a classic serif as the fallback. */
export const SERIF = "DomiSerif, Georgia, 'Times New Roman', serif";
export const SERIF_ITALIC = "DomiSerifItalic, Georgia, 'Times New Roman', serif";
export const INK = '#120b05';
export const WHITE = '#ffffff';
export const GOLD = '#f5c842';
export const PALE = '#e6dcc4';

type TextStyle = {
  size: number;
  fill?: string | CanvasGradient;
  align?: CanvasTextAlign;
  italic?: boolean;
  /** Outline width as a share of the size. */
  stroke?: number;
  maxWidth?: number;
  shadow?: boolean;
  alpha?: number;
};

/** HUD lettering: white serif with a dark outline and a soft drop shadow. */
export const text = (c: CanvasRenderingContext2D, value: string, x: number, y: number, style: TextStyle) => {
  const { size, fill = WHITE, align = 'left', italic = false, stroke = 0.09, shadow = true } = style;
  c.save();
  if (style.alpha !== undefined) c.globalAlpha *= style.alpha;
  let px = size;
  const family = italic ? SERIF_ITALIC : SERIF;
  c.font = `${px}px ${family}`;
  if (style.maxWidth) {
    const width = c.measureText(value).width;
    if (width > style.maxWidth) px = Math.max(size * 0.5, (size * style.maxWidth) / width);
    c.font = `${px}px ${family}`;
  }
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.miterLimit = 2;
  if (shadow) {
    c.shadowColor = 'rgba(0, 0, 0, 0.7)';
    c.shadowBlur = px * 0.18;
    c.shadowOffsetY = px * 0.08;
  }
  if (stroke > 0) {
    c.lineWidth = Math.max(1.5, px * stroke * 2);
    c.strokeStyle = INK;
    c.strokeText(value, x, y);
    c.shadowColor = 'transparent';
  }
  c.fillStyle = fill;
  c.fillText(value, x, y);
  c.restore();
};

export const measure = (c: CanvasRenderingContext2D, value: string, size: number, italic = false) => {
  c.font = `${size}px ${italic ? SERIF_ITALIC : SERIF}`;
  return c.measureText(value).width;
};

/** Draws an atlas sprite centred on (x, y), `w` wide (height keeps the aspect unless given). */
export const sprite = (
  c: CanvasRenderingContext2D,
  sheet: HTMLImageElement | undefined,
  name: SpriteName,
  x: number,
  y: number,
  w: number,
  h?: number,
) => {
  if (!sheet) return;
  const [sx, sy, sw, sh] = SPRITES[name] as Frame;
  const height = h ?? (w * sh) / sw;
  c.drawImage(sheet, sx, sy, sw, sh, x - w / 2, y - height / 2, w, height);
};

/** Draws a base.webp sprite with its anchor (a footprint's middle, a troop's feet) on (x, y), at world scale. */
export const baseSprite = (
  c: CanvasRenderingContext2D,
  sheet: HTMLImageElement | undefined,
  name: string,
  x: number,
  y: number,
  { scale = 1, flip = false }: { scale?: number; flip?: boolean } = {},
) => {
  const frame = BASE_FRAMES[name];
  if (!sheet || !frame) return;
  const [sx, sy, sw, sh, ox, oy] = frame;
  const k = ATLAS_TO_WORLD * scale;
  if (!flip) {
    c.drawImage(sheet, sx, sy, sw, sh, x - ox * k, y - oy * k, sw * k, sh * k);
    return;
  }
  c.save();
  c.translate(x, y);
  c.scale(-1, 1);
  c.drawImage(sheet, sx, sy, sw, sh, -ox * k, -oy * k, sw * k, sh * k);
  c.restore();
};

/** Draws a base.webp sprite (a card portrait) stretched into a box centred on (x, y). */
export const baseImage = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, name: string, x: number, y: number, w: number, h: number) => {
  const frame = BASE_FRAMES[name];
  if (!sheet || !frame) return;
  const [sx, sy, sw, sh] = frame;
  c.drawImage(sheet, sx, sy, sw, sh, x - w / 2, y - h / 2, w, h);
};

/** A sprite stretched into a box by its middle, keeping `cap` px of each end crisp: the game's buttons. */
export const spriteBar = (
  c: CanvasRenderingContext2D,
  sheet: HTMLImageElement | undefined,
  name: SpriteName,
  x: number,
  y: number,
  w: number,
  h: number,
  cap: number,
) => {
  if (!sheet) return;
  const [sx, sy, sw, sh] = SPRITES[name] as Frame;
  const scale = h / sh;
  const dc = cap * scale;
  c.drawImage(sheet, sx, sy, cap, sh, x, y, dc, h);
  c.drawImage(sheet, sx + cap, sy, sw - cap * 2, sh, x + dc, y, w - dc * 2, h);
  c.drawImage(sheet, sx + sw - cap, sy, cap, sh, x + w - dc, y, dc, h);
};

/** The game's pill button: red "End Battle", green "Return Home" / "Go Home" / "Play Now". */
export const button = (
  c: CanvasRenderingContext2D,
  sheet: HTMLImageElement | undefined,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  tone: 'red' | 'green',
  size: number,
) => {
  if (sheet) {
    spriteBar(c, sheet, tone === 'red' ? 'btnRed' : 'btnGreen', x, y, w, h, 18);
  } else {
    roundRectPath(c, x, y, w, h, 8);
    c.fillStyle = tone === 'red' ? '#d33a1c' : '#4ea52a';
    c.fill();
  }
  text(c, label, x + w / 2, y + h * 0.47, { size, align: 'center', stroke: 0.06, maxWidth: w - 16 });
};

export const formatNumber = (value: number) => Math.round(value).toLocaleString('en-US');

/** Words between asterisks in yellow, the rest in white italics, centred on x. */
export const hintLine = (c: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, alpha = 1) => {
  const parts = value.split('*');
  const widths = parts.map((part) => measure(c, part, size, true));
  let left = x - widths.reduce((sum, w) => sum + w, 0) / 2;
  parts.forEach((part, i) => {
    if (part) text(c, part, left, y, { size, italic: true, fill: i % 2 ? GOLD : WHITE, stroke: 0.07, alpha });
    left += widths[i];
  });
};

/** 0..1 → 0..1 hash, for steady per-object jitter in the renderer. */
export const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
