import { drawOutlinedText } from '../../../../runtime/canvas-text';
import {
  clamp01,
  easeInOutQuad,
  easeOutBack,
  lerp,
} from '../../../../runtime/easing';
import {
  drawFloaters as drawLayerFloaters,
  drawParticles as drawLayerParticles,
} from '../../../../runtime/effects';
import {
  drawDragHint,
  drawHintRibbon,
  drawTapHint,
} from '../../../../runtime/tutorial-hand';

import { BOARD, STAGE, TIMING } from '../config';
import { HEROES, SKILLS } from '../heroes';
import { boardMiddle, coinCounterCenter } from '../layout';
import { drawCoin } from './draw-controls';
import { COLORS, FONT_FAMILY, OUTLINE } from './theme';
import { BUTTON_POINTER, POINTER } from './tutorial-pointer';

import type { Hint, HintKind } from '../tutorial';
import type { GameState } from '../types';
import type { MatchIcons } from './match-icons';

const FLOATER_RISE = 46;
const PROJECTILE_RADIUS = 7;
const SKILL_PROJECTILE_RADIUS = 10;
const COIN_FLIGHT_RADIUS = 13;
const COIN_ARC_HEIGHT = 120;
const FIGHT_SIZE = 46;
const HINT_SIZE = 25;
const HINT_MAX_WIDTH = 420;
const HINT_RIBBON_HEIGHT = 44;

const HINT_RIBBON_STYLE = {
  fontFamily: FONT_FAMILY,
  size: HINT_SIZE,
  maxWidth: HINT_MAX_WIDTH,
  height: HINT_RIBBON_HEIGHT,
  ribbon: COLORS.hintRibbon,
  text: COLORS.white,
  outline: COLORS.ink,
  outlineWidth: OUTLINE.regular,
};

export const drawParticles = (
  context: CanvasRenderingContext2D,
  state: GameState,
) => drawLayerParticles(context, state.particles);

export const drawSkillWaves = (
  context: CanvasRenderingContext2D,
  state: GameState,
) => {
  for (const unit of state.units) {
    if (!unit.strike?.isSkill) continue;
    const progress = (state.clock - unit.strike.at) / 0.48;
    if (progress >= 1) continue;
    const { role, color } = HEROES[unit.hero];
    const range =
      role === 'support'
        ? SKILLS.healRadius
        : role === 'melee'
          ? SKILLS.smashRadius
          : 1;
    const radius = range * BOARD.pitch * Math.sqrt(progress);
    if (radius <= 0) continue;
    context.save();
    context.translate(unit.x, unit.y);
    context.globalAlpha = 1 - progress;
    const wave = context.createRadialGradient(0, 0, 0, 0, 0, radius);
    wave.addColorStop(0, 'rgba(255,255,255,0)');
    wave.addColorStop(0.8, color);
    wave.addColorStop(1, COLORS.white);
    context.beginPath();
    context.arc(0, 0, radius, 0, 2 * Math.PI);
    context.fillStyle = wave;
    context.fill();
    context.strokeStyle = color;
    context.lineWidth = 5;
    context.stroke();
    context.restore();
  }
};

export const drawAttacks = (
  context: CanvasRenderingContext2D,
  state: GameState,
) => {
  for (const unit of state.units) {
    if (!unit.isAlive || !unit.strike || HEROES[unit.hero].role !== 'melee')
      continue;
    const progress = (state.clock - unit.strike.at) / 0.25;
    if (progress >= 1) continue;
    context.save();
    context.translate(unit.x, unit.y);
    context.rotate(unit.strike.angle + (progress - 0.5) * 1.6);
    context.globalAlpha = 1 - progress;
    context.beginPath();
    context.moveTo(24, -53);
    context.quadraticCurveTo(110, 0, 24, 53);
    context.quadraticCurveTo(77, 0, 24, -53);
    context.fillStyle = COLORS.fightLight;
    context.fill();
    context.strokeStyle = COLORS.fightDark;
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }
  state.projectiles.forEach((projectile) => {
    const radius = projectile.isSkill
      ? SKILL_PROJECTILE_RADIUS
      : PROJECTILE_RADIUS;
    const target = state.units.find((unit) => unit.id === projectile.targetId);
    if (target) {
      context.save();
      context.translate(projectile.x, projectile.y);
      context.rotate(
        Math.atan2(target.y - projectile.y, target.x - projectile.x),
      );
      const trail = context.createLinearGradient(-radius * 6, 0, 0, 0);
      trail.addColorStop(0, 'rgba(255,255,255,0)');
      trail.addColorStop(0.8, projectile.color);
      trail.addColorStop(1, COLORS.white);
      context.beginPath();
      context.moveTo(-radius * 6, 0);
      context.lineTo(0, -radius);
      context.lineTo(0, radius);
      context.fillStyle = trail;
      context.fill();
      context.restore();
    }
    context.globalAlpha = 0.35;
    context.fillStyle = projectile.color;
    context.beginPath();
    context.arc(projectile.x, projectile.y, radius * 1.9, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.beginPath();
    context.arc(projectile.x, projectile.y, radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = COLORS.white;
    context.beginPath();
    context.arc(projectile.x, projectile.y, radius * 0.45, 0, Math.PI * 2);
    context.fill();
  });
};

export const drawFloaters = (
  context: CanvasRenderingContext2D,
  state: GameState,
) =>
  drawLayerFloaters(context, state.floaters, {
    fontFamily: FONT_FAMILY,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.regular,
    rise: FLOATER_RISE,
  });

export const drawCoinFlights = (
  context: CanvasRenderingContext2D,
  state: GameState,
  icons: MatchIcons,
) => {
  state.coinFlights.forEach((flight) => {
    const progress = easeInOutQuad(
      clamp01(flight.age / TIMING.coinFlightSeconds),
    );
    const x = lerp(flight.fromX, coinCounterCenter.x, progress);
    const y =
      lerp(flight.fromY, coinCounterCenter.y, progress) -
      Math.sin(progress * Math.PI) * COIN_ARC_HEIGHT;
    if (state.options.isAd) {
      const fan = Math.sin(progress * Math.PI);
      for (let i = 0; i < flight.amount; i += 1) {
        const offset = i - (flight.amount - 1) / 2;
        drawCoin(
          context,
          x + offset * 56 * fan,
          y + Math.abs(offset) * 39 * fan,
          COIN_FLIGHT_RADIUS,
          icons,
        );
      }
    } else {
      drawCoin(context, x, y, COIN_FLIGHT_RADIUS, icons);
    }
  });
};

/** The fight banner sweeps up the field, leaving the formation visible. */
export const drawFightBanner = (
  context: CanvasRenderingContext2D,
  state: GameState,
  label: string,
) => {
  if (state.phase !== 'battle' || state.phaseTime >= TIMING.fightBannerSeconds)
    return;
  const progress = state.phaseTime / TIMING.fightBannerSeconds;
  const offset =
    Math.max(0, 1 - progress / 0.32) ** 2 -
    Math.max(0, (progress - 0.66) / 0.34) ** 2;
  context.save();
  context.translate(0, (offset * STAGE.height) / 2);
  context.globalAlpha = Math.min(1, progress * 8, (1 - progress) * 4);
  const band = context.createLinearGradient(0, 0, STAGE.width, 0);
  band.addColorStop(0, 'rgba(20,10,0,0)');
  band.addColorStop(0.18, 'rgba(20,10,0,0.72)');
  band.addColorStop(0.82, 'rgba(20,10,0,0.72)');
  band.addColorStop(1, 'rgba(20,10,0,0)');
  context.fillStyle = band;
  context.fillRect(0, boardMiddle.y - 47, STAGE.width, 94);
  const fill = context.createLinearGradient(
    0,
    boardMiddle.y - FIGHT_SIZE / 2,
    0,
    boardMiddle.y + FIGHT_SIZE / 2,
  );
  fill.addColorStop(0, COLORS.fightLight);
  fill.addColorStop(1, COLORS.fightDark);
  drawOutlinedText(context, label, {
    x: boardMiddle.x,
    y: boardMiddle.y,
    size: FIGHT_SIZE * Math.max(0.2, easeOutBack(clamp01(progress * 2.5))),
    fontFamily: FONT_FAMILY,
    fill,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.heavy,
    dropOffset: 5,
    maxWidth: STAGE.width - 60,
  });
  context.restore();
};

export const drawHint = (
  context: CanvasRenderingContext2D,
  state: GameState,
  hint: Hint | null,
  texts: Record<HintKind, string>,
) => {
  if (!hint) return;
  drawHintRibbon(context, texts[hint.kind], boardMiddle, HINT_RIBBON_STYLE);
  if (hint.gesture === 'tap') {
    const at =
      hint.kind === 'summon'
        ? { x: hint.at.x + 39, y: hint.at.y + 5 }
        : { x: hint.at.x - 21, y: hint.at.y - 39 };
    drawTapHint(context, at, state.clock, BUTTON_POINTER);
    return;
  }
  if (hint.gesture === 'drag') {
    drawDragHint(context, hint.from, hint.to, state.clock, POINTER);
  }
};
