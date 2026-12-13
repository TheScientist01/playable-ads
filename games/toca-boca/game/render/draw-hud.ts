import {
  drawOutlinedText,
  roundRectPath,
} from '../../../../runtime/canvas-text';

import { GOAL, HUD } from '../config';
import { canFinish, furnitureCount, isCozy } from '../room';
import { heartPath } from './draw-room';
import { COLORS, FONT_FAMILY, FONT_WEIGHT, OUTLINE } from './theme';

import type { GameState } from '../types';

const PULSE_SPEED = 6;
const PULSE = 0.08;
const HEART_SIZE = 30;
const PROGRESS_TEXT = 24;

/** The green check button in the top-left, as in the game's designers; grey until it can finish. */
const drawDoneButton = (
  context: CanvasRenderingContext2D,
  state: GameState,
) => {
  const { x, y, radius } = HUD.done;
  const isReady = canFinish(state);
  const pulse =
    isReady && (state.options.isAd || isCozy(state))
      ? 1 + Math.sin(state.clock * PULSE_SPEED) * PULSE
      : 1;
  context.save();
  context.translate(x, y);
  context.scale(pulse, pulse);
  context.beginPath();
  context.arc(0, 4, radius, 0, Math.PI * 2);
  context.fillStyle = isReady ? COLORS.checkDark : COLORS.ink;
  context.fill();
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = isReady ? COLORS.check : COLORS.disabled;
  context.fill();
  context.lineWidth = OUTLINE.thin;
  context.strokeStyle = COLORS.white;
  context.stroke();
  context.beginPath();
  context.moveTo(-12, 0);
  context.lineTo(-3, 9);
  context.lineTo(13, -9);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.lineWidth = 7;
  context.strokeStyle = COLORS.white;
  context.stroke();
  context.restore();
};

/** White pill with a heart and "sets placed / goal". */
const drawProgress = (
  context: CanvasRenderingContext2D,
  state: GameState,
  heart: HTMLImageElement | undefined,
) => {
  const { x, y, width, height } = HUD.progress;
  const goal = state.options.isAd ? GOAL.minToFinish : GOAL.sets;
  const count = state.options.isAd
    ? state.placed.length
    : furnitureCount(state);
  const left = x - width / 2;
  roundRectPath(context, left, y - height / 2, width, height, height / 2);
  context.fillStyle = COLORS.pill;
  context.fill();
  context.lineWidth = OUTLINE.thin;
  context.strokeStyle = COLORS.ink;
  context.stroke();
  const iconX = left + 30;
  if (heart) {
    context.drawImage(
      heart,
      iconX - HEART_SIZE / 2,
      y - HEART_SIZE / 2,
      HEART_SIZE,
      HEART_SIZE * 0.93,
    );
  } else {
    heartPath(context, iconX, y, HEART_SIZE);
    context.fillStyle = COLORS.rugStripe;
    context.fill();
  }
  drawOutlinedText(context, `${Math.min(count, goal)} / ${goal}`, {
    x: left + 54,
    y: y + 1,
    size: PROGRESS_TEXT,
    fontFamily: FONT_FAMILY,
    weight: FONT_WEIGHT,
    fill: COLORS.ink,
    stroke: COLORS.white,
    strokeWidth: 2,
    align: 'left',
  });
};

export const drawHud = (
  context: CanvasRenderingContext2D,
  state: GameState,
  heart: HTMLImageElement | undefined,
) => {
  drawDoneButton(context, state);
  drawProgress(context, state, heart);
};
