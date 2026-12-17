import { drawFloaters, drawParticles } from '../../../../runtime/effects';
import { safeBounds, viewportBounds } from '../../../../runtime/stage-fit';
import { PORTRAIT } from '../config';
import { finished, lensZoom, type Battle } from '../session';

import { INK, SERIF, type RenderInput } from './art';
import { drawBanners, drawHud } from './hud';
import { drawIntro, drawResult } from './result';
import {
  drawBlasts,
  drawBuildingBars,
  drawDebris,
  drawGoalMarker,
  drawGraves,
  drawGround,
  drawLoot,
  drawRubble,
  drawScene,
  drawShots,
  drawSmoke,
  drawTrapLabels,
  drawTraps,
} from './world';

const FLOATERS = { fontFamily: SERIF, stroke: INK, strokeWidth: 5, rise: 46 };

/** Portrait draws the battlefield smaller about the lens pivot; landscape draws it as the stage. */
const lens = (c: CanvasRenderingContext2D, s: Battle) => {
  const z = lensZoom(s);
  if (z === 1) return;
  const { pivot } = PORTRAIT;
  c.translate(pivot.x, pivot.y);
  c.scale(z, z);
  c.translate(-pivot.x, -pivot.y);
};

export const createRenderer = () => (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  s.view = viewportBounds(c);
  s.safe = safeBounds(c);
  const { art } = input;
  c.save();
  lens(c, s);
  if (s.shake > 0) {
    const power = s.shake * 9;
    c.translate(Math.sin(s.time * 71) * power, Math.cos(s.time * 57) * power * 0.7);
  }
  drawGround(c, art.ground, s);
  drawRubble(c, s, art.base);
  drawTraps(c, s, art.base);
  drawGraves(c, s, art.base);
  drawScene(c, s, art);
  drawDebris(c, s);
  drawSmoke(c, s);
  drawShots(c, s);
  drawBlasts(c, s);
  drawParticles(c, s.particles);
  drawBuildingBars(c, s);
  drawGoalMarker(c, s);
  c.restore();
  c.save();
  lens(c, s);
  drawFloaters(c, s.floaters, FLOATERS);
  drawTrapLabels(c, s, input.copy);
  c.restore();
  drawLoot(c, s, art);
  if (!finished(s)) {
    drawHud(c, s, input);
    drawBanners(c, s, input);
    drawIntro(c, s, input);
  }
  drawResult(c, s, input);
};
