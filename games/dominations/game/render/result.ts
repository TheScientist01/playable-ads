import { roundRectPath } from '../../../../runtime/canvas-text';
import { drawTapHint } from '../../../../runtime/tutorial-hand';
import { REWARD_CROWNS, RESULT_REVEAL, STAGE } from '../config';
import { INTRO_SECONDS, introVisible, type Battle } from '../session';

import { CREAM, formatNumber, LABEL_GOLD, text, type RenderInput } from './art';
import { drawBadge } from './hud';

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

const drawRays = (c: CanvasRenderingContext2D, x: number, y: number, radius: number, time: number) => {
  c.save();
  c.translate(x, y);
  c.rotate(time * 0.4);
  const gradient = c.createRadialGradient(0, 0, 0, 0, 0, radius);
  gradient.addColorStop(0, 'rgba(255, 226, 140, 0.55)');
  gradient.addColorStop(1, 'rgba(255, 200, 90, 0)');
  c.fillStyle = gradient;
  for (let i = 0; i < 12; i++) {
    c.rotate((Math.PI * 2) / 12);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(radius, -radius * 0.13);
    c.lineTo(radius, radius * 0.13);
    c.closePath();
    c.fill();
  }
  c.restore();
};

const drawPanel = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  roundRectPath(c, x, y, w, h, 16);
  const fill = c.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, '#24384f');
  fill.addColorStop(1, '#131d2b');
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = '#d8b25a';
  c.stroke();
  roundRectPath(c, x + 6, y + 6, w - 12, h - 12, 11);
  c.lineWidth = 1.5;
  c.strokeStyle = 'rgba(255, 228, 160, 0.35)';
  c.stroke();
};

/** The end card is two columns: the outcome on the left, the reward and the CTA on the right. */
const LEFT = 290;
const RIGHT = 680;
export const CTA = { x: RIGHT - 150, y: 372, w: 300, h: 68 };

const drawCta = (c: CanvasRenderingContext2D, label: string, time: number) => {
  const pulse = 1 + 0.035 * Math.sin(time * 5);
  const { x, y, w, h } = CTA;
  c.save();
  c.translate(x + w / 2, y + h / 2);
  c.scale(pulse, pulse);
  roundRectPath(c, -w / 2, -h / 2 + 4, w, h, 14);
  c.fillStyle = '#1d3a0c';
  c.fill();
  const fill = c.createLinearGradient(0, -h / 2, 0, h / 2);
  fill.addColorStop(0, '#a6e05a');
  fill.addColorStop(0.5, '#62ad2b');
  fill.addColorStop(1, '#3d7f17');
  roundRectPath(c, -w / 2, -h / 2, w, h, 14);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#1f3f0b';
  c.stroke();
  roundRectPath(c, -w / 2 + 6, -h / 2 + 5, w - 12, h * 0.36, 9);
  c.fillStyle = 'rgba(255, 255, 255, 0.25)';
  c.fill();
  text(c, label, 0, 2, { size: 31, align: 'center', maxWidth: w - 30 });
  c.restore();
};

export const drawResult = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  const t = s.endTime - RESULT_REVEAL;
  if (t < 0) return;
  const v = s.view;
  const won = s.phase === 'won';
  c.save();
  c.fillStyle = `rgba(6, 8, 14, ${0.74 * clamp01(t / 0.35)})`;
  c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);

  const logo = art.logo;
  const logoIn = easeOutBack(clamp01(t / 0.5));
  if (logo) {
    const w = 300;
    const h = (w * logo.height) / logo.width;
    c.save();
    c.translate(LEFT, 24 + h / 2 - (1 - logoIn) * 60);
    c.globalAlpha = clamp01(t / 0.3);
    c.drawImage(logo, -w / 2, -h / 2, w, h);
    c.restore();
  }

  const ribbonIn = easeOutBack(clamp01((t - 0.15) / 0.45));
  c.save();
  c.translate(LEFT, 238);
  c.scale(ribbonIn, ribbonIn);
  drawRibbon(c, won ? copy.victory : copy.defeat, 0, 0, 290, 34, won ? 'red' : 'slate');
  c.restore();

  s.badges.forEach((earned, index) => {
    const appear = clamp01((t - 0.45 - index * 0.12) / 0.3);
    if (appear <= 0) return;
    drawBadge(c, LEFT + (index - 2) * 50, 304, 20, index, earned !== null, easeOutBack(appear));
  });

  const count = clamp01((t - 0.5) / 0.9);
  text(c, copy.loot, LEFT, 348, { size: 16, italic: true, align: 'center', fill: LABEL_GOLD });
  if (art.icons.gold) c.drawImage(art.icons.gold, LEFT - 150, 362, 32, 32);
  text(c, formatNumber(s.gold * count), LEFT - 112, 379, { size: 23 });
  if (art.icons.food) c.drawImage(art.icons.food, LEFT + 18, 362, 32, 32);
  text(c, formatNumber(s.food * count), LEFT + 56, 379, { size: 23 });

  const panelIn = easeOutBack(clamp01((t - 0.6) / 0.45));
  c.save();
  c.translate(RIGHT, 182);
  c.scale(panelIn, panelIn);
  drawPanel(c, -180, -128, 360, 236);
  text(c, copy.rewardTitle, 0, -98, { size: 23, align: 'center', fill: LABEL_GOLD });
  drawRays(c, 0, -14, 90, s.time);
  if (art.icons.crown) c.drawImage(art.icons.crown, -50, -64, 100, 100);
  text(c, copy.rewardItem.replace('{count}', String(REWARD_CROWNS)), 0, 70, { size: 28, align: 'center' });
  c.restore();
  text(c, copy.rewardNote, RIGHT, 342, { size: 13, italic: true, align: 'center', fill: 'rgba(255, 240, 210, 0.75)', stroke: 0.12 });

  const ctaIn = clamp01((t - 0.9) / 0.3);
  if (ctaIn > 0) {
    c.save();
    c.globalAlpha = ctaIn;
    drawCta(c, copy.cta, s.time);
    text(c, copy.tagline, STAGE.width / 2, 490, { size: 22, italic: true, align: 'center', fill: CREAM });
    c.restore();
    if (t > 1.6) drawTapHint(c, { x: CTA.x + CTA.w * 0.72, y: CTA.y + CTA.h * 0.6 }, s.time, 'button');
  }
  c.restore();
};
