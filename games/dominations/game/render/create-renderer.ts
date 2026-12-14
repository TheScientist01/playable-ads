import { drawFloaters, drawParticles } from '../../../../runtime/effects';
import { viewportBounds } from '../../../../runtime/stage-fit';
import { finished, type Battle } from '../session';

import { INK, SERIF, type RenderInput } from './art';
import { drawHud } from './hud';
import { drawIntro, drawResult } from './result';
import {
  drawBattlefield,
  drawBlasts,
  drawBuildingBars,
  drawDebris,
  drawFires,
  drawGoalMarker,
  drawLoot,
  drawRuins,
  drawShots,
  drawSmoke,
  drawUnits,
  drawWallRubble,
} from './world';

const FLOATERS = { fontFamily: SERIF, stroke: INK, strokeWidth: 5, rise: 46 };

export const createRenderer = () => (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  s.view = viewportBounds(c);
  const { art } = input;
  c.save();
  if (s.shake > 0) {
    const power = s.shake * 9;
    c.translate(Math.sin(s.time * 71) * power, Math.cos(s.time * 57) * power * 0.7);
  }
  drawBattlefield(c, art.battlefield, s.view);
  drawRuins(c, s, art.ruins);
  drawWallRubble(c, s, art.wallRubble);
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
  drawLoot(c, s, art);
  if (!finished(s)) {
    drawHud(c, s, input);
    drawIntro(c, s, input);
  }
  drawResult(c, s, input);
};
