import { drawFloaters, drawParticles } from '../../../../runtime/effects';
import { safeBounds, viewportBounds } from '../../../../runtime/stage-fit';
import { STAGE } from '../config';
import { finished, type Battle } from '../session';

import { INK, SERIF, type RenderInput } from './art';
import { drawCounters, drawHud } from './hud';
import { drawResult } from './result';
import {
  drawChips,
  drawGhosts,
  drawGlints,
  drawGraves,
  drawGround,
  drawGuide,
  drawImpacts,
  drawMuzzles,
  drawPads,
  drawPuffs,
  drawScene,
  drawShots,
} from './world';

const FLOATERS = { fontFamily: SERIF, stroke: INK, strokeWidth: 5, rise: 46 };

export const createRenderer = () => (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  s.view = viewportBounds(c);
  s.safe = safeBounds(c);
  const { art } = input;
  const sheet = art.sprites;
  // The screen shudders when the horde slams into the wall and when a tile gives way.
  const shake = s.shake * s.shake * 9;
  const sx = shake ? Math.sin(s.time * 71) * shake : 0;
  const sy = shake ? Math.cos(s.time * 53) * shake * 0.7 : 0;
  c.save();
  c.translate(STAGE.width / 2 + sx, STAGE.height / 2 + sy);
  c.scale(s.camera.zoom, s.camera.zoom);
  c.translate(-s.camera.x, -s.camera.y);
  drawGround(c, art);
  drawPads(c, s, sheet);
  drawGuide(c, s);
  drawGhosts(c, s);
  drawGraves(c, s, sheet);
  drawScene(c, s, sheet);
  drawChips(c, s, sheet);
  drawImpacts(c, s);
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
