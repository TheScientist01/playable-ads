import { drawOutlinedText } from '../../../../runtime/canvas-text';
import {
  clamp01,
  easeInOutQuad,
  easeOutBack,
  lerp,
} from '../../../../runtime/easing';
import {
  drawHintRibbon,
  drawTapHint,
} from '../../../../runtime/tutorial-hand';

import { COUNTER, STAGE, TIMING } from '../config';
import { isGoalReached } from '../customers';
import { coinIconCenter } from '../layout';
import { drawDish, type DishImages } from './draw-dish';
import { drawCoin } from './draw-hud';
import { COLORS, FONT_FAMILY, FONT_WEIGHT, OUTLINE } from './theme';

import type { Hint, HintKind } from '../tutorial';
import type { GameState } from '../types';

const FLIGHT_DISH_SIZE = 56;
const FLIGHT_ARC = 60;
const COIN_RADIUS = 13;
const COIN_ARC = 90;
const COINS_PER_FLIGHT = 3;
const COIN_STAGGER = 0.08;
const BURST_CENTER = { x: STAGE.width / 2, y: 470 } as const;
const BURST_POINTS = 12;
const BURST_OUTER = 96;
const BURST_INNER = 70;
const COMBO_TEXT = 48;
const COMBO_COUNT_TEXT = 30;
const BANNER_Y = 700;
const BANNER_TEXT = 58;
const HINT_Y = COUNTER.top + COUNTER.height / 2;
const COMBO_MIN = 2;

const HAND_STYLE = {
  fill: COLORS.white,
  outline: COLORS.ink,
  ripple: COLORS.white,
};

const HINT_STYLE = {
  fontFamily: FONT_FAMILY,
  size: 26,
  maxWidth: 440,
  height: 46,
  ribbon: COLORS.hintRibbon,
  text: COLORS.white,
  outline: COLORS.ink,
  outlineWidth: OUTLINE.thin,
};

export const drawDishFlights = (
  context: CanvasRenderingContext2D,
  state: GameState,
  images: DishImages,
) => {
  state.dishFlights.forEach((flight) => {
    const progress = easeInOutQuad(
      clamp01(flight.age / TIMING.dishFlightSeconds),
    );
    const x = lerp(flight.fromX, flight.toX, progress);
    const y =
      lerp(flight.fromY, flight.toY, progress) -
      Math.sin(progress * Math.PI) * FLIGHT_ARC;
    drawDish(
      context,
      flight.dish,
      x,
      y,
      FLIGHT_DISH_SIZE * (1 - 0.2 * progress),
      images,
    );
  });
};

/** Each payment flies to the coin icon as a little stream of coins. */
export const drawCoinFlights = (
  context: CanvasRenderingContext2D,
  state: GameState,
) => {
  state.coinFlights.forEach((flight) => {
    for (let coin = 0; coin < COINS_PER_FLIGHT; coin += 1) {
      const age = flight.age - coin * COIN_STAGGER;
      if (age < 0) continue;
      const progress = easeInOutQuad(
        clamp01(age / (TIMING.coinFlightSeconds - COIN_STAGGER * coin)),
      );
      const x = lerp(flight.fromX, coinIconCenter.x, progress);
      const y =
        lerp(flight.fromY, coinIconCenter.y, progress) -
        Math.sin(progress * Math.PI) * COIN_ARC;
      drawCoin(context, x, y, COIN_RADIUS);
    }
  });
};

/** The orange starburst with "COMBO" and the count, popping over the counter. */
export const drawComboBurst = (
  context: CanvasRenderingContext2D,
  state: GameState,
  label: string,
) => {
  if (
    state.comboBurstAge >= TIMING.comboBurstSeconds ||
    state.combo < COMBO_MIN
  )
    return;
  const progress = state.comboBurstAge / TIMING.comboBurstSeconds;
  const scale = Math.max(0.2, easeOutBack(clamp01(progress * 3)));
  context.save();
  context.globalAlpha = progress < 0.75 ? 1 : 1 - (progress - 0.75) / 0.25;
  context.translate(BURST_CENTER.x, BURST_CENTER.y);
  context.scale(scale, scale);
  context.rotate(-0.08);
  context.beginPath();
  for (let point = 0; point < BURST_POINTS * 2; point += 1) {
    const radius = point % 2 === 0 ? BURST_OUTER : BURST_INNER;
    const angle = (point * Math.PI) / BURST_POINTS;
    context.lineTo(
      Math.cos(angle) * radius * 1.35,
      Math.sin(angle) * radius * 0.62,
    );
  }
  context.closePath();
  context.fillStyle = COLORS.comboBurst;
  context.fill();
  context.lineWidth = 4;
  context.strokeStyle = COLORS.comboBurstEdge;
  context.stroke();

  const fill = context.createLinearGradient(
    0,
    -COMBO_TEXT / 2,
    0,
    COMBO_TEXT / 2,
  );
  fill.addColorStop(0, COLORS.comboLight);
  fill.addColorStop(1, COLORS.comboDark);
  drawOutlinedText(context, label, {
    x: 0,
    y: -6,
    size: COMBO_TEXT,
    fontFamily: FONT_FAMILY,
    weight: FONT_WEIGHT,
    fill,
    stroke: COLORS.brown,
    strokeWidth: OUTLINE.heavy,
    dropOffset: 3,
    maxWidth: BURST_OUTER * 2.3,
  });
  drawOutlinedText(context, `x${state.combo}`, {
    x: 0,
    y: 34,
    size: COMBO_COUNT_TEXT,
    fontFamily: FONT_FAMILY,
    weight: FONT_WEIGHT,
    fill: COLORS.white,
    stroke: COLORS.brown,
    strokeWidth: OUTLINE.regular,
  });
  context.restore();
};

/** "Goal reached!" or "Time's up!" over the kitchen while the round wraps up. */
export const drawFinishBanner = (
  context: CanvasRenderingContext2D,
  state: GameState,
  texts: { won: string; lost: string },
) => {
  if (state.phase !== 'finishing') return;
  const progress = state.phaseTime / TIMING.finishSeconds;
  const isWon = isGoalReached(state);
  const fill = context.createLinearGradient(
    0,
    BANNER_Y - BANNER_TEXT / 2,
    0,
    BANNER_Y + BANNER_TEXT / 2,
  );
  fill.addColorStop(0, isWon ? COLORS.comboLight : COLORS.white);
  fill.addColorStop(1, isWon ? COLORS.comboDark : COLORS.heartEmpty);
  drawOutlinedText(context, isWon ? texts.won : texts.lost, {
    x: STAGE.width / 2,
    y: BANNER_Y,
    size: BANNER_TEXT * Math.max(0.2, easeOutBack(clamp01(progress * 3))),
    fontFamily: FONT_FAMILY,
    weight: FONT_WEIGHT,
    fill,
    stroke: COLORS.brown,
    strokeWidth: OUTLINE.heavy,
    dropOffset: 4,
    maxWidth: STAGE.width - 60,
  });
};

export const drawHint = (
  context: CanvasRenderingContext2D,
  state: GameState,
  hint: Hint | null,
  texts: Record<HintKind, string>,
) => {
  if (!hint) return;
  drawHintRibbon(
    context,
    texts[hint.kind],
    { x: STAGE.width / 2, y: HINT_Y },
    HINT_STYLE,
  );
  drawTapHint(context, hint.at, state.clock, HAND_STYLE);
};
