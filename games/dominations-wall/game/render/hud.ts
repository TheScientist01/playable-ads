import { drawTapHint } from '../../../../runtime/tutorial-hand';
import { HINT_AFTER, SAVED_HOLD, STAGE, WALL } from '../config';
import {
  aliveRaiders,
  ask,
  autoPen,
  bandY,
  breachPoint,
  COIN_FLIGHT,
  counterIcon,
  hintPoint,
  hudBottom,
  hudTop,
  IDEAL,
  isPortrait,
  panelRect,
  RESOURCES,
  RIPPLE_SECONDS,
  screenMiddle,
  toScreen,
  type Battle,
  type Resource,
} from '../session';
import { WALL_SPRITES } from '../wall-art';

import {
  clamp01,
  CREAM,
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
  type WallArt,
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

/** Gold and food along the top, each in the game's dark gold-rimmed slot, then the stone left for the wall. */
export const drawCounters = (c: CanvasRenderingContext2D, s: Battle, art: WallArt, stoneLabel?: string) => {
  RESOURCES.forEach((kind, slot) => {
    const at = counterIcon(s, slot);
    drawPill(c, art.sprites, at.x - 4, at.y - COUNTER.height / 2, COUNTER.width, COUNTER.height);
    text(c, formatNumber(s.shown[kind]), at.x - 4 + COUNTER.width - 14, at.y + 1, { size: 16, align: 'right', fill: CREAM, stroke: 0.14 });
    icon(c, art.sprites, ICON[kind], at.x, at.y, 32);
  });
  if (!stoneLabel || s.scene === 'victory') return;
  const at = counterIcon(s, 2);
  // The stone runs low in red; it flashes as the finger spends it.
  const left = s.stone - s.ghosts.length;
  const spending = s.ghosts.length > 0;
  drawPill(c, art.sprites, at.x - 4, at.y - COUNTER.height / 2, COUNTER.width, COUNTER.height);
  text(c, String(left), at.x - 4 + COUNTER.width - 14, at.y + 1, {
    size: 16,
    align: 'right',
    fill: left <= 3 ? '#ff8a6a' : spending ? '#fff2a0' : CREAM,
    stroke: 0.14,
  });
  text(c, stoneLabel, at.x + 18, at.y + 1, { size: 12, fill: '#e9d9b0', stroke: 0.14 });
  piece(c, art.sprites, WALL_SPRITES.post, at.x, at.y - 2, 22);
};

/** The game's logo in a corner while playing: top right on an upright phone, bottom right on a wide screen. */
const drawCornerLogo = (c: CanvasRenderingContext2D, s: Battle, logo: HTMLImageElement | undefined) => {
  if (!logo) return;
  const size = isPortrait(s) ? 84 : 96;
  const right = Math.min(s.safe.right, STAGE.width + 240) - 8;
  const top = isPortrait(s) ? hudTop(s) - 4 : hudBottom(s) - 4 - size * 0.82;
  c.drawImage(logo, right - size, top, size, size);
};

/** Red at the screen's edges while the horde is coming or loose. */
const drawThreat = (c: CanvasRenderingContext2D, s: Battle) => {
  if (s.scene !== 'hook' && s.scene !== 'battle') return;
  const v = s.view;
  const w = v.right - v.left;
  const h = v.bottom - v.top;
  const loose = aliveRaiders(s).some((r) => r.state === 'town');
  const strength = (s.scene === 'hook' ? 0.28 : 0.36) + (loose ? 0.22 : 0) + 0.1 * Math.sin(s.time * (loose ? 9 : 4));
  const cx = screenMiddle(s);
  const cy = (v.top + v.bottom) / 2;
  const edge = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.34, cx, cy, Math.max(w, h) * 0.68);
  edge.addColorStop(0, 'rgba(200, 20, 10, 0)');
  edge.addColorStop(1, `rgba(200, 20, 10, ${strength * clamp01(s.time / 0.5)})`);
  c.fillStyle = edge;
  c.fillRect(v.left, v.top, w, h);
};

/** A big call-out on the game's red war banner (the marketing team's alliancebanner), shaking in. */
const banner = (c: CanvasRenderingContext2D, s: Battle, art: WallArt, label: string, since: number, hold: number, size: number) => {
  if (since < 0 || since > hold) return;
  const appear = easeOutBack(clamp01(since / 0.35));
  const shake = Math.sin(since * 46) * 5 * (1 - clamp01(since / 0.7));
  const width = isPortrait(s) ? 500 : 540;
  c.save();
  c.globalAlpha = 1 - clamp01((since - hold + 0.4) / 0.4);
  c.translate(screenMiddle(s) + shake, bandY(s));
  c.scale(appear, appear);
  piece(c, art.sprites, 'war_banner', 0, 4, width);
  text(c, label, 0, 6, { size, align: 'center', fill: goldFill(c, -14, 26), stroke: 0.12, shadow: true, maxWidth: width * 0.78 });
  c.restore();
};

const drawCallouts = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  const { art, copy } = input;
  banner(c, s, art, copy.horde, s.time - 0.2, s.strokes ? Math.min(2.6, s.time - 0.2) : 2.6, 36);
  if (s.chargedAt !== null) banner(c, s, art, copy.charge, s.time - s.chargedAt, 1.3, 46);
  if (s.savedAt !== null) {
    const since = s.time - s.savedAt;
    const appear = easeOutBack(clamp01(since / 0.35));
    c.save();
    c.globalAlpha = 1 - clamp01((since - SAVED_HOLD + 0.3) / 0.3);
    c.translate(screenMiddle(s), bandY(s));
    c.scale(appear, appear);
    text(c, copy.saved, 0, 0, { size: 52, align: 'center', fill: goldFill(c, -24, 24), stroke: 0.12, shadow: true, maxWidth: isPortrait(s) ? 540 : 640 });
    c.restore();
  }
};

/** The parchment prompt along the bottom; it rises in with each new ask. */
const drawPrompt = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  const want = ask(s);
  if (!want) return;
  const { copy } = input;
  const label = want === 'draw' ? copy.draw : want === 'patch' ? copy.patch : copy.volley;
  const r = panelRect(s);
  const from = s.scene === 'hook' ? 0.8 : s.sceneAt + 1;
  const rise = 1 - easeOutBack(clamp01((s.time - from) / 0.35));
  c.save();
  c.translate(0, rise * 110);
  drawPanel(c, input.art.sprites, r);
  text(c, label, r.x + r.w / 2, r.y + r.h / 2 + 1, { size: 21, align: 'center', fill: PANEL_INK, stroke: 0, maxWidth: r.w - 30 });
  c.restore();
};

/** The ring each tap leaves, so every tap answers. */
const drawRipples = (c: CanvasRenderingContext2D, s: Battle) => {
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
const drawCoins = (c: CanvasRenderingContext2D, s: Battle, art: WallArt) => {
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

/** The game's hand, its fingertip on (x, y), pressed down a little while it draws. */
const hand = (c: CanvasRenderingContext2D, art: WallArt, x: number, y: number, pressed: boolean, alpha = 1) => {
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  const k = pressed ? 0.92 : 1;
  c.scale(k, k);
  ftueHand(art.sprites)(c);
  c.restore();
};

/**
 * The drawing hint: the hand presses at one end of the line across the pass and sweeps to the other,
 * a trail of light behind its finger, then lifts and goes round again.
 */
const drawSweep = (c: CanvasRenderingContext2D, s: Battle, art: WallArt, from: { x: number; y: number }, to: { x: number; y: number }) => {
  const cycle = (s.time % 2.2) / 2.2;
  const press = cycle < 0.15 ? cycle / 0.15 : 1;
  const move = clamp01((cycle - 0.15) / 0.6);
  const e = move * move * (3 - 2 * move);
  const lift = clamp01((cycle - 0.8) / 0.2);
  const x = from.x + (to.x - from.x) * e;
  const y = from.y + (to.y - from.y) * e;
  if (move > 0 && lift < 1) {
    c.save();
    c.globalAlpha = 1 - lift;
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255, 246, 190, 0.85)';
    c.shadowColor = 'rgba(255, 230, 120, 0.9)';
    c.shadowBlur = 12;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(from.x, from.y);
    c.lineTo(x, y);
    c.stroke();
    c.restore();
  }
  hand(c, art, x, y - lift * 30 + (1 - press) * -18, press >= 1 && lift === 0, (cycle < 0.08 ? cycle / 0.08 : 1) * (1 - lift));
};

const drawHint = (c: CanvasRenderingContext2D, s: Battle, art: WallArt) => {
  if (s.press) return;
  const want = ask(s);
  if (s.scene === 'hook' && s.autoDrawAt !== null) {
    const pen = toScreen(s, autoPen(s));
    hand(c, art, pen.x, pen.y, true);
    return;
  }
  if (want === 'draw' && s.idle >= HINT_AFTER.draw) {
    drawSweep(c, s, art, toScreen(s, IDEAL.from), toScreen(s, IDEAL.to));
    return;
  }
  if (want === 'patch' && s.idle >= HINT_AFTER.volley) {
    const at = breachPoint(s);
    if (at) {
      const span = 46 * s.camera.zoom;
      drawSweep(c, s, art, { x: at.x - span, y: at.y }, { x: at.x + span, y: at.y });
      return;
    }
  }
  if (want === 'volley' && s.idle >= HINT_AFTER.volley) {
    const at = hintPoint(s);
    if (at) drawTapHint(c, at, s.time, 'standard', ftueHand(art.sprites));
  }
};

export const drawHud = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  drawThreat(c, s);
  drawCornerLogo(c, s, input.art.logo);
  drawCallouts(c, s, input);
  drawPrompt(c, s, input);
  drawCounters(c, s, input.art, input.copy.stone);
  drawCoins(c, s, input.art);
  drawRipples(c, s);
  drawHint(c, s, input.art);
};

export { WALL };
