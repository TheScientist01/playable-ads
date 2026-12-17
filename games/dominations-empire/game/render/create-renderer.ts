import { drawFloaters, drawParticles } from '../../../../runtime/effects';
import { safeBounds, viewportBounds } from '../../../../runtime/stage-fit';
import { STAGE } from '../config';
import { finished, lensZoom, type Village } from '../session';

import { INK, SERIF, type RenderInput } from './art';
import { drawCounters, drawHud } from './hud';
import { drawResult } from './result';
import { drawAgeRays, drawBits, drawGlints, drawGraves, drawGround, drawMuzzles, drawPads, drawPlots, drawPuffs, drawScene, drawShots } from './world';

const FLOATERS = { fontFamily: SERIF, stroke: INK, strokeWidth: 5, rise: 46 };

export const createRenderer = () => (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  s.view = viewportBounds(c);
  s.safe = safeBounds(c);
  const { art } = input;
  const sheet = art.sprites;
  c.save();
  c.translate(STAGE.width / 2, STAGE.height / 2);
  c.scale(lensZoom(s), lensZoom(s));
  c.translate(-s.camera.x, -s.camera.y);
  drawGround(c, s, art);
  drawAgeRays(c, s, sheet);
  drawPads(c, s, sheet);
  drawPlots(c, s);
  drawGraves(c, s, sheet);
  drawScene(c, s, sheet);
  drawBits(c, s, sheet);
  drawShots(c, s);
  drawMuzzles(c, s);
  drawPuffs(c, s, sheet);
  drawGlints(c, s, sheet);
  drawParticles(c, s.particles);
  c.restore();
  drawFloaters(c, s.floaters, FLOATERS);
  if (finished(s)) {
    drawResult(c, s, input);
    drawCounters(c, s, art);
  } else {
    drawHud(c, s, input);
  }
};
