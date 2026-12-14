type Size = { width: number; height: number };
type Insets = { top: number; bottom: number; left: number; right: number };

/** Logical scenery above and below the controls that can sit behind system UI. */
export type Stage = Size & {
  trimTop?: number;
  trimBottom?: number;
  /** Where spare height goes: 0 puts it all below the stage, 0.5 (default) splits it. */
  alignY?: number;
  /** Where spare width goes: 1 puts it all left of the stage, 0.5 (default) splits it. */
  alignX?: number;
};

export const fitStage = (
  viewport: Size,
  stage: Stage,
  safe: Insets,
) => {
  const { width, height, trimTop = 0, trimBottom = 0, alignY = 0.5, alignX = 0.5 } = stage;
  const availableWidth = Math.max(1, viewport.width - safe.left - safe.right);
  const availableHeight = Math.max(1, viewport.height - safe.top - safe.bottom);
  const heightScale = availableHeight / (height - trimTop - trimBottom);
  // Use the phone's width. On very short or landscape displays, extend the
  // scenery sideways instead of squashing the game or cropping touch targets.
  const widthScale = availableWidth / width;
  const minAspect = Math.min(1, Math.max(0.84, availableWidth / availableHeight));
  const scaleX = Math.min(widthScale, heightScale / minAspect);
  const scaleY = Math.min(scaleX, heightScale);
  const left = safe.left + (availableWidth - width * scaleX) * alignX;
  const top =
    safe.top +
    (availableHeight - (height - trimTop - trimBottom) * scaleY) * alignY -
    trimTop * scaleY;
  return { left, top, scaleX, scaleY };
};

/** Canvas-local CSS pixels → game coordinates, using the exact drawing transform. */
export const toStagePoint = (x: number, y: number, fit: ReturnType<typeof fitStage>) => ({
  x: (x - fit.left) / fit.scaleX,
  y: (y - fit.top) / fit.scaleY,
});

export const fillViewport = (context: CanvasRenderingContext2D) => {
  context.save();
  context.resetTransform();
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  context.restore();
};

/** Visible bounds in logical coordinates, including scenery outside the play area. */
export const viewportBounds = (context: CanvasRenderingContext2D) => {
  const { a, d, e, f } = context.getTransform();
  return {
    left: -e / a,
    top: -f / d,
    right: (context.canvas.width - e) / a,
    bottom: (context.canvas.height - f) / d,
  };
};
