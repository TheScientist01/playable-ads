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
  /**
   * Where the stage's top-left corner lies in game coordinates (default 0, 0). A portrait layout can
   * then be a narrower window into the same coordinates as the landscape one, such as the middle
   * 600 px of a 960 px scene, so the game keeps a single coordinate system.
   */
  x?: number;
  y?: number;
};

export const fitStage = (
  viewport: Size,
  stage: Stage,
  safe: Insets,
) => {
  const { width, height, trimTop = 0, trimBottom = 0, alignY = 0.5, alignX = 0.5, x = 0, y = 0 } = stage;
  const availableWidth = Math.max(1, viewport.width - safe.left - safe.right);
  const availableHeight = Math.max(1, viewport.height - safe.top - safe.bottom);
  const heightScale = availableHeight / (height - trimTop - trimBottom);
  // Use the phone's width. On very short or landscape displays, extend the
  // scenery sideways instead of squashing the game or cropping touch targets.
  const widthScale = availableWidth / width;
  const minAspect = Math.min(1, Math.max(0.84, availableWidth / availableHeight));
  const scaleX = Math.min(widthScale, heightScale / minAspect);
  const scaleY = Math.min(scaleX, heightScale);
  const left = safe.left + (availableWidth - width * scaleX) * alignX - x * scaleX;
  const top =
    safe.top +
    (availableHeight - (height - trimTop - trimBottom) * scaleY) * alignY -
    (trimTop + y) * scaleY;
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

const safeInsets = new WeakMap<HTMLCanvasElement, Insets>();

/** Notches and system bars over a canvas, in canvas pixels; set by whoever sizes the canvas. */
export const recordSafeInsets = (canvas: HTMLCanvasElement, insets: Insets) => safeInsets.set(canvas, insets);

/** The visible bounds minus notches and system bars: where controls stay reachable and readable. */
export const safeBounds = (context: CanvasRenderingContext2D) => {
  const view = viewportBounds(context);
  const inset = safeInsets.get(context.canvas);
  if (!inset) return view;
  const { a, d } = context.getTransform();
  return {
    left: view.left + inset.left / a,
    top: view.top + inset.top / d,
    right: view.right - inset.right / a,
    bottom: view.bottom - inset.bottom / d,
  };
};
