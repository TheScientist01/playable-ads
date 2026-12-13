/**
 * Canvas drawing helpers every mini-game needs: the chunky outlined lettering of mobile game UI,
 * text that shrinks to fit a box (translations run longer than English), and rounded rectangles.
 */

export type OutlinedTextOptions = {
  x: number;
  y: number;
  size: number;
  fontFamily: string;
  fill: string | CanvasGradient;
  stroke: string;
  strokeWidth: number;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  /** Shrinks the font until the text fits; the stroke shrinks with it. */
  maxWidth?: number;
  weight?: number;
  /** Vertical offset of a darker copy under the text — the "3D" drop of game lettering. */
  dropOffset?: number;
};

const DEFAULT_WEIGHT = 700;
const MIN_FIT_SCALE = 0.5;

export const fontShorthand = (
  size: number,
  fontFamily: string,
  weight = DEFAULT_WEIGHT,
) => `${weight} ${size}px ${fontFamily}`;

/** The largest size ≤ `size` at which `text` fits `maxWidth`, never below half of `size`. */
export const fitFontSize = (
  context: CanvasRenderingContext2D,
  text: string,
  size: number,
  fontFamily: string,
  maxWidth: number,
  weight = DEFAULT_WEIGHT,
) => {
  context.font = fontShorthand(size, fontFamily, weight);
  const width = context.measureText(text).width;
  if (width <= maxWidth) return size;
  return Math.max(size * MIN_FIT_SCALE, (size * maxWidth) / width);
};

export const drawOutlinedText = (
  context: CanvasRenderingContext2D,
  text: string,
  options: OutlinedTextOptions,
) => {
  const weight = options.weight ?? DEFAULT_WEIGHT;
  const size =
    options.maxWidth === undefined
      ? options.size
      : fitFontSize(
          context,
          text,
          options.size,
          options.fontFamily,
          options.maxWidth,
          weight,
        );
  const strokeWidth = (options.strokeWidth * size) / options.size;

  context.save();
  context.font = fontShorthand(size, options.fontFamily, weight);
  context.textAlign = options.align ?? 'center';
  context.textBaseline = options.baseline ?? 'middle';
  context.lineJoin = 'round';
  context.miterLimit = 2;
  context.lineWidth = strokeWidth;
  context.strokeStyle = options.stroke;

  if (options.dropOffset) {
    context.fillStyle = options.stroke;
    context.strokeText(text, options.x, options.y + options.dropOffset);
    context.fillText(text, options.x, options.y + options.dropOffset);
  }

  context.strokeText(text, options.x, options.y);
  context.fillStyle = options.fill;
  context.fillText(text, options.x, options.y);
  context.restore();
};

export const roundRectPath = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) => {
  const corner = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + corner, y);
  context.arcTo(x + width, y, x + width, y + height, corner);
  context.arcTo(x + width, y + height, x, y + height, corner);
  context.arcTo(x, y + height, x, y, corner);
  context.arcTo(x, y, x + width, y, corner);
  context.closePath();
};
