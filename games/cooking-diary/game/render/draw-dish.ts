import { drawOutlinedText } from '../../../../runtime/canvas-text';

import { COLORS, FONT_FAMILY, FONT_WEIGHT, OUTLINE } from './theme';

import type { CustomerLook } from '../customers';
import type { DishId } from '../dishes';

export type DishImages = Partial<Record<DishId, HTMLImageElement>>;
export type CustomerImages = Partial<Record<CustomerLook, HTMLImageElement>>;

/** Dishes cut from a busy illustration are clipped round, as if served in a bowl. */
const CLIPPED_DISHES = new Set<DishId>(['chicken']);

const FALLBACK: Record<DishId, { color: string; letter: string }> = {
  juice: { color: COLORS.juice, letter: 'J' },
  donut: { color: COLORS.box, letter: 'D' },
  sandwich: { color: COLORS.bread, letter: 'S' },
  chicken: { color: COLORS.counterLight, letter: 'C' },
};

const drawContained = (
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  size: number,
) => {
  const scale = size / Math.max(image.naturalWidth, image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(image, x - width / 2, y - height / 2, width, height);
};

/** A dish sprite centred on (x, y) inside a `size` box; a lettered disc while the art loads. */
export const drawDish = (
  context: CanvasRenderingContext2D,
  dish: DishId,
  x: number,
  y: number,
  size: number,
  images: DishImages,
) => {
  const image = images[dish];
  if (!image) {
    context.beginPath();
    context.arc(x, y, size * 0.38, 0, Math.PI * 2);
    context.fillStyle = FALLBACK[dish].color;
    context.fill();
    drawOutlinedText(context, FALLBACK[dish].letter, {
      x,
      y: y + 1,
      size: size * 0.4,
      fontFamily: FONT_FAMILY,
      weight: FONT_WEIGHT,
      fill: COLORS.white,
      stroke: COLORS.ink,
      strokeWidth: OUTLINE.thin,
    });
    return;
  }
  if (!CLIPPED_DISHES.has(dish)) {
    drawContained(context, image, x, y, size);
    return;
  }
  context.save();
  context.beginPath();
  context.arc(x, y, size * 0.46, 0, Math.PI * 2);
  context.clip();
  const scale = size / Math.min(image.naturalWidth, image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(image, x - width / 2, y - height / 2, width, height);
  context.restore();
};
