import { roundRectPath } from '../../../../runtime/canvas-text';

import type { UnitKind } from '../config';

/** `hip`: where a mount's legs start, as a share of the sprite's height (riders only). */
export type Sprite = { image: HTMLImageElement | undefined; facesRight: boolean; hip?: number };

export type BattleArt = {
  battlefield?: HTMLImageElement;
  rubble?: HTMLImageElement;
  wallRubble?: HTMLImageElement;
  wallCutout?: HTMLImageElement;
  fire?: HTMLImageElement;
  /** The result screen's stars and medal, in `victory-icons.webp` order. */
  victoryIcons?: HTMLImageElement;
  troops: Record<UnitKind, readonly Sprite[]>;
  cards: Record<UnitKind, HTMLImageElement | undefined>;
  icons: { gold?: HTMLImageElement; food?: HTMLImageElement; crown?: HTMLImageElement };
};

export type BattleCopy = {
  endBattle: string;
  returnHome: string;
  timeRemaining: string;
  quickVictory: string;
  availableLoot: string;
  destruction: string;
  defeatLoss: string;
  hintDeploy: string;
  hintMore: string;
  goal: string;
  bannerTreaty: string;
  bannerGold: string;
  trapSpikes: string;
  trapCaltrops: string;
  victory: string;
  defeat: string;
  loot: string;
  damageDone: string;
  medals: string;
  star50: string;
  star75: string;
  starCenter: string;
  star100: string;
  starQuick: string;
  bonuses: string;
  bonusGold: string;
  troopsLost: string;
  none: string;
  rewardTitle: string;
  rewardItem: string;
  rewardNote: string;
  cta: string;
};

export type RenderInput = { art: BattleArt; copy: BattleCopy };

/** DomiNations' battle HUD: bold old-style serif numbers with a dark outline, gold italic labels. */
export const SERIF = "Georgia, 'Times New Roman', 'Noto Serif', serif";
export const INK = '#1a1008';
export const CREAM = '#fff6dc';
export const LABEL_GOLD = '#f6d68b';

type TextStyle = {
  size: number;
  fill?: string | CanvasGradient;
  align?: CanvasTextAlign;
  italic?: boolean;
  weight?: number;
  stroke?: number;
  maxWidth?: number;
  /** A soft drop shadow under the outline, as the game's callouts over the battlefield have. */
  shadow?: boolean;
};

export const text = (c: CanvasRenderingContext2D, value: string, x: number, y: number, style: TextStyle) => {
  const { size, fill = CREAM, align = 'left', italic = false, weight = 700, stroke = 0.17 } = style;
  c.save();
  if (style.shadow) {
    c.shadowColor = 'rgba(0, 0, 0, 0.75)';
    c.shadowBlur = size * 0.35;
    c.shadowOffsetY = size * 0.1;
  }
  let px = size;
  const font = (n: number) => `${italic ? 'italic ' : ''}${weight} ${n}px ${SERIF}`;
  c.font = font(px);
  if (style.maxWidth) {
    const width = c.measureText(value).width;
    if (width > style.maxWidth) px = Math.max(size * 0.55, (size * style.maxWidth) / width);
    c.font = font(px);
  }
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.miterLimit = 2;
  c.lineWidth = px * stroke * 2;
  c.strokeStyle = INK;
  c.fillStyle = INK;
  c.strokeText(value, x, y + px * 0.08);
  c.strokeText(value, x, y);
  c.shadowColor = 'transparent';
  c.fillStyle = fill;
  c.fillText(value, x, y);
  c.restore();
};

type ButtonTone = 'red' | 'green';

const BUTTON_TONES: Record<ButtonTone, { top: string; upper: string; lower: string; bottom: string; edge: string; shadow: string }> = {
  red: { top: '#ee8a4a', upper: '#ea7434', lower: '#b42b1a', bottom: '#cf4626', edge: '#8a2410', shadow: 'rgba(96, 22, 6, 0.85)' },
  green: { top: '#a4e466', upper: '#86cf48', lower: '#3c9420', bottom: '#58b230', edge: '#246010', shadow: 'rgba(20, 60, 6, 0.85)' },
};

/**
 * The game's button: a glossy bar, lighter above a crisp midline and deeper below, standing on a
 * cream lip with a dark shadow under it. Its label is cream with a soft dark drop shadow, no outline.
 */
export const drawGameButton = (
  c: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  tone: ButtonTone,
  size: number,
) => {
  const colors = BUTTON_TONES[tone];
  const r = Math.min(4, h * 0.16);
  const lip = Math.max(1.5, h * 0.08);
  c.save();
  roundRectPath(c, x, y + lip + 1.5, w, h, r);
  c.fillStyle = 'rgba(0, 0, 0, 0.55)';
  c.fill();
  const cream = c.createLinearGradient(0, y, 0, y + h + lip);
  cream.addColorStop(0, '#f6e6c2');
  cream.addColorStop(1, '#b89a72');
  roundRectPath(c, x - 0.5, y, w + 1, h + lip, r);
  c.fillStyle = cream;
  c.fill();
  const body = c.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, colors.top);
  body.addColorStop(0.1, colors.upper);
  body.addColorStop(0.54, colors.upper);
  body.addColorStop(0.58, colors.lower);
  body.addColorStop(0.9, colors.bottom);
  body.addColorStop(1, colors.edge);
  roundRectPath(c, x + 1, y, w - 2, h, r);
  c.fillStyle = body;
  c.fill();
  const sides = c.createLinearGradient(x, 0, x + w, 0);
  sides.addColorStop(0, 'rgba(60, 10, 0, 0.22)');
  sides.addColorStop(0.08, 'rgba(60, 10, 0, 0)');
  sides.addColorStop(0.92, 'rgba(60, 10, 0, 0)');
  sides.addColorStop(1, 'rgba(60, 10, 0, 0.22)');
  c.fillStyle = sides;
  c.fill();
  let px = size;
  const font = (n: number) => `700 ${n}px ${SERIF}`;
  c.font = font(px);
  const width = c.measureText(label).width;
  if (width > w - 14) px = Math.max(size * 0.55, (size * (w - 14)) / width);
  c.font = font(px);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = colors.shadow;
  c.shadowOffsetX = px * 0.04;
  c.shadowOffsetY = px * 0.08;
  c.shadowBlur = px * 0.12;
  c.fillStyle = '#fdf1d2';
  c.fillText(label, x + w / 2, y + h / 2 + px * 0.04);
  c.restore();
};

/** Cells of `victory-icons.webp`: five star medals, the empty star, then the battle medal. */
export const VICTORY_ICON = { cell: 160, empty: 5, medal: 6 };
/** The star medal for each badge: Town Center, Quick Victory, 50%, 75%, 100%. */
export const BADGE_ICON = [2, 4, 0, 1, 3];

export const drawIcon = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, index: number, x: number, y: number, size: number) => {
  const { cell } = VICTORY_ICON;
  if (sheet) c.drawImage(sheet, index * cell, 0, cell, cell, x - size / 2, y - size / 2, size, size);
};

export const formatNumber = (value: number) => Math.round(value).toLocaleString('en-US');
