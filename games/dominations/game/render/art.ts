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

/** Cells of `victory-icons.webp`: five star medals, the empty star, then the battle medal. */
export const VICTORY_ICON = { cell: 160, empty: 5, medal: 6 };
/** The star medal for each badge: Town Center, Quick Victory, 50%, 75%, 100%. */
export const BADGE_ICON = [2, 4, 0, 1, 3];

export const drawIcon = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, index: number, x: number, y: number, size: number) => {
  const { cell } = VICTORY_ICON;
  if (sheet) c.drawImage(sheet, index * cell, 0, cell, cell, x - size / 2, y - size / 2, size, size);
};

export const formatNumber = (value: number) => Math.round(value).toLocaleString('en-US');
