import {
  drawOutlinedText,
  roundRectPath,
} from '../../../../runtime/canvas-text';
import { clamp01 } from '../../../../runtime/easing';

import { HUD, TIMING } from '../config';
import { COLORS, FONT_FAMILY, FONT_WEIGHT, OUTLINE } from './theme';

import type { GameState } from '../types';

const SECONDS_PER_MINUTE = 60;
const CLOCK_TEXT = 22;
const PILL_TEXT = 22;
const BAR_TEXT = 19;
const COMBO_TEXT = 15;
const STAR_POINTS = 5;
const BELL_RADIUS = 11;
const FACE_RATIO = 0.76;
const RING_WIDTH = 7;
const CLOCK_TICKS = 12;

const text = {
  fontFamily: FONT_FAMILY,
  weight: FONT_WEIGHT,
} as const;

export const formatClock = (seconds: number) => {
  const whole = Math.ceil(seconds);
  const rest = whole % SECONDS_PER_MINUTE;
  return `${Math.floor(whole / SECONDS_PER_MINUTE)}:${String(rest).padStart(2, '0')}`;
};

/** The round gold coin with a star, used on the bar and in coin flights. */
export const drawCoin = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
) => {
  const coin = context.createLinearGradient(0, y - radius, 0, y + radius);
  coin.addColorStop(0, COLORS.coinLight);
  coin.addColorStop(1, COLORS.coinDark);
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = coin;
  context.fill();
  context.lineWidth = radius * 0.16;
  context.strokeStyle = COLORS.coinRim;
  context.stroke();
  starPath(context, x, y, radius * 0.5);
  context.fillStyle = COLORS.coinLight;
  context.fill();
};

export const starPath = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
) => {
  context.beginPath();
  for (let point = 0; point < STAR_POINTS * 2; point += 1) {
    const radius = point % 2 === 0 ? outer : outer * 0.48;
    const angle = (point * Math.PI) / STAR_POINTS - Math.PI / 2;
    context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  context.closePath();
};

/** The yellow alarm clock: bells, a green ring that empties as time runs out, the time inside. */
const drawClock = (context: CanvasRenderingContext2D, state: GameState) => {
  const { x, y, radius } = HUD.clock;
  [-1, 1].forEach((side) => {
    context.beginPath();
    context.arc(
      x + side * radius * 0.72,
      y - radius * 0.78,
      BELL_RADIUS,
      0,
      Math.PI * 2,
    );
    context.fillStyle = COLORS.clockBody;
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = COLORS.clockEdge;
    context.stroke();
  });
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = COLORS.clockBody;
  context.fill();
  context.lineWidth = 4;
  context.strokeStyle = COLORS.clockEdge;
  context.stroke();

  context.beginPath();
  context.ellipse(
    x - radius * 0.32,
    y - radius * 0.5,
    radius * 0.34,
    radius * 0.16,
    -0.5,
    0,
    Math.PI * 2,
  );
  context.fillStyle = 'rgba(255, 255, 255, 0.5)';
  context.fill();

  const face = radius * FACE_RATIO;
  context.beginPath();
  context.arc(x, y, face, 0, Math.PI * 2);
  context.fillStyle = COLORS.clockFace;
  context.fill();
  context.lineWidth = RING_WIDTH;
  context.strokeStyle = COLORS.clockTrack;
  context.stroke();
  const share = clamp01(state.timeLeft / state.options.roundSeconds);
  context.beginPath();
  context.arc(x, y, face, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
  context.strokeStyle = COLORS.clockRing;
  context.lineCap = 'round';
  context.stroke();
  context.lineCap = 'butt';

  context.strokeStyle = COLORS.clockEdge;
  context.lineWidth = 1.5;
  for (let tick = 0; tick < CLOCK_TICKS; tick += 1) {
    const angle = (tick / CLOCK_TICKS) * Math.PI * 2;
    context.beginPath();
    context.moveTo(
      x + Math.cos(angle) * (face - 9),
      y + Math.sin(angle) * (face - 9),
    );
    context.lineTo(
      x + Math.cos(angle) * (face - 5),
      y + Math.sin(angle) * (face - 5),
    );
    context.stroke();
  }

  drawOutlinedText(context, formatClock(state.timeLeft), {
    ...text,
    x,
    y: y + 1,
    size: CLOCK_TEXT,
    fill: COLORS.ink,
    stroke: COLORS.clockFace,
    strokeWidth: OUTLINE.thin,
  });
};

const drawSmiley = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
) => {
  context.beginPath();
  context.arc(x, y, 12, 0, Math.PI * 2);
  context.fillStyle = COLORS.coinLight;
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = COLORS.clockEdge;
  context.stroke();
  context.fillStyle = COLORS.ink;
  [-4, 4].forEach((offset) => {
    context.beginPath();
    context.arc(x + offset, y - 3, 1.8, 0, Math.PI * 2);
    context.fill();
  });
  context.beginPath();
  context.arc(x, y + 1, 5, 0.15 * Math.PI, 0.85 * Math.PI);
  context.lineWidth = 2;
  context.strokeStyle = COLORS.ink;
  context.stroke();
};

const FAIRY_SIZE = 34;

const drawPillIcon = (
  context: CanvasRenderingContext2D,
  left: number,
  centerY: number,
  fairy: HTMLImageElement | undefined,
) => {
  if (!fairy) {
    drawSmiley(context, left + 24, centerY);
    return;
  }
  context.drawImage(
    fairy,
    left + 6,
    centerY - FAIRY_SIZE / 2 - 2,
    FAIRY_SIZE,
    FAIRY_SIZE,
  );
};

/** Cream pill with the number of happy customers, behind the game's little yellow fairy. */
const drawServedPill = (
  context: CanvasRenderingContext2D,
  state: GameState,
  fairy: HTMLImageElement | undefined,
) => {
  const pill = HUD.served;
  roundRectPath(
    context,
    pill.x,
    pill.y,
    pill.width,
    pill.height,
    pill.height / 2,
  );
  context.fillStyle = COLORS.cream;
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = COLORS.creamEdge;
  context.stroke();
  drawPillIcon(context, pill.x, pill.y + pill.height / 2, fairy);
  const progress = state.options.isAd
    ? `${state.servedCount}/${state.goal}`
    : `${state.servedCount}`;
  drawOutlinedText(context, progress, {
    ...text,
    x: pill.x + 46,
    y: pill.y + pill.height / 2 + 1,
    size: PILL_TEXT,
    fill: COLORS.brown,
    stroke: COLORS.cream,
    strokeWidth: 2,
    align: 'left',
  });
};

const drawAdScore = (context: CanvasRenderingContext2D, state: GameState) => {
  const { x, y, radius } = HUD.coinIcon;
  drawCoin(context, x, y, radius);
  drawOutlinedText(context, `${state.coins}`, {
    ...text,
    x: x + 60,
    y,
    size: PILL_TEXT,
    fill: COLORS.brown,
    stroke: COLORS.cream,
    strokeWidth: 2,
  });
  // The goal stars sit inside the right end of the bar, evenly spaced, whatever the goal.
  const barRight = HUD.coinBar.x + HUD.coinBar.width;
  const starRadius = HUD.coinBar.height / 2 - 4;
  const spacing = starRadius * 2 + 6;
  for (let i = 0; i < state.goal; i += 1) {
    const isEarned = i < state.servedCount;
    const pop =
      i === state.servedCount - 1
        ? Math.sin(Math.PI * clamp01(state.sinceLastServed / 0.45))
        : 0;
    const starX = barRight - 10 - starRadius - (state.goal - 1 - i) * spacing;
    const size = starRadius + pop * 6;
    starPath(context, starX, y + 1.5, size);
    context.fillStyle = 'rgba(120, 70, 20, 0.25)';
    context.fill();
    const fill = context.createLinearGradient(0, y - size, 0, y + size);
    fill.addColorStop(0, isEarned ? COLORS.coinLight : '#f6e7c4');
    fill.addColorStop(1, isEarned ? COLORS.coinDark : COLORS.starMuted);
    starPath(context, starX, y, size);
    context.fillStyle = fill;
    context.fill();
    context.strokeStyle = isEarned ? COLORS.coinRim : COLORS.creamEdge;
    context.lineWidth = 2;
    context.stroke();
  }
};

/** Coin icon, blue goal bar "coins/goal", the goal star, and the combo meter under it. */
const drawCoinBar = (context: CanvasRenderingContext2D, state: GameState) => {
  const bar = HUD.coinBar;
  roundRectPath(context, bar.x, bar.y, bar.width, bar.height, bar.height / 2);
  context.fillStyle = COLORS.cream;
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = COLORS.creamEdge;
  context.stroke();

  if (state.options.isAd) {
    drawAdScore(context, state);
    return;
  }

  const inset = 5;
  const trackX = bar.x + inset + 18;
  const trackWidth = bar.width - inset * 2 - 18 - 18;
  const trackHeight = bar.height - inset * 2;
  roundRectPath(
    context,
    trackX,
    bar.y + inset,
    trackWidth,
    trackHeight,
    trackHeight / 2,
  );
  context.fillStyle = COLORS.coinBarTrack;
  context.fill();
  const share = clamp01(state.coins / state.goal);
  if (share > 0) {
    const fill = context.createLinearGradient(0, bar.y, 0, bar.y + bar.height);
    fill.addColorStop(0, COLORS.coinBarLight);
    fill.addColorStop(1, COLORS.coinBarDark);
    roundRectPath(
      context,
      trackX,
      bar.y + inset,
      Math.max(trackHeight, trackWidth * share),
      trackHeight,
      trackHeight / 2,
    );
    context.fillStyle = fill;
    context.fill();
  }
  roundRectPath(
    context,
    trackX + 4,
    bar.y + inset + 2,
    trackWidth - 8,
    trackHeight * 0.38,
    trackHeight * 0.19,
  );
  context.fillStyle = 'rgba(255, 255, 255, 0.35)';
  context.fill();
  drawOutlinedText(context, `${state.coins}/${state.goal}`, {
    ...text,
    x: trackX + trackWidth / 2,
    y: bar.y + bar.height / 2 + 1,
    size: BAR_TEXT,
    fill: COLORS.white,
    stroke: COLORS.coinBarText,
    strokeWidth: OUTLINE.thin,
    maxWidth: trackWidth - 8,
  });

  drawCoin(context, HUD.coinIcon.x, HUD.coinIcon.y, HUD.coinIcon.radius);
  starPath(context, HUD.star.x, HUD.star.y, HUD.star.radius);
  context.fillStyle = share >= 1 ? COLORS.starGold : COLORS.starMuted;
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = COLORS.creamEdge;
  context.stroke();
};

const drawComboMeter = (
  context: CanvasRenderingContext2D,
  state: GameState,
) => {
  if (state.combo < 1) return;
  const meter = HUD.combo;
  const share = clamp01(1 - state.sinceLastServed / TIMING.comboWindowSeconds);
  if (share <= 0) return;
  roundRectPath(
    context,
    meter.x,
    meter.y,
    meter.width,
    meter.height,
    meter.height / 2,
  );
  context.fillStyle = COLORS.coinBarTrack;
  context.fill();
  roundRectPath(
    context,
    meter.x,
    meter.y,
    meter.width * share,
    meter.height,
    meter.height / 2,
  );
  context.fillStyle = COLORS.comboFill;
  context.fill();
  drawOutlinedText(context, `x${state.combo}`, {
    ...text,
    x: meter.x + meter.width + 8,
    y: meter.y + meter.height / 2 + 1,
    size: COMBO_TEXT,
    fill: COLORS.comboFill,
    stroke: COLORS.white,
    strokeWidth: 3,
    align: 'left',
  });
};

export const drawHud = (
  context: CanvasRenderingContext2D,
  state: GameState,
  fairy: HTMLImageElement | undefined,
) => {
  drawClock(context, state);
  drawServedPill(context, state, fairy);
  drawCoinBar(context, state);
  drawComboMeter(context, state);
};
