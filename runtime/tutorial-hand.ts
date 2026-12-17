import { drawOutlinedText, roundRectPath } from './canvas-text';
import { clamp01, easeInOutQuad, lerp } from './easing';

import type { Point } from './types';

/**
 * The playable-ad tutorial: a cartoon hand that taps a button or drags one piece onto another,
 * and the dark ribbon of text that says what to do. Gesture timing runs off a clock in seconds.
 */

type PointerPose = 'standard' | 'button';

/**
 * A game's own hand art in place of the cartoon one: draws the hand with its fingertip on the
 * origin, about 84 px across, pointing up and to the left.
 */
export type HandArt = (context: CanvasRenderingContext2D) => void;

export type HintRibbonStyle = {
  fontFamily: string;
  size: number;
  maxWidth: number;
  height: number;
  ribbon: string;
  text: string;
  outline: string;
  outlineWidth: number;
};

const HAND_SCALE = 1.2;
const HAND_FILL = '#ffffff';
const PRESSED_SCALE = 0.86;
const TAP_CYCLE_SECONDS = 1.2;
const DRAG_CYCLE_SECONDS = 1.8;
const RIPPLE_RADIUS = 38;
const RIPPLE_WIDTH = 4;
const RIBBON_PADDING = 40;
/** How far the hand hovers away (down-right) from the target before it presses. */
const APPROACH_DISTANCE = 20;

/** Traced in the reference image's coordinates, anchored at the pad of the pointing finger. */
const drawPointer = (context: CanvasRenderingContext2D) => {
  context.scale(0.137, 0.137);
  context.translate(-135, -99);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.lineWidth = 17;
  context.strokeStyle = '#1d1b1b';
  context.fillStyle = HAND_FILL;
  context.beginPath();
  context.moveTo(218, 378);
  context.lineTo(100, 116);
  context.bezierCurveTo(78, 66, 150, 32, 173, 83);
  context.lineTo(223, 195);
  context.bezierCurveTo(249, 180, 277, 182, 296, 204);
  context.bezierCurveTo(317, 188, 346, 187, 369, 207);
  context.bezierCurveTo(402, 187, 444, 202, 458, 235);
  context.lineTo(517, 369);
  context.bezierCurveTo(545, 435, 515, 491, 464, 514);
  context.lineTo(397, 544);
  context.bezierCurveTo(358, 561, 321, 562, 291, 544);
  context.lineTo(113, 438);
  context.bezierCurveTo(77, 416, 96, 360, 130, 362);
  context.bezierCurveTo(156, 362, 189, 371, 218, 378);
  context.closePath();
  context.fill();
  context.stroke();

  context.beginPath();
  context.moveTo(223, 195);
  context.lineTo(265, 290);
  context.moveTo(296, 204);
  context.lineTo(327, 268);
  context.moveTo(369, 207);
  context.lineTo(391, 249);
  context.stroke();
};

const drawHand = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  pressAmount: number,
  pose: PointerPose = 'standard',
  hand?: HandArt,
) => {
  context.save();
  context.translate(x, y);
  const scale = HAND_SCALE * (1 - (1 - PRESSED_SCALE) * pressAmount);
  context.scale(scale, scale);
  if (pose === 'button') {
    // Leave room for the palm below a button near the bottom of the screen. A game's own hand art
    // already leans, so it turns less.
    context.rotate(hand ? -0.25 : -0.6);
    context.scale(0.84, 0.84);
  }
  if (hand) hand(context);
  else drawPointer(context);
  context.restore();
};

const drawRipples = (
  context: CanvasRenderingContext2D,
  at: Point,
  progress: number,
) => {
  [0, 0.25].forEach((delay) => {
    const ring = clamp01((progress - delay) / (1 - delay));
    if (ring <= 0 || ring >= 1) return;
    context.globalAlpha = (1 - ring) * 0.9;
    context.lineWidth = RIPPLE_WIDTH * (1 - ring * 0.5);
    context.strokeStyle = HAND_FILL;
    context.beginPath();
    context.arc(at.x, at.y, 8 + RIPPLE_RADIUS * ring, 0, Math.PI * 2);
    context.stroke();
  });
  context.globalAlpha = 1;
};

/**
 * The hand gliding in, pressing `at` (squash and a double ripple) and lifting off again, once per
 * cycle — the classic playable-ad tap prompt.
 */
export const drawTapHint = (
  context: CanvasRenderingContext2D,
  at: Point,
  clock: number,
  pose: PointerPose = 'standard',
  hand?: HandArt,
) => {
  const cycle = (clock % TAP_CYCLE_SECONDS) / TAP_CYCLE_SECONDS;
  // 0–0.4 glide in, 0.4–0.55 press, 0.55–1 lift and drift back out.
  const approach =
    cycle < 0.4
      ? easeInOutQuad(cycle / 0.4)
      : cycle < 0.55
        ? 1
        : 1 - easeInOutQuad((cycle - 0.55) / 0.45);
  const press =
    cycle >= 0.4 && cycle < 0.62
      ? Math.sin(((cycle - 0.4) / 0.22) * Math.PI)
      : 0;
  if (cycle >= 0.42) drawRipples(context, at, (cycle - 0.42) / 0.5);
  const offset = (1 - approach) * APPROACH_DISTANCE;
  drawHand(context, at.x + offset, at.y + offset, press, pose, hand);
};

/** The hand pressing on `from`, carrying along a dotted path to `to`, lifting and fading. */
export const drawDragHint = (
  context: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  clock: number,
) => {
  const cycle = (clock % DRAG_CYCLE_SECONDS) / DRAG_CYCLE_SECONDS;
  const travel = easeInOutQuad(clamp01((cycle - 0.18) / 0.58));
  const fade =
    cycle < 0.08 ? cycle / 0.08 : cycle > 0.86 ? 1 - (cycle - 0.86) / 0.14 : 1;

  context.save();
  context.globalAlpha = 0.75 * fade;
  context.setLineDash([2, 12]);
  context.lineCap = 'round';
  context.lineWidth = 6;
  context.strokeStyle = HAND_FILL;
  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.stroke();
  context.restore();

  if (cycle > 0.1 && cycle < 0.3) {
    drawRipples(context, from, (cycle - 0.1) / 0.2);
  }
  const press = cycle > 0.12 && cycle < 0.8 ? 1 : 0;
  context.globalAlpha = fade;
  drawHand(
    context,
    lerp(from.x, to.x, travel),
    lerp(from.y, to.y, travel),
    press * 0.6,
  );
  context.globalAlpha = 1;
};

/** A dark pill of instruction text centred on `at`; nothing for an empty text. */
export const drawHintRibbon = (
  context: CanvasRenderingContext2D,
  text: string,
  at: Point,
  style: HintRibbonStyle,
) => {
  if (!text) return;
  context.font = `700 ${style.size}px ${style.fontFamily}`;
  const width =
    Math.min(style.maxWidth, context.measureText(text).width) + RIBBON_PADDING;
  roundRectPath(
    context,
    at.x - width / 2,
    at.y - style.height / 2,
    width,
    style.height,
    style.height / 2,
  );
  context.fillStyle = style.ribbon;
  context.fill();
  drawOutlinedText(context, text, {
    x: at.x,
    y: at.y + 1,
    size: style.size,
    fontFamily: style.fontFamily,
    fill: style.text,
    stroke: style.outline,
    strokeWidth: style.outlineWidth,
    maxWidth: style.maxWidth,
  });
};
