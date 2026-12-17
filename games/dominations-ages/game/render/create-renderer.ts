import { drawFloaters, drawParticles } from '../../../../runtime/effects';
import { safeBounds, viewportBounds } from '../../../../runtime/stage-fit';
import { STAGE } from '../config';
import { finished, type Run } from '../session';

import { INK, SERIF, type RenderInput } from './art';
import { drawCounters, drawHud } from './hud';
import { drawResult } from './result';
import { drawAgeRays, drawBlasts, drawBombers, drawBomberShadows, drawCamp, drawFortress, drawGround, drawPuffs, drawRows, drawShots, drawTroops } from './world';

const FLOATERS = { fontFamily: SERIF, stroke: INK, strokeWidth: 5, rise: 46 };

export const createRenderer = () => (c: CanvasRenderingContext2D, s: Run, input: RenderInput) => {
  s.view = viewportBounds(c);
  s.safe = safeBounds(c);
  const { art, copy } = input;
  const sheet = art.sprites;
  // The screen shudders at each blast, hardest as the keep falls.
  const shake = s.shake * s.shake * 10;
  const sx = shake ? Math.sin(s.time * 71) * shake : 0;
  const sy = shake ? Math.cos(s.time * 53) * shake * 0.7 : 0;
  c.save();
  c.translate(STAGE.width / 2 + sx, STAGE.height / 2 + sy);
  c.scale(s.camera.zoom, s.camera.zoom);
  c.translate(-s.camera.x, -s.camera.y);
  drawGround(c, s, art);
  drawCamp(c, sheet);
  drawFortress(c, s, sheet);
  drawRows(c, s, sheet, copy.ages, copy.ageUp);
  drawAgeRays(c, s, sheet);
  drawBomberShadows(c, s);
  drawTroops(c, s, sheet);
  drawShots(c, s);
  drawBlasts(c, s, sheet);
  drawPuffs(c, s, sheet);
  drawParticles(c, s.particles);
  drawBombers(c, s, sheet);
  c.restore();
  drawFloaters(c, s.floaters, FLOATERS);
  if (finished(s)) {
    drawResult(c, s, input);
    drawCounters(c, s, art);
  } else {
    drawHud(c, s, input);
  }
};
