import { drawFloaters, drawParticles } from '../../../../runtime/effects';
import { safeBounds, viewportBounds } from '../../../../runtime/stage-fit';
import { finished, type Battle } from '../session';

import { INK, SERIF, type RenderInput } from './art';
import { drawBanners, drawHud } from './hud';
import { drawIntro, drawResult } from './result';
import {
  drawBattlefield,
  drawBlasts,
  drawBuildingBars,
  drawDebris,
  drawFires,
  drawGoalMarker,
  drawLoot,
  drawRubble,
  drawShots,
  drawSmoke,
  drawTrapLabels,
  drawTraps,
  drawUnits,
  drawWallRubble,
} from './world';

const FLOATERS = { fontFamily: SERIF, stroke: INK, strokeWidth: 5, rise: 46 };

export const createRenderer = () => (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  s.view = viewportBounds(c);
  s.safe = safeBounds(c);
  const { art } = input;
  c.save();
  if (s.shake > 0) {
    const power = s.shake * 9;
    c.translate(Math.sin(s.time * 71) * power, Math.cos(s.time * 57) * power * 0.7);
  }
  drawBattlefield(c, art.battlefield, s.view);
  drawRubble(c, s, art.rubble);
  drawWallRubble(c, s, art.wallRubble);
  drawTraps(c, s);
  drawFires(c, s, art.fire);
  drawUnits(c, s, art);
  drawDebris(c, s);
  drawSmoke(c, s);
  drawShots(c, s);
  drawBlasts(c, s);
  drawParticles(c, s.particles);
  drawBuildingBars(c, s);
  drawGoalMarker(c, s);
  c.restore();
  drawFloaters(c, s.floaters, FLOATERS);
  drawTrapLabels(c, s, input.copy);
  drawLoot(c, s, art);
  if (!finished(s)) {
    drawHud(c, s, input);
    drawBanners(c, s, input);
    drawIntro(c, s, input);
  }
  drawResult(c, s, input);
};
