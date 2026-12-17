import { roundRectPath } from '../../../../runtime/canvas-text';
import { drawTapHint } from '../../../../runtime/tutorial-hand';
import { HINT_AFTER, RAID_SETTLE, STAGE } from '../config';
import {
  AGE_UP_ARMED,
  ageButton,
  ageProgress,
  aliveRaiders,
  bandY,
  COIN_FLIGHT,
  counterIcon,
  hintPoint,
  hudBottom,
  hudTop,
  isPortrait,
  nextPlot,
  panelRect,
  plotsOpen,
  RESOURCES,
  RIPPLE_SECONDS,
  screenMiddle,
  toScreen,
  towerOn,
  type Resource,
  type Village,
} from '../session';
import { AGES, TOWER_SLOTS } from '../village-art';

import {
  clamp01,
  CREAM,
  drawArrow,
  drawGameButton,
  drawPanel,
  drawPill,
  easeOutBack,
  formatNumber,
  ftueHand,
  icon,
  PANEL_INK,
  piece,
  text,
  type RenderInput,
  type VillageArt,
} from './art';

const ICON: Record<Resource, string> = { gold: 'coin_icon', food: 'food_icon' };
const COUNTER = { width: 118, height: 26 };

const goldFill = (c: CanvasRenderingContext2D, top: number, bottom: number) => {
  const g = c.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, '#fff3c0');
  g.addColorStop(0.5, '#f1c75a');
  g.addColorStop(1, '#b8801e');
  return g;
};

/** Gold and food along the top: each in the game's dark gold-rimmed slot, led by its icon. */
export const drawCounters = (c: CanvasRenderingContext2D, s: Village, art: VillageArt) => {
  for (const kind of RESOURCES) {
    const at = counterIcon(s, kind);
    const x = at.x - 4;
    drawPill(c, art.sprites, x, at.y - COUNTER.height / 2, COUNTER.width, COUNTER.height);
    text(c, formatNumber(s.shown[kind]), x + COUNTER.width - 14, at.y + 1, { size: 16, align: 'right', fill: CREAM, stroke: 0.14 });
    icon(c, art.sprites, ICON[kind], at.x, at.y, 32);
  }
};

const AGE_BAR = { width: 232, height: 26, y: 24 };

/** The road to the next age along the top: a gold bar in the game's slot that fills as the town earns it. */
const drawAgeBar = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  if (s.age >= 2) return;
  const { art, copy } = input;
  const middle = screenMiddle(s);
  const { width, height } = AGE_BAR;
  // On an upright phone it takes a second row, under the counters.
  const y = isPortrait(s) ? hudTop(s) + 62 : AGE_BAR.y;
  const x = middle - width / 2;
  const share = ageProgress(s);
  const full = share >= 1;
  drawPill(c, art.sprites, x, y - height / 2, width, height);
  const inner = { x: x + 9, y: y - height / 2 + 5, w: width - 18, h: height - 10 };
  if (share > 0) {
    c.save();
    roundRectPath(c, inner.x, inner.y, Math.max(inner.h, inner.w * share), inner.h, inner.h / 2);
    c.clip();
    const fill = c.createLinearGradient(0, inner.y, 0, inner.y + inner.h);
    fill.addColorStop(0, full ? '#fff6b0' : '#ffe27a');
    fill.addColorStop(1, full ? '#f2a91e' : '#d98a14');
    c.fillStyle = fill;
    c.fillRect(inner.x, inner.y, inner.w, inner.h);
    c.fillStyle = 'rgba(255, 255, 255, 0.35)';
    c.fillRect(inner.x, inner.y, inner.w, inner.h * 0.4);
    c.restore();
  }
  if (full) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.35 + 0.25 * Math.sin(s.time * 8);
    // An oval glow round the bar, faded out fully inside the square it is painted in, so it shows no edge.
    const r = width * 0.6;
    c.translate(middle, y);
    c.scale(1, 0.3);
    const glow = c.createRadialGradient(0, 0, 10, 0, 0, r);
    glow.addColorStop(0, 'rgba(255, 220, 120, 0.8)');
    glow.addColorStop(1, 'rgba(255, 200, 80, 0)');
    c.fillStyle = glow;
    c.fillRect(-r, -r, r * 2, r * 2);
    c.restore();
  }
  text(c, copy.ages[s.age + 1].toUpperCase(), middle + 10, y + 1, { size: 15, align: 'center', fill: CREAM, stroke: 0.16, maxWidth: width - 50 });
  const pop = full ? 1 + 0.08 * Math.sin(s.time * 8) : 1;
  piece(c, art.sprites, 'star', x + 4, y, 40 * pop);
};

/** The game's logo in the corner while playing. */
const drawCornerLogo = (c: CanvasRenderingContext2D, s: Village, logo: HTMLImageElement | undefined) => {
  if (!logo) return;
  const size = 96;
  const right = Math.min(s.safe.right, STAGE.width + 240) - 8;
  // Bottom right; on an upright phone the prompt needs the bottom, so top right.
  const top = isPortrait(s) ? hudTop(s) - 6 : hudBottom(s) - 4 - size * 0.82;
  c.drawImage(logo, right - size, top, size, size);
};

/** The opening line over the camp, until the first tap. */
const drawHeadline = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  const leaving = s.clearingAt === null ? 0 : clamp01((s.time - s.clearingAt) / 0.35);
  if (leaving >= 1 || s.age > 0) return;
  const appear = easeOutBack(clamp01((s.time - 0.25) / 0.45));
  if (appear <= 0) return;
  const middle = screenMiddle(s);
  const y = bandY(s, 92);
  c.save();
  c.globalAlpha = 1 - leaving;
  c.translate(middle, y);
  c.scale(appear, appear);
  text(c, input.copy.headline, 0, 0, { size: 38, align: 'center', fill: goldFill(c, -20, 20), stroke: 0.12, shadow: true, maxWidth: isPortrait(s) ? 560 : 640 });
  c.restore();
};

const prompt = (s: Village, input: RenderInput) => {
  const { copy } = input;
  switch (s.scene) {
    case 'hook':
      return copy.tapForest;
    case 'clearing':
      return s.clearedAt === null ? copy.chopFaster : null;
    case 'raid':
      return plotsOpen(s) ? copy.buildTowers : null;
    default:
      return null;
  }
};

/** The parchment prompt along the bottom; it rises in with each new step. */
const drawPrompt = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  const label = prompt(s, input);
  if (!label) return;
  const r = panelRect(s);
  const from = s.scene === 'hook' ? 0.6 : s.sceneAt;
  const rise = 1 - easeOutBack(clamp01((s.time - from) / 0.35));
  c.save();
  c.translate(0, rise * 90);
  drawPanel(c, input.art.sprites, r);
  text(c, label, r.x + r.w / 2, r.y + r.h / 2 + 1, { size: 21, align: 'center', fill: PANEL_INK, stroke: 0, maxWidth: r.w - 30 });
  c.restore();
};

/** The level-up ribbon with an age's name on its band, `width` px wide, centred on (x, y). */
const drawAgeRibbon = (c: CanvasRenderingContext2D, art: VillageArt, label: string, x: number, y: number, width: number) => {
  piece(c, art.sprites, 'ribbon', x, y, width);
  // On a 480 px ribbon the text sits 36 px under the middle, on the front band's middle, and keeps
  // within 176 px so it stays clear of the curls at the band's ends.
  const k = width / 480;
  const band = y + 36 * k;
  text(c, label.toUpperCase(), x, band, { size: 36 * k, align: 'center', fill: goldFill(c, band - 18, band + 18), stroke: 0.1, maxWidth: 176 * k });
};

/**
 * The next age, there for the taking: the screen dims, the age's ribbon drops in, its Town Center
 * turns in the god rays, and the green AGE UP button pulses under the hand.
 */
const drawAgeUp = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  if (s.scene !== 'ageUp') return;
  const { art, copy } = input;
  const t = s.time - s.sceneAt;
  const v = s.view;
  const middle = screenMiddle(s);
  const next = s.age + 1;
  c.save();
  c.fillStyle = `rgba(6, 10, 4, ${0.5 * clamp01(t / 0.3)})`;
  c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
  const center = { x: middle, y: 262 };
  const pop = easeOutBack(clamp01((t - 0.1) / 0.45));
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [turn, size, alpha] of [[0.3, 520, 0.95], [-0.2, 420, 0.75]] as const) {
    c.save();
    c.globalAlpha = alpha * clamp01(t / 0.3);
    c.translate(center.x, center.y);
    c.rotate(s.time * turn);
    piece(c, art.sprites, 'godray', 0, 0, size * pop);
    c.restore();
  }
  c.restore();
  const townCenter = (next === 1 ? AGES.stone : AGES.medieval)[0];
  const bob = Math.sin(s.time * 3) * 4;
  piece(c, art.sprites, townCenter.sprite, center.x, center.y + bob, 300 * pop);
  const ribbonIn = easeOutBack(clamp01(t / 0.4));
  if (ribbonIn > 0) {
    c.save();
    c.translate(middle, bandY(s, 92));
    c.scale(ribbonIn, ribbonIn);
    drawAgeRibbon(c, art, copy.ages[next], 0, 0, 440);
    c.restore();
  }
  const r = ageButton(s);
  const buttonIn = easeOutBack(clamp01((t - 0.25) / 0.35));
  if (buttonIn > 0) {
    const pulse = buttonIn * (1 + 0.045 * Math.sin(s.time * 7));
    c.translate(r.x + r.w / 2, r.y + r.h / 2);
    c.scale(pulse, pulse);
    drawGameButton(c, art.sprites, copy.ageUp, -r.w / 2, -r.h / 2, r.w, r.h, 30);
  }
  c.restore();
};

/** As the new age dawns: a white flash, then its ribbon holds at the top and lifts away. */
const drawAgeBanner = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  if (s.ageAt === null || s.age === 0) return;
  const t = s.time - s.ageAt;
  if (t > 2.6) return;
  const v = s.view;
  if (t < 0.4) {
    c.fillStyle = `rgba(255, 252, 235, ${0.9 * (1 - t / 0.4)})`;
    c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
  }
  const leave = clamp01((t - 2) / 0.6);
  c.save();
  c.globalAlpha = 1 - leave;
  drawAgeRibbon(c, input.art, input.copy.ages[s.age], screenMiddle(s), bandY(s, 92) - leave * 30, 440);
  c.restore();
};

/** The raid's alarm: the war cry across the screen, and red at the edges while barbarians stand. */
const drawRaidAlarm = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  if (s.raidAt === null || s.age !== 1) return;
  const t = s.time - s.raidAt;
  const v = s.view;
  const threat = s.scene === 'raid' && (aliveRaiders(s).length > 0 || s.raidWonAt === null) ? 1 : 0;
  if (threat) {
    const w = v.right - v.left;
    const h = v.bottom - v.top;
    const pulse = 0.42 + 0.14 * Math.sin(s.time * 5);
    const edge = c.createRadialGradient(screenMiddle(s), (v.top + v.bottom) / 2, Math.min(w, h) * 0.32, screenMiddle(s), (v.top + v.bottom) / 2, Math.max(w, h) * 0.66);
    edge.addColorStop(0, 'rgba(200, 20, 10, 0)');
    edge.addColorStop(1, `rgba(200, 20, 10, ${pulse * clamp01(t / 0.4)})`);
    c.fillStyle = edge;
    c.fillRect(v.left, v.top, w, h);
  }
  const middle = screenMiddle(s);
  if (t < 2.2) {
    const appear = easeOutBack(clamp01(t / 0.35));
    const shake = Math.sin(t * 46) * 5 * (1 - clamp01(t / 0.7));
    c.save();
    c.globalAlpha = 1 - clamp01((t - 1.8) / 0.4);
    c.translate(middle + shake, bandY(s, 150));
    c.scale(appear, appear);
    // The war cry on the game's red war banner (the marketing team's alliancebanner), in gold.
    piece(c, input.art.sprites, 'war_banner', 0, 4, 540);
    text(c, input.copy.raid, 0, 6, { size: 38, align: 'center', fill: goldFill(c, -14, 26), stroke: 0.12, shadow: true, maxWidth: 420 });
    c.restore();
  }
  if (s.raidWonAt !== null && s.scene === 'raid') {
    const since = s.time - s.raidWonAt;
    const appear = easeOutBack(clamp01(since / 0.35));
    c.save();
    c.globalAlpha = 1 - clamp01((since - RAID_SETTLE + 0.25) / 0.25);
    c.translate(middle, bandY(s, 150));
    c.scale(appear, appear);
    text(c, input.copy.saved, 0, 0, { size: 46, align: 'center', fill: goldFill(c, -22, 22), stroke: 0.12, shadow: true, maxWidth: isPortrait(s) ? 560 : 640 });
    c.restore();
  }
};

/** The yellow tutorial arrow bobbing over each empty plot, the next one larger. */
const drawPlotArrows = (c: CanvasRenderingContext2D, s: Village, sheet: HTMLImageElement | undefined) => {
  if (!plotsOpen(s)) return;
  const next = nextPlot(s);
  TOWER_SLOTS.forEach((slot, i) => {
    if (i >= 3 || towerOn(s, i)) return;
    const at = toScreen(s, slot);
    const size = i === next ? 50 : 38;
    drawArrow(c, sheet, at.x, at.y - 34 + Math.sin(s.time * 7 + i) * 6, 'down', size);
  });
};

/** The ring each tap leaves, so every tap answers. */
const drawRipples = (c: CanvasRenderingContext2D, s: Village) => {
  for (const r of s.ripples) {
    const t = (s.time - r.at) / RIPPLE_SECONDS;
    c.save();
    c.globalAlpha = 1 - t;
    c.lineWidth = 4 * (1 - t) + 1;
    c.strokeStyle = '#fff6d0';
    c.beginPath();
    c.arc(r.x, r.y, 10 + 34 * t, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
};

/** Loot arcs from where it was won into its counter. */
const drawCoins = (c: CanvasRenderingContext2D, s: Village, art: VillageArt) => {
  for (const coin of s.coins) {
    const age = coin.age - coin.delay;
    if (age < 0) continue;
    const t = Math.min(1, age / COIN_FLIGHT);
    const ease = t * t * (3 - 2 * t);
    const goal = counterIcon(s, coin.kind);
    const x = coin.x + (goal.x - coin.x) * ease;
    const y = coin.y + (goal.y - coin.y) * ease - 60 * Math.sin(Math.PI * t);
    icon(c, art.sprites, ICON[coin.kind], x, y, 26 - 8 * t);
  }
};

const drawHint = (c: CanvasRenderingContext2D, s: Village, art: VillageArt) => {
  if (s.idle < (s.scene === 'hook' ? HINT_AFTER.hook : HINT_AFTER.other)) return;
  if (s.scene === 'ageUp' && s.time - s.sceneAt < AGE_UP_ARMED + 0.3) return;
  const at = hintPoint(s);
  if (at) drawTapHint(c, at, s.time, s.scene === 'ageUp' ? 'button' : 'standard', ftueHand(art.sprites));
};

export const drawHud = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  drawRaidAlarm(c, s, input);
  drawPlotArrows(c, s, input.art.sprites);
  drawCornerLogo(c, s, input.art.logo);
  drawHeadline(c, s, input);
  drawPrompt(c, s, input);
  drawAgeUp(c, s, input);
  drawAgeBanner(c, s, input);
  drawCounters(c, s, input.art);
  drawAgeBar(c, s, input);
  drawCoins(c, s, input.art);
  drawRipples(c, s);
  drawHint(c, s, input.art);
};
