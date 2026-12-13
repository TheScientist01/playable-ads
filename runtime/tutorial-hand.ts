import { drawOutlinedText, roundRectPath } from './canvas-text';
import { clamp01, easeInOutQuad, lerp } from './easing';

import type { Point } from './types';

/**
 * The playable-ad tutorial: a cartoon hand that taps a button or drags one piece onto another,
 * and the dark ribbon of text that says what to do. Gesture timing runs off a clock in seconds.
 */

export type HandStyle = {
  fill: string;
  outline: string;
  ripple: string;
  /** Optional custom hand, with the fingertip at the origin. Gesture motion is applied for it. */
  drawPointer?: (context: CanvasRenderingContext2D, style: HandStyle) => void;
};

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

const HAND_TILT = -0.42;
/** The glove is drawn ~75 px tall at 1; a little larger reads well on a phone-sized stage. */
const HAND_SCALE = 1.2;
const HAND_OUTLINE = 6;
const PRESSED_SCALE = 0.86;
const TAP_CYCLE_SECONDS = 1.2;
const DRAG_CYCLE_SECONDS = 1.8;
const RIPPLE_RADIUS = 38;
const RIPPLE_WIDTH = 4;
const RIBBON_PADDING = 40;
/** How far the hand hovers away (down-right) from the target before it presses. */
const APPROACH_DISTANCE = 20;
const SHADOW_OFFSET = { x: 5, y: 7 } as const;
const GLOVE_LIGHT = '#ffffff';
const GLOVE_SHADE = '#d9dfe9';
const GLOVE_CREASE = '#b4bdcb';
const CUFF_SHADE = '#e9edf4';

type GlovePart = (context: CanvasRenderingContext2D) => void;

const roundRect =
  (
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ): GlovePart =>
  (context) =>
    roundRectPath(context, x, y, width, height, radius);

/**
 * A pointing glove (👆) with the index fingertip at (0, 0): a long index finger straight up, the
 * back of the hand to its right, and the cuff below. Drawn as one silhouette (outline pass, then
 * fill pass) so it reads as a single shape with a single outline.
 */
const INDEX = roundRect(-7.5, 0, 15, 52, 7.5);
const HAND = roundRect(-9, 30, 39, 42, 14);
const CUFF = roundRect(-11, 68, 43, 16, 6);
const SILHOUETTE: readonly GlovePart[] = [INDEX, HAND, CUFF];

/** The three curled fingers as rows across the palm, and the thumb tucked over them. */
const CURLED_FINGERS: readonly GlovePart[] = [
  roundRect(5, 33, 26, 12, 6),
  roundRect(6, 44, 25, 12, 6),
  roundRect(6, 55, 22, 11, 5.5),
];
const THUMB = roundRect(-12, 52, 25, 12, 6);

const fillParts = (
  context: CanvasRenderingContext2D,
  parts: readonly GlovePart[],
) =>
  parts.forEach((part) => {
    part(context);
    context.fill();
  });

const strokeParts = (
  context: CanvasRenderingContext2D,
  parts: readonly GlovePart[],
) =>
  parts.forEach((part) => {
    part(context);
    context.stroke();
  });

const drawGlove = (context: CanvasRenderingContext2D, style: HandStyle) => {
  context.rotate(HAND_TILT);
  const all = [...SILHOUETTE, ...CURLED_FINGERS, THUMB];
  context.save();
  context.translate(SHADOW_OFFSET.x, SHADOW_OFFSET.y);
  context.fillStyle = 'rgba(0, 0, 0, 0.22)';
  fillParts(context, all);
  context.restore();

  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.lineWidth = HAND_OUTLINE;
  context.strokeStyle = style.outline;
  strokeParts(context, all);

  const shade = context.createLinearGradient(-12, 0, 32, 0);
  shade.addColorStop(0, GLOVE_LIGHT);
  shade.addColorStop(0.5, style.fill);
  shade.addColorStop(1, GLOVE_SHADE);
  context.fillStyle = shade;
  fillParts(context, all);

  // The curled fingers and the thumb sit in front of the palm: each gets its own thin outline.
  context.lineWidth = 2.2;
  context.strokeStyle = GLOVE_CREASE;
  [...CURLED_FINGERS, THUMB].forEach((part) => {
    part(context);
    context.fillStyle = shade;
    context.fill();
    context.stroke();
  });

  // Cuff with its stitched bands.
  CUFF(context);
  context.fillStyle = CUFF_SHADE;
  context.fill();
  context.lineWidth = 1.6;
  [73, 79].forEach((y) => {
    context.beginPath();
    context.moveTo(-7, y);
    context.lineTo(28, y);
    context.stroke();
  });
  context.lineWidth = 2.5;
  context.strokeStyle = style.outline;
  CUFF(context);
  context.stroke();

  // Knuckle crease on the index finger, and its highlight.
  context.lineWidth = 2;
  context.strokeStyle = GLOVE_CREASE;
  context.beginPath();
  context.moveTo(-4.5, 22);
  context.lineTo(4, 22);
  context.stroke();
  roundRectPath(context, -4, 5, 3.5, 13, 1.75);
  context.fillStyle = 'rgba(255, 255, 255, 0.95)';
  context.fill();
};

export const drawHand = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  isPressed: boolean,
  style: HandStyle,
  pressAmount = isPressed ? 1 : 0,
) => {
  context.save();
  context.translate(x, y);
  const scale = HAND_SCALE * (1 - (1 - PRESSED_SCALE) * pressAmount);
  context.scale(scale, scale);
  const paint = style.drawPointer ?? drawGlove;
  paint(context, style);
  context.restore();
};

const drawRipples = (
  context: CanvasRenderingContext2D,
  at: Point,
  progress: number,
  color: string,
) => {
  [0, 0.25].forEach((delay) => {
    const ring = clamp01((progress - delay) / (1 - delay));
    if (ring <= 0 || ring >= 1) return;
    context.globalAlpha = (1 - ring) * 0.9;
    context.lineWidth = RIPPLE_WIDTH * (1 - ring * 0.5);
    context.strokeStyle = color;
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
  style: HandStyle,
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
  if (cycle >= 0.42)
    drawRipples(context, at, (cycle - 0.42) / 0.5, style.ripple);
  const offset = (1 - approach) * APPROACH_DISTANCE;
  drawHand(context, at.x + offset, at.y + offset, press > 0.5, style, press);
};

/** The hand pressing on `from`, carrying along a dotted path to `to`, lifting and fading. */
export const drawDragHint = (
  context: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  clock: number,
  style: HandStyle,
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
  context.strokeStyle = style.ripple;
  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.stroke();
  context.restore();

  if (cycle > 0.1 && cycle < 0.3) {
    drawRipples(context, from, (cycle - 0.1) / 0.2, style.ripple);
  }
  const press = cycle > 0.12 && cycle < 0.8 ? 1 : 0;
  context.globalAlpha = fade;
  drawHand(
    context,
    lerp(from.x, to.x, travel),
    lerp(from.y, to.y, travel),
    press > 0,
    style,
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
