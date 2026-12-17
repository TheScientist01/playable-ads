import { drawFloaters, drawParticles } from '../../../../runtime/effects';
import { safeBounds, viewportBounds } from '../../../../runtime/stage-fit';
import { finished, lensOrigin, lensZoom, type Battle } from '../session';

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

/** Portrait draws the battlefield smaller, between the HUD and the tray; landscape draws it as the stage. */
const lens = (c: CanvasRenderingContext2D, s: Battle) => {
  const z = lensZoom(s);
  if (z === 1) return;
  const o = lensOrigin(s);
  c.translate(o.x, o.y);
  c.scale(z, z);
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
  drawBattlefield(c, art.battlefield, s);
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
