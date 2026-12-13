import { viewportBounds, type Stage } from './stage-fit';

/** Extend only the decorative ends of a painting. The middle stays registered
 * to the board, counters and characters. Never sample the live game or its UI. */
export const drawScenery = (
  context: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  stage: Stage,
  edge: number,
  landscapeHeight: number,
) => {
  const { width, height } = stage;
  const view = viewportBounds(context);
  const imageWidth = image.width;
  const imageHeight = image.height;
  const scale = imageHeight / height;

  if (view.left < -0.01 || view.right > width + 0.01) {
    // Wide screens see more of the location, without duplicating the board.
    const span = view.right - view.left;
    const rise = view.bottom - view.top;
    const scenicHeight = landscapeHeight * scale;
    const zoom = Math.max(span / imageWidth, rise / scenicHeight);
    context.drawImage(
      image,
      (imageWidth - span / zoom) / 2, (scenicHeight - rise / zoom) / 2,
      span / zoom, rise / zoom,
      view.left, view.top, span, rise,
    );
  }

  context.drawImage(image, 0, 0, width, height);
  if (view.top < 0) {
    context.drawImage(
      image, 0, 0, imageWidth, edge * scale,
      0, view.top, width, edge - view.top,
    );
  }
  if (view.bottom > height) {
    context.drawImage(
      image, 0, imageHeight - edge * scale, imageWidth, edge * scale,
      0, height - edge, width, view.bottom - height + edge,
    );
  }
};
