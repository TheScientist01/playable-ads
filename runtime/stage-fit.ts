import type { Point } from './types';

export type StageFit = 'width' | 'contain';

export type FitBox = {
  scale: number;
  offsetX: number;
  offsetY: number;
};

/**
 * How a logical stage sits inside a box with `object-fit: contain`: the largest uniform scale that
 * fits, centred. A playable ad runs at every aspect ratio — a tall phone, a tablet, a landscape
 * banner — so the stage is letterboxed rather than stretched or cropped.
 */
export const containFit = (
  boxWidth: number,
  boxHeight: number,
  logicalWidth: number,
  logicalHeight: number,
): FitBox => {
  const scale = Math.min(boxWidth / logicalWidth, boxHeight / logicalHeight);
  return {
    scale,
    offsetX: (boxWidth - logicalWidth * scale) / 2,
    offsetY: (boxHeight - logicalHeight * scale) / 2,
  };
};

/** A client point → stage coordinates, for a canvas shown at `fit` inside `bounds`. */
export const toStagePoint = (
  clientX: number,
  clientY: number,
  bounds: { left: number; top: number; width: number; height: number },
  logicalWidth: number,
  logicalHeight: number,
  fit: StageFit,
): Point => {
  if (fit === 'width') {
    return {
      x: ((clientX - bounds.left) / bounds.width) * logicalWidth,
      y: ((clientY - bounds.top) / bounds.height) * logicalHeight,
    };
  }
  const box = containFit(
    bounds.width,
    bounds.height,
    logicalWidth,
    logicalHeight,
  );
  return {
    x: (clientX - bounds.left - box.offsetX) / box.scale,
    y: (clientY - bounds.top - box.offsetY) / box.scale,
  };
};

/**
 * Ad networks draw their own close / skip controls in the top-right corner of the screen. Keep
 * this square of the stage free of anything the player has to see or tap.
 */
export const TOP_RIGHT_SAFE_SIZE = 72;
