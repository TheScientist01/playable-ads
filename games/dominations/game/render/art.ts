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
  hintDeploy: string;
  hintMore: string;
  goal: string;
  bannerDamage: string;
  bannerCenter: string;
  bannerBonus: string;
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
};

export const text = (c: CanvasRenderingContext2D, value: string, x: number, y: number, style: TextStyle) => {
  const { size, fill = CREAM, align = 'left', italic = false, weight = 700, stroke = 0.17 } = style;
  c.save();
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
  c.fillStyle = fill;
  c.fillText(value, x, y);
  c.restore();
};

export const formatNumber = (value: number) => Math.round(value).toLocaleString('en-US');
