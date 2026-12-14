import { roundRectPath } from '../../../../runtime/canvas-text';
import { drawTapHint } from '../../../../runtime/tutorial-hand';
import { GOLD_BONUS, REWARD_CROWNS, RESULT_REVEAL, STAGE, UNIT_KINDS } from '../config';
import { destruction, INTRO_SECONDS, introVisible, type Battle } from '../session';

import { formatNumber, LABEL_GOLD, text, type BattleCopy, type RenderInput } from './art';

const easeOutBack = (t: number) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

type RibbonTone = 'red' | 'slate';

const RIBBON_COLORS: Record<RibbonTone, { light: string; mid: string; dark: string; fold: string }> = {
  red: { light: '#d7432c', mid: '#ad2719', dark: '#7a160d', fold: '#4c0b05' },
  slate: { light: '#6d7d90', mid: '#4d5b6c', dark: '#333d4a', fold: '#1d232b' },
};

/** The red cloth banner with folded tails from DomiNations' store art. */
export const drawRibbon = (
  c: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  width: number,
  size: number,
  tone: RibbonTone = 'red',
) => {
  const colors = RIBBON_COLORS[tone];
  const h = size * 1.75;
  const half = width / 2;
  const sag = h * 0.16;
  c.save();
  c.translate(x, y);
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(side * (half - 22), -h * 0.18);
    c.lineTo(side * (half + 26), -h * 0.18 + sag);
    c.lineTo(side * (half + 12), h * 0.32 + sag);
    c.lineTo(side * (half + 30), h * 0.82 + sag);
    c.lineTo(side * (half - 22), h * 0.82);
    c.closePath();
    c.fillStyle = colors.dark;
    c.fill();
    c.beginPath();
    c.moveTo(side * (half - 22), h * 0.5);
    c.lineTo(side * half, h * 0.82);
    c.lineTo(side * (half - 22), h * 0.82);
    c.closePath();
    c.fillStyle = colors.fold;
    c.fill();
  }
  const cloth = c.createLinearGradient(0, -h / 2, 0, h / 2);
  cloth.addColorStop(0, colors.light);
  cloth.addColorStop(0.55, colors.mid);
  cloth.addColorStop(1, colors.dark);
  c.beginPath();
  c.moveTo(-half, -h / 2);
  c.quadraticCurveTo(0, -h / 2 + sag * 1.6, half, -h / 2);
  c.lineTo(half, h / 2);
  c.quadraticCurveTo(0, h / 2 + sag * 1.6, -half, h / 2);
  c.closePath();
  c.fillStyle = cloth;
  c.shadowColor = 'rgba(0, 0, 0, 0.45)';
  c.shadowBlur = 12;
  c.shadowOffsetY = 4;
  c.fill();
  c.shadowColor = 'transparent';
  c.strokeStyle = 'rgba(255, 214, 150, 0.55)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-half + 8, -h / 2 + 6);
  c.quadraticCurveTo(0, -h / 2 + 6 + sag * 1.6, half - 8, -h / 2 + 6);
  c.moveTo(-half + 8, h / 2 - 6);
  c.quadraticCurveTo(0, h / 2 - 6 + sag * 1.6, half - 8, h / 2 - 6);
  c.stroke();
  const ink = c.createLinearGradient(0, -size / 2, 0, size / 2);
  ink.addColorStop(0, '#fff7d6');
  ink.addColorStop(1, '#f0c96a');
  text(c, label, 0, sag * 0.8, { size, align: 'center', fill: ink, maxWidth: width - 40 });
  c.restore();
};

/** Over the open meadow, clear of the HUD and the base. */
const INTRO_AT = { x: 320, y: 290 };

/** "Destroy the Town Center!" drops in at the start and lifts away once the raid is going. */
export const drawIntro = (c: CanvasRenderingContext2D, s: Battle, { copy }: RenderInput) => {
  if (!introVisible(s)) return;
  const appear = easeOutBack(clamp01(s.time / 0.45));
  const leave = clamp01((s.time - INTRO_SECONDS) / 0.4);
  c.save();
  c.globalAlpha = 1 - leave;
  c.translate(INTRO_AT.x, INTRO_AT.y - leave * 40);
  c.scale(appear, appear);
  drawRibbon(c, copy.goal, 0, 0, 400, 27);
  c.restore();
};

/** The five stars in the game's order, with the badge each one stands for and its icon cell; earned ones fill from the left. */
const STARS = [
  { badge: 2, icon: 0, label: 'star50' },
  { badge: 3, icon: 1, label: 'star75' },
  { badge: 0, icon: 2, label: 'starCenter' },
  { badge: 4, icon: 3, label: 'star100' },
  { badge: 1, icon: 4, label: 'starQuick' },
] as const;
const ICON = { cell: 160, empty: 5, medal: 6 };
const STAR = { x: 303, gap: 89, y: 96, size: 84, every: 0.32 };
const COLUMN = { bonus: 246, loot: 480, reward: 722, header: 188 };
const GREEN = '#86f25a';
export const CTA = { x: 356, y: 448, w: 248, h: 44 };

const drawIcon = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, index: number, x: number, y: number, size: number) => {
  if (sheet) c.drawImage(sheet, index * ICON.cell, 0, ICON.cell, ICON.cell, x - size / 2, y - size / 2, size, size);
};

/** A thin gold rule that fades out at both ends. */
const rule = (c: CanvasRenderingContext2D, x: number, y: number, half: number, alpha = 0.85) => {
  const gradient = c.createLinearGradient(x - half, 0, x + half, 0);
  gradient.addColorStop(0, 'rgba(232, 196, 110, 0)');
  gradient.addColorStop(0.5, `rgba(240, 206, 120, ${alpha})`);
  gradient.addColorStop(1, 'rgba(232, 196, 110, 0)');
  c.fillStyle = gradient;
  c.fillRect(x - half, y, half * 2, 1.5);
};

/** Gold italic column heading, underlined like the game's. */
const heading = (c: CanvasRenderingContext2D, label: string, x: number, y: number) => {
  text(c, label, x, y, { size: 18, italic: true, align: 'center', fill: LABEL_GOLD, maxWidth: 210 });
  rule(c, x, y + 13, 100);
};

const titleFill = (c: CanvasRenderingContext2D, won: boolean) => {
  const gradient = c.createLinearGradient(0, -20, 0, 20);
  gradient.addColorStop(0, won ? '#fff6c4' : '#ffb4a0');
  gradient.addColorStop(0.55, won ? '#f2c94c' : '#e2503a');
  gradient.addColorStop(1, won ? '#c98a1c' : '#9c2214');
  return gradient;
};

/** The game's green "Go Home" bar, here sending the player to the store. */
const drawCta = (c: CanvasRenderingContext2D, label: string, time: number) => {
  const pulse = 1 + 0.03 * Math.sin(time * 5);
  const { x, y, w, h } = CTA;
  c.save();
  c.translate(x + w / 2, y + h / 2);
  c.scale(pulse, pulse);
  roundRectPath(c, -w / 2, -h / 2 + 3, w, h, 5);
  c.fillStyle = '#163a06';
  c.fill();
  const fill = c.createLinearGradient(0, -h / 2, 0, h / 2);
  fill.addColorStop(0, '#8fe04a');
  fill.addColorStop(0.5, '#4fae22');
  fill.addColorStop(1, '#2f7a12');
  roundRectPath(c, -w / 2, -h / 2, w, h, 5);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = '#1c4a08';
  c.stroke();
  roundRectPath(c, -w / 2 + 4, -h / 2 + 3, w - 8, h * 0.34, 3);
  c.fillStyle = 'rgba(255, 255, 255, 0.22)';
  c.fill();
  text(c, label, 0, 1, { size: 23, align: 'center', maxWidth: w - 24 });
  c.restore();
};

const drawStars = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined, copy: BattleCopy, t: number) => {
  STARS.forEach((_, i) => drawIcon(c, sheet, ICON.empty, STAR.x + i * STAR.gap, STAR.y, STAR.size * 0.9));
  const earned = STARS.filter((star) => s.badges[star.badge] !== null);
  earned.forEach((star, i) => {
    const x = STAR.x + i * STAR.gap;
    const appear = clamp01((t - 0.35 - i * STAR.every) / 0.3);
    if (appear <= 0) return;
    const pop = easeOutBack(appear);
    if (appear < 1) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const glow = c.createRadialGradient(x, STAR.y, 0, x, STAR.y, STAR.size * 0.8);
      glow.addColorStop(0, `rgba(255, 236, 170, ${0.7 * (1 - appear)})`);
      glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
      c.fillStyle = glow;
      c.fillRect(x - STAR.size, STAR.y - STAR.size, STAR.size * 2, STAR.size * 2);
      c.restore();
    }
    drawIcon(c, sheet, star.icon, x, STAR.y, STAR.size * pop);
    c.save();
    c.globalAlpha *= appear;
    text(c, copy[star.label], x, STAR.y + 50, { size: 13, italic: true, align: 'center', fill: '#f4e4c0', stroke: 0.14, maxWidth: STAR.gap - 4 });
    c.restore();
  });
};

const drawColumns = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput, t: number) => {
  const y = COLUMN.header;
  heading(c, copy.bonuses, COLUMN.bonus, y);
  if (s.banners.some((b) => b.kind === 'gold')) {
    text(c, copy.bonusGold, COLUMN.bonus, y + 27, { size: 14, align: 'center', maxWidth: 200 });
    text(c, `+${formatNumber(GOLD_BONUS)}`, COLUMN.bonus + 10, y + 48, { size: 19, align: 'right', fill: GREEN });
    if (art.icons.gold) c.drawImage(art.icons.gold, COLUMN.bonus + 13, y + 38, 20, 20);
  } else {
    text(c, copy.none, COLUMN.bonus, y + 30, { size: 15, align: 'center', fill: 'rgba(255, 240, 210, 0.6)' });
  }

  heading(c, copy.loot, COLUMN.loot, y);
  const count = clamp01((t - 0.6) / 0.9);
  if (art.icons.gold) c.drawImage(art.icons.gold, COLUMN.loot - 52, y + 18, 28, 28);
  text(c, formatNumber(s.gold * count), COLUMN.loot - 22, y + 32, { size: 25 });
  if (art.icons.food) c.drawImage(art.icons.food, COLUMN.loot - 52, y + 48, 28, 28);
  text(c, formatNumber(s.food * count), COLUMN.loot - 22, y + 62, { size: 25 });

  heading(c, copy.rewardTitle, COLUMN.reward, y);
  const crownIn = easeOutBack(clamp01((t - 0.9) / 0.35));
  if (art.icons.crown && crownIn > 0) {
    const size = 46 * crownIn;
    c.drawImage(art.icons.crown, COLUMN.reward - 62 - size / 2, y + 40 - size / 2, size, size);
  }
  text(c, copy.rewardItem.replace('{count}', String(REWARD_CROWNS)), COLUMN.reward - 34, y + 40, { size: 21, maxWidth: 150 });
  text(c, copy.rewardNote, COLUMN.reward, y + 80, {
    size: 11,
    italic: true,
    align: 'center',
    fill: 'rgba(255, 240, 210, 0.7)',
    stroke: 0.12,
    maxWidth: 230,
  });
};

const drawTroopsLost = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  const y = 366;
  heading(c, copy.troopsLost, STAGE.width / 2, y);
  const kinds = UNIT_KINDS.filter((kind) => s.lost[kind] > 0);
  if (!kinds.length) {
    text(c, copy.none, STAGE.width / 2, y + 36, { size: 15, align: 'center', fill: 'rgba(255, 240, 210, 0.6)' });
    return;
  }
  kinds.forEach((kind, i) => {
    const x = STAGE.width / 2 + (i - (kinds.length - 1) / 2) * 62;
    const image = art.troops[kind][0]?.image;
    if (image) {
      const h = 46;
      const w = (h * image.width) / image.height;
      c.drawImage(image, x - w / 2 - 8, y + 66 - h, w, h);
    }
    text(c, String(s.lost[kind]), x + 18, y + 58, { size: 17, align: 'right' });
  });
};

/** The game's battle result over the dimmed battlefield: stars, bonuses, loot, the reward, losses. */
export const drawResult = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  const t = s.endTime - RESULT_REVEAL;
  if (t < 0) return;
  const { art, copy } = input;
  const v = s.view;
  const won = s.phase === 'won';
  const fade = clamp01(t / 0.35);
  c.save();
  c.fillStyle = `rgba(4, 6, 4, ${0.62 * fade})`;
  c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
  const band = c.createLinearGradient(v.left, 0, v.right, 0);
  band.addColorStop(0, 'rgba(0, 0, 0, 0)');
  band.addColorStop(0.5, `rgba(0, 0, 0, ${0.5 * fade})`);
  band.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = band;
  c.fillRect(v.left, 162, v.right - v.left, 6);
  c.globalAlpha = fade;
  rule(c, STAGE.width / 2, 168, 420, 0.35);

  const titleIn = easeOutBack(clamp01(t / 0.4));
  c.save();
  c.translate(STAGE.width / 2, 30);
  c.scale(titleIn, titleIn);
  text(c, won ? copy.victory : copy.defeat, 0, 0, { size: 42, italic: true, align: 'center', fill: titleFill(c, won), stroke: 0.12 });
  c.restore();

  const left = Math.max(v.left, -240) + 40;
  text(c, copy.damageDone, left, 24, { size: 14, italic: true, fill: LABEL_GOLD });
  text(c, `${destruction(s)}%`, left, 47, { size: 22, fill: '#ffd95a' });
  const right = Math.min(v.right, STAGE.width + 240) - 40;
  const earned = s.badges.filter((b) => b !== null).length;
  text(c, copy.medals, right, 24, { size: 14, italic: true, align: 'right', fill: LABEL_GOLD });
  drawIcon(c, art.victoryIcons, ICON.medal, right - 12, 50, 30);
  text(c, won ? `+${1 + earned * 2}` : '-5', right - 30, 48, { size: 21, align: 'right', fill: won ? GREEN : '#ff6a4a' });

  drawStars(c, s, art.victoryIcons, copy, t);
  c.globalAlpha = clamp01((t - 0.45) / 0.3);
  drawColumns(c, s, input, t);
  c.globalAlpha = clamp01((t - 0.75) / 0.3);
  drawTroopsLost(c, s, input);

  const ctaIn = clamp01((t - 1) / 0.3);
  if (ctaIn > 0) {
    c.globalAlpha = ctaIn;
    drawCta(c, copy.cta, s.time);
    c.globalAlpha = 1;
    if (t > 1.6) drawTapHint(c, { x: CTA.x + CTA.w * 0.93, y: CTA.y + CTA.h * 0.62 }, s.time, 'button');
  }
  c.restore();
};
