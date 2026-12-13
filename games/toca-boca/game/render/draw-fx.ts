import { drawOutlinedText } from '../../../../runtime/canvas-text';
import { clamp01, easeOutBack } from '../../../../runtime/easing';
import {
  drawDragHint,
  drawHintRibbon,
  drawTapHint,
} from '../../../../runtime/tutorial-hand';

import { ROOM, STAGE, TIMING } from '../config';
import { COLORS, FONT_FAMILY, OUTLINE } from './theme';

import type { Hint, HintKind } from '../tutorial';
import type { GameState } from '../types';

const BANNER_Y = ROOM.top + 120;
const BANNER_TEXT = 60;
const HINT_Y = ROOM.top + 34;
const FLOAT_SPRITES = 10;
const FLOAT_SIZE = 40;
const FLOAT_RISE = 420;
const POOF_PUFFS = 6;

const HAND_STYLE = {
  fill: COLORS.white,
  outline: COLORS.ink,
  ripple: COLORS.white,
};

const HINT_STYLE = {
  fontFamily: FONT_FAMILY,
  size: 24,
  maxWidth: 440,
  height: 44,
  ribbon: COLORS.hintRibbon,
  text: COLORS.white,
  outline: COLORS.ink,
  outlineWidth: OUTLINE.thin,
};

export const drawPoofs = (
  context: CanvasRenderingContext2D,
  state: GameState,
) => {
  state.poofs.forEach((poof) => {
    const progress = clamp01(poof.age / TIMING.poofSeconds);
    context.globalAlpha = 1 - progress;
    context.fillStyle = COLORS.poof;
    for (let puff = 0; puff < POOF_PUFFS; puff += 1) {
      const angle = (puff / POOF_PUFFS) * Math.PI * 2;
      context.beginPath();
      context.arc(
        poof.x + Math.cos(angle) * 30 * progress,
        poof.y + Math.sin(angle) * 20 * progress,
        16 * (1 - progress * 0.5),
        0,
        Math.PI * 2,
      );
      context.fill();
    }
    context.globalAlpha = 1;
  });
};

/** "So cozy!" pops over the room when the goal is reached. */
export const drawCozyBanner = (
  context: CanvasRenderingContext2D,
  state: GameState,
  label: string,
) => {
  if (state.cozyAge >= TIMING.bannerSeconds) return;
  const progress = state.cozyAge / TIMING.bannerSeconds;
  const fill = context.createLinearGradient(
    0,
    BANNER_Y - BANNER_TEXT / 2,
    0,
    BANNER_Y + BANNER_TEXT / 2,
  );
  fill.addColorStop(0, COLORS.bannerLight);
  fill.addColorStop(1, COLORS.bannerDark);
  context.globalAlpha = progress < 0.75 ? 1 : 1 - (progress - 0.75) / 0.25;
  drawOutlinedText(context, label, {
    x: STAGE.width / 2,
    y: BANNER_Y,
    size: BANNER_TEXT * Math.max(0.2, easeOutBack(clamp01(progress * 3))),
    fontFamily: FONT_FAMILY,
    weight: 800,
    fill,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.heavy,
    dropOffset: 4,
    maxWidth: STAGE.width - 60,
  });
  context.globalAlpha = 1;
};

/** Hearts and stars float up through the room while the round wraps up. */
export const drawCelebration = (
  context: CanvasRenderingContext2D,
  state: GameState,
  heart: HTMLImageElement | undefined,
  star: HTMLImageElement | undefined,
) => {
  if (state.phase !== 'finishing') return;
  for (let index = 0; index < FLOAT_SPRITES; index += 1) {
    const image = index % 2 === 0 ? heart : star;
    if (!image) continue;
    const phase =
      (state.phaseTime / TIMING.finishSeconds + index / FLOAT_SPRITES) % 1;
    const x =
      40 +
      ((index * 97) % (STAGE.width - 80)) +
      Math.sin(phase * 8 + index) * 14;
    const y = ROOM.bottom - phase * FLOAT_RISE;
    context.globalAlpha = 1 - phase;
    context.drawImage(
      image,
      x - FLOAT_SIZE / 2,
      y - FLOAT_SIZE / 2,
      FLOAT_SIZE,
      FLOAT_SIZE,
    );
  }
  context.globalAlpha = 1;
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
  if (hint.gesture === 'tap') {
    drawTapHint(context, hint.at, state.clock, HAND_STYLE);
    return;
  }
  drawDragHint(context, hint.from, hint.to, state.clock, HAND_STYLE);
};
