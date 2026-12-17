import { drawTapHint } from '../../../../runtime/tutorial-hand';
import { AGES, FALLEN_HOLD, HINT_AFTER } from '../config';
import {
  armyReach,
  ask,
  bandY,
  COIN_FLIGHT,
  counterIcon,
  hudBottom,
  hudRight,
  hudTop,
  isPortrait,
  panelRect,
  RESOURCES,
  RIPPLE_SECONDS,
  screenMiddle,
  toScreen,
  type Resource,
  type Run,
  type Squad,
} from '../session';

import {
  clamp01,
  CREAM,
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
  type AgesArt,
  type RenderInput,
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

export const drawCounters = (c: CanvasRenderingContext2D, s: Run, art: AgesArt) => {
  RESOURCES.forEach((kind, slot) => {
    const at = counterIcon(s, slot);
    drawPill(c, art.sprites, at.x - 4, at.y - COUNTER.height / 2, COUNTER.width, COUNTER.height);
    text(c, formatNumber(s.shown[kind]), at.x - 4 + COUNTER.width - 14, at.y + 1, { size: 16, align: 'right', fill: CREAM, stroke: 0.14 });
    icon(c, art.sprites, ICON[kind], at.x, at.y, 32);
  });
};

/**
 * The ages the army has to pass, as a row of medallion dots under the counters (or beside them on a
 * wide screen): the reached ones lit, the current one with its name.
 */
const drawAgeTrack = (c: CanvasRenderingContext2D, s: Run, input: RenderInput) => {
  const { copy, art } = input;
  const portrait = isPortrait(s);
  const x0 = portrait ? counterIcon(s, 0).x - 4 : counterIcon(s, 2).x + 6;
  const y = portrait ? counterIcon(s, 0).y + 38 : counterIcon(s, 0).y;
  const gap = 30;
  const w = gap * (AGES.length - 1) + 28 + 130;
  drawPill(c, art.sprites, x0 - 4, y - 13, w, 26);
  AGES.forEach((_, i) => {
    const x = x0 + 14 + i * gap;
    const lit = i <= s.army.age;
    const flash = i === s.army.age ? clamp01(1 - (s.time - s.army.ageAt) / 0.8) : 0;
    c.beginPath();
    c.arc(x, y, 8 + flash * 5, 0, Math.PI * 2);
    c.fillStyle = lit ? '#f6c548' : 'rgba(255, 255, 255, 0.18)';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = lit ? '#fff3c0' : 'rgba(255, 255, 255, 0.35)';
    c.stroke();
    if (i < AGES.length - 1) {
      c.fillStyle = i < s.army.age ? '#f6c548' : 'rgba(255, 255, 255, 0.25)';
      c.fillRect(x + 9, y - 1.5, gap - 18, 3);
    }
  });
  text(c, copy.ages[s.army.age], x0 + 14 + (AGES.length - 1) * gap + 20, y + 1, { size: 15, fill: '#ffe9a6', stroke: 0.14, maxWidth: 124 });
};

/** A count badge over a crowd: blue for the army, red for the horde. */
const badge = (c: CanvasRenderingContext2D, x: number, y: number, value: number, enemy: boolean, pop = 1) => {
  const label = formatNumber(value);
  c.save();
  c.translate(x, y);
  c.scale(pop, pop);
  c.font = `22px DomiSerif, Georgia, serif`;
  const w = Math.max(46, c.measureText(label).width + 26);
  const h = 30;
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, h / 2);
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, enemy ? '#e2483a' : '#4f8ff0');
  g.addColorStop(1, enemy ? '#8e1a12' : '#1d4fb0');
  c.fillStyle = g;
  c.shadowColor = 'rgba(0, 0, 0, 0.5)';
  c.shadowBlur = 6;
  c.shadowOffsetY = 2;
  c.fill();
  c.shadowColor = 'transparent';
  c.lineWidth = 2.5;
  c.strokeStyle = '#f7dd92';
  c.stroke();
  // A little point under it, toward the crowd.
  c.beginPath();
  c.moveTo(-7, h / 2 - 1);
  c.lineTo(0, h / 2 + 8);
  c.lineTo(7, h / 2 - 1);
  c.closePath();
  c.fillStyle = enemy ? '#8e1a12' : '#1d4fb0';
  c.fill();
  c.restore();
  text(c, label, x, y + 1, { size: 21 * pop, align: 'center', fill: '#ffffff', stroke: 0.14 });
};

const drawBadges = (c: CanvasRenderingContext2D, s: Run) => {
  if (s.army.count > 0) {
    const top = toScreen(s, { x: s.army.x, y: s.army.y - armyReach(s) - (s.army.age === AGES.length - 1 ? 80 : 54) });
    const bump = Math.max(0, 1 - (s.time - lastChange(s)) / 0.35);
    badge(c, top.x, top.y, s.army.count, false, 1 + 0.25 * bump);
  }
  const squads: Squad[] = [...s.squads, s.fortress.defenders];
  for (const q of squads) {
    if (q.beatenAt !== null || q.count <= 0) continue;
    const top = toScreen(s, { x: q.cx, y: q.y - SQUAD_TOP(q) });
    if (top.y < s.view.top - 40 || top.y > s.view.bottom) continue;
    badge(c, top.x, top.y, Math.round(q.count), true);
  }
};
const SQUAD_TOP = (q: Squad) => 23 * Math.sqrt(q.enemies.length) * 0.6 + 60;
const lastChange = (s: Run) => Math.max(s.army.ageAt, ...s.rows.map((r) => r.passedAt ?? -10));

const drawCornerLogo = (c: CanvasRenderingContext2D, s: Run, logo: HTMLImageElement | undefined) => {
  if (!logo) return;
  const size = isPortrait(s) ? 84 : 96;
  const right = hudRight(s) + 2;
  const top = isPortrait(s) ? hudTop(s) - 4 : hudBottom(s) - 4 - size * 0.82;
  c.drawImage(logo, right - size, top, size, size);
};

/** A call-out on the red war banner, shaking in and fading. */
const banner = (c: CanvasRenderingContext2D, s: Run, art: AgesArt, label: string, since: number, hold: number, size: number, sub?: string) => {
  if (since < 0 || since > hold) return;
  const appear = easeOutBack(clamp01(since / 0.35));
  const shake = Math.sin(since * 46) * 5 * (1 - clamp01(since / 0.7));
  const width = isPortrait(s) ? 520 : 560;
  c.save();
  c.globalAlpha = 1 - clamp01((since - hold + 0.4) / 0.4);
  c.translate(screenMiddle(s) + shake, bandY(s));
  c.scale(appear, appear);
  piece(c, art.sprites, 'war_banner', 0, 4, width);
  text(c, label, 0, sub ? -6 : 6, { size, align: 'center', fill: goldFill(c, -14, 26), stroke: 0.12, shadow: true, maxWidth: width * 0.78 });
  if (sub) text(c, sub, 0, 32, { size: 18, italic: true, align: 'center', fill: '#fff2d8', stroke: 0.12, maxWidth: width * 0.7 });
  c.restore();
};

/** The new age's name on the green ribbon, over the god rays round the army. */
const drawAgeBanner = (c: CanvasRenderingContext2D, s: Run, input: RenderInput) => {
  const since = s.time - s.army.ageAt;
  if (since < 0 || since > 1.8) return;
  const { art, copy } = input;
  const appear = easeOutBack(clamp01(since / 0.35));
  c.save();
  c.globalAlpha = 1 - clamp01((since - 1.4) / 0.4);
  c.translate(screenMiddle(s), bandY(s) + 10);
  c.scale(appear, appear);
  piece(c, art.sprites, 'ribbon', 0, 0, isPortrait(s) ? 500 : 520);
  text(c, `${copy.ages[s.army.age].toUpperCase()}!`, 0, 36, { size: 30, align: 'center', fill: goldFill(c, 16, 56), stroke: 0.1, maxWidth: 230 });
  c.restore();
};

const drawCallouts = (c: CanvasRenderingContext2D, s: Run, input: RenderInput) => {
  const { art, copy } = input;
  if (s.retries === 0) banner(c, s, art, copy.lead, s.time - 0.15, 2.4, 30);
  drawAgeBanner(c, s, input);
  if (s.fallenAt !== null) banner(c, s, art, copy.fallen, s.time - s.fallenAt, FALLEN_HOLD + 0.2, 34, copy.retry);
  if (s.conqueredAt !== null) {
    const since = s.time - s.conqueredAt;
    const appear = easeOutBack(clamp01(since / 0.35));
    c.save();
    c.translate(screenMiddle(s), bandY(s));
    c.scale(appear, appear);
    text(c, copy.conquered, 0, 0, { size: 46, align: 'center', fill: goldFill(c, -22, 22), stroke: 0.12, shadow: true, maxWidth: isPortrait(s) ? 540 : 640 });
    c.restore();
  }
};

/** The big air strike button over the bottom of the screen; the whole screen takes the tap. */
export const strikeButton = (s: Run) => {
  const w = 250;
  const h = 56;
  return { x: screenMiddle(s) - w / 2, y: hudBottom(s) - h - 110, w, h };
};

const drawPrompt = (c: CanvasRenderingContext2D, s: Run, input: RenderInput) => {
  const want = ask(s);
  const { copy, art } = input;
  if (want === 'strike') {
    const since = s.time - (s.strikeAt ?? s.time);
    const r = strikeButton(s);
    const pulse = 1 + 0.05 * Math.sin(s.time * 7);
    const appear = easeOutBack(clamp01(since / 0.35));
    c.save();
    c.translate(r.x + r.w / 2, r.y + r.h / 2);
    c.scale(appear * pulse, appear * pulse);
    drawGameButton(c, art.sprites, copy.strikeButton, -r.w / 2, -r.h / 2, r.w, r.h, 28);
    c.restore();
    if (since > 0.5) drawTapHint(c, { x: r.x + r.w * 0.8, y: r.y + r.h * 0.6 }, s.time, 'button', ftueHand(art.sprites));
  }
  if (want === 'steer' && s.steered && s.rows.some((row) => row.passedAt !== null)) return;
  const label = want === 'strike' ? copy.strike : want === 'steer' ? copy.steer : null;
  if (!label) return;
  const r = panelRect(s);
  const rise = 1 - easeOutBack(clamp01((s.time - (want === 'strike' ? (s.strikeAt ?? 0) : 0.6)) / 0.35));
  c.save();
  c.translate(0, rise * 110);
  drawPanel(c, art.sprites, r);
  text(c, label, r.x + r.w / 2, r.y + r.h / 2 + 1, { size: 21, align: 'center', fill: PANEL_INK, stroke: 0, maxWidth: r.w - 30 });
  c.restore();
};

/** The swipe hint: the hand presses under the army and slides from one gate to the other and back. */
const drawSwipe = (c: CanvasRenderingContext2D, s: Run, art: AgesArt) => {
  if (s.press || ask(s) !== 'steer' || s.idle < HINT_AFTER || (s.steered && s.idle < 3)) return;
  const army = toScreen(s, { x: 0, y: s.army.y + 60 });
  const span = 120 * s.camera.zoom;
  const phase = (s.time % 1.6) / 1.6;
  const x = army.x + Math.sin(phase * Math.PI * 2) * span;
  c.save();
  c.globalAlpha = 0.9 * clamp01((s.idle - HINT_AFTER) / 0.3);
  // The track the finger slides along, with arrowheads at either end.
  c.strokeStyle = 'rgba(255, 246, 200, 0.7)';
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.setLineDash([10, 10]);
  c.beginPath();
  c.moveTo(army.x - span, army.y);
  c.lineTo(army.x + span, army.y);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = 'rgba(255, 246, 200, 0.85)';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(army.x + side * (span + 16), army.y);
    c.lineTo(army.x + side * span, army.y - 10);
    c.lineTo(army.x + side * span, army.y + 10);
    c.closePath();
    c.fill();
  }
  c.translate(x, army.y);
  ftueHand(art.sprites)(c);
  c.restore();
};

const drawRipples = (c: CanvasRenderingContext2D, s: Run) => {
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

const drawCoins = (c: CanvasRenderingContext2D, s: Run, art: AgesArt) => {
  for (const coin of s.coins) {
    const age = coin.age - coin.delay;
    if (age < 0) continue;
    const t = Math.min(1, age / COIN_FLIGHT);
    const ease = t * t * (3 - 2 * t);
    const goal = counterIcon(s, RESOURCES.indexOf(coin.kind));
    const x = coin.x + (goal.x - coin.x) * ease;
    const y = coin.y + (goal.y - coin.y) * ease - 60 * Math.sin(Math.PI * t);
    icon(c, art.sprites, ICON[coin.kind], x, y, 26 - 8 * t);
  }
};

/** A white flash over the whole screen as the bombs hit the keep. */
const drawFlash = (c: CanvasRenderingContext2D, s: Run) => {
  if (s.fortress.brokenAt === null) return;
  const since = s.time - s.fortress.brokenAt;
  if (since > 0.3) return;
  c.save();
  c.fillStyle = `rgba(255, 244, 220, ${0.45 * (1 - since / 0.3)})`;
  c.fillRect(s.view.left, s.view.top, s.view.right - s.view.left, s.view.bottom - s.view.top);
  c.restore();
};

export const drawHud = (c: CanvasRenderingContext2D, s: Run, input: RenderInput) => {
  drawFlash(c, s);
  drawBadges(c, s);
  drawCornerLogo(c, s, input.art.logo);
  drawCallouts(c, s, input);
  drawPrompt(c, s, input);
  drawCounters(c, s, input.art);
  drawAgeTrack(c, s, input);
  drawCoins(c, s, input.art);
  drawRipples(c, s);
  drawSwipe(c, s, input.art);
};
