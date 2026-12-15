import { drawParticles } from '../../../../runtime/effects';
import { safeBounds, viewportBounds } from '../../../../runtime/stage-fit';
import { STAGE } from '../config';
import { camera, finished, portrait, type Battle } from '../session';

import { drawBanner, drawHand, drawHud } from './hud';
import { drawResult } from './result';
import {
  applyCamera,
  drawAirFx,
  drawBars,
  drawFires,
  drawGroundFx,
  drawLoot,
  drawRallyMark,
  drawRubble,
  drawShots,
  drawTrapLabels,
  drawGround,
  drawScene,
  drawTraps,
} from './world';

import type { RenderInput } from './art';

const SHAKE_PX = 4;

/**
 * On a screen taller than 16:9 but still landscape (a 4:3 tablet) the battle sits mid-screen;
 * above and below it shows a dark, blurred copy of the same view (drawn tiny, then stretched,
 * which blurs it on any browser). Portrait screens have their own stage and never need it.
 */
const createBackdrop = () => {
  let canvas: HTMLCanvasElement | null = null;
  return (c: CanvasRenderingContext2D, s: Battle, ground: HTMLImageElement | undefined) => {
    const { top, bottom, left, right } = s.view;
    if (!ground || portrait(s) || (top >= -1 && bottom <= STAGE.height + 1)) return;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 27;
    }
    const small = canvas.getContext('2d');
    if (!small) return;
    const cam = camera(s);
    small.drawImage(ground, cam.x, cam.y, STAGE.width, STAGE.height, 0, 0, 48, 27);
    c.save();
    c.imageSmoothingEnabled = true;
    if (top < 0) c.drawImage(canvas, 0, 0, 48, 10, left, top, right - left, -top + 2);
    if (bottom > STAGE.height) c.drawImage(canvas, 0, 17, 48, 10, left, STAGE.height - 2, right - left, bottom - STAGE.height + 2);
    c.fillStyle = 'rgba(0, 0, 0, 0.55)';
    if (top < 0) c.fillRect(left, top, right - left, -top);
    if (bottom > STAGE.height) c.fillRect(left, STAGE.height, right - left, bottom - STAGE.height);
    c.restore();
  };
};

export const createRenderer = () => {
  const backdrop = createBackdrop();
  return (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
    s.view = viewportBounds(c);
    s.safe = safeBounds(c);
    const { art } = input;
    c.save();
    // Landscape keeps the battle to the 16:9 frame; wider screens see more of the battlefield sideways.
    if (!portrait(s)) {
      c.beginPath();
      c.rect(s.view.left, Math.max(s.view.top, 0), s.view.right - s.view.left, Math.min(s.view.bottom, STAGE.height) - Math.max(s.view.top, 0));
      c.clip();
    }
    if (s.shake > 0) c.translate(Math.sin(s.time * 83) * SHAKE_PX, Math.cos(s.time * 61) * SHAKE_PX * 0.7);
    c.save();
    applyCamera(c, s);
    drawGround(c, s, art.ground);
    drawRubble(c, s, art.base);
    drawTraps(c, s, art.base);
    drawGroundFx(c, s, art);
    drawScene(c, s, art.base);
    drawFires(c, s, art);
    drawShots(c, s, art);
    drawAirFx(c, s, art);
    drawParticles(c, s.particles);
    drawBars(c, s);
    drawRallyMark(c, s, art);
    c.restore();
    c.restore();
    backdrop(c, s, art.ground);
    drawTrapLabels(c, s, input.copy);
    drawLoot(c, s, art);
    if (!finished(s)) {
      drawHud(c, s, input);
      drawBanner(c, s, input);
      drawHand(c, s, input);
    }
    drawResult(c, s, input);
  };
};
