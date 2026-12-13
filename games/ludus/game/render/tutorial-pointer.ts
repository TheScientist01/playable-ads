import { COLORS } from './theme';

import type { HandStyle } from '../../../../runtime/tutorial-hand';

/** Traced in the reference image's coordinates, anchored at the pad of the pointing finger. */
const drawPointer = (context: CanvasRenderingContext2D, style: HandStyle) => {
  context.scale(0.137, 0.137);
  context.translate(-135, -99);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.lineWidth = 17;
  context.strokeStyle = style.outline;
  context.fillStyle = style.fill;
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

export const POINTER: HandStyle = {
  fill: COLORS.hand,
  outline: '#1d1b1b',
  ripple: COLORS.white,
  drawPointer,
};

/** Leave room below the fingertip for the full palm, even at the top of the tap bounce. */
export const BUTTON_POINTER: HandStyle = {
  ...POINTER,
  drawPointer: (context, style) => {
    context.rotate(-0.6);
    context.scale(0.84, 0.84);
    drawPointer(context, style);
  },
};
