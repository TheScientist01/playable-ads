import {
  drawOutlinedText,
  roundRectPath,
} from '../../../../runtime/canvas-text';
import { clamp01, easeOutBack } from '../../../../runtime/easing';

import { BATTLE, TIMING } from '../config';
import { HEROES, type HeroId } from '../heroes';
import { COLORS, FONT_FAMILY, OUTLINE } from './theme';

import type { Unit } from '../types';

const BASE_RADIUS = 26;
const RADIUS_PER_LEVEL = 2;
const MAX_EXTRA_RADIUS = 6;
const RING_WIDTH = 6;
const BOB_AMPLITUDE = 2.2;
const BOB_SPEED = 3;
const POP_FROM = 0.35;
const DRAG_SCALE = 1.15;
const STAR_LEVEL = 3;
const BADGE_SIZE = 26;
const BADGE_TEXT = 18;
const BAR_WIDTH = 41;
const HP_BAR_HEIGHT = 8;
const ENERGY_BAR_HEIGHT = 2;
const STAR_POINTS = 5;

export type HeroImages = Partial<Record<HeroId, HTMLImageElement>>;

export type UnitDrawOptions = {
  clock: number;
  figure: HTMLImageElement | undefined;
  isDragged: boolean;
  showBars: boolean;
  /** A merge target while dragging: pulsing glow. */
  isHighlighted: boolean;
};

const radiusOf = (unit: Unit) =>
  BASE_RADIUS + Math.min(MAX_EXTRA_RADIUS, (unit.level - 1) * RADIUS_PER_LEVEL);

const scaleOf = (unit: Unit, isDragged: boolean) => {
  const pop =
    unit.popAge < TIMING.spawnSeconds
      ? POP_FROM +
        (1 - POP_FROM) * easeOutBack(unit.popAge / TIMING.spawnSeconds)
      : 1;
  const death = unit.isAlive
    ? 1
    : 1 - 0.3 * clamp01(unit.deathAge / TIMING.deathSeconds);
  return pop * death * (isDragged ? DRAG_SCALE : 1);
};

const drawPortrait = (
  context: CanvasRenderingContext2D,
  unit: Unit,
  radius: number,
  image: HTMLImageElement | undefined,
) => {
  context.save();
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.clip();
  if (image) {
    context.drawImage(image, -radius, -radius, radius * 2, radius * 2);
  } else {
    context.fillStyle = HEROES[unit.hero].color;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);
    drawOutlinedText(context, HEROES[unit.hero].initial, {
      x: 0,
      y: 2,
      size: radius,
      fontFamily: FONT_FAMILY,
      fill: COLORS.white,
      stroke: COLORS.ink,
      strokeWidth: OUTLINE.regular,
    });
  }
  if (unit.hitFlash > 0) {
    context.fillStyle = `rgba(255, 255, 255, ${(unit.hitFlash / TIMING.hitFlashSeconds) * 0.7})`;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);
  }
  context.restore();
};

const drawRing = (
  context: CanvasRenderingContext2D,
  unit: Unit,
  radius: number,
) => {
  const isPlayer = unit.side === 'player';
  const ring = context.createLinearGradient(0, -radius, 0, radius);
  ring.addColorStop(
    0,
    isPlayer ? COLORS.playerRingLight : COLORS.enemyRingLight,
  );
  ring.addColorStop(1, isPlayer ? COLORS.playerRingDark : COLORS.enemyRingDark);
  context.beginPath();
  context.arc(0, 0, radius + RING_WIDTH / 2, 0, Math.PI * 2);
  context.lineWidth = RING_WIDTH;
  context.strokeStyle = ring;
  context.stroke();
  context.beginPath();
  context.arc(0, 0, radius + RING_WIDTH, 0, Math.PI * 2);
  context.lineWidth = 2.5;
  context.strokeStyle = COLORS.ink;
  context.stroke();
};

const starPath = (context: CanvasRenderingContext2D, outer: number) => {
  const inner = outer * 0.5;
  context.beginPath();
  for (let point = 0; point < STAR_POINTS * 2; point += 1) {
    const radius = point % 2 === 0 ? outer : inner;
    const angle = (point * Math.PI) / STAR_POINTS - Math.PI / 2;
    context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  context.closePath();
};

const BADGE_HALF = BADGE_SIZE / 2;

const drawBadgeBase = (context: CanvasRenderingContext2D, unit: Unit) => {
  if (unit.level >= STAR_LEVEL) {
    const star = context.createLinearGradient(0, -BADGE_HALF, 0, BADGE_HALF);
    star.addColorStop(0, COLORS.starLight);
    star.addColorStop(1, COLORS.starDark);
    starPath(context, BADGE_HALF + 6);
    context.fillStyle = star;
    context.strokeStyle = COLORS.starOutline;
    return;
  }
  const player = unit.side === 'player';
  const gem = context.createRadialGradient(-4, -6, 1, 0, 0, BADGE_HALF);
  gem.addColorStop(0, player ? '#49bbff' : '#ff7994');
  gem.addColorStop(0.8, player ? '#066cda' : '#cc2346');
  gem.addColorStop(1, player ? '#034aa4' : '#97172d');
  context.beginPath();
  if (unit.level === 2) {
    context.moveTo(-12, -12);
    context.bezierCurveTo(8, -16, 16, -8, 12, 12);
    context.bezierCurveTo(-8, 16, -16, 8, -12, -12);
  } else {
    context.arc(0, 0, BADGE_HALF, 0, Math.PI * 2);
  }
  context.fillStyle = gem;
  context.strokeStyle = player ? COLORS.badgeOutline : COLORS.enemyBadgeOutline;
};

/** The level changes the silhouette as well as the number: circle, leaf, star. */
const drawLevelBadge = (context: CanvasRenderingContext2D, unit: Unit) => {
  context.save();
  context.translate(30, 23);
  context.lineWidth = 2;
  drawBadgeBase(context, unit);
  context.fill();
  context.stroke();

  drawOutlinedText(context, `${unit.level}`, {
    x: 0,
    y: 1,
    size: BADGE_TEXT,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.thin,
  });
  context.restore();
};

const drawBars = (
  context: CanvasRenderingContext2D,
  unit: Unit,
  top: number,
) => {
  const left = -BAR_WIDTH / 2;
  roundRectPath(
    context,
    left - 2,
    top - 2,
    BAR_WIDTH + 4,
    HP_BAR_HEIGHT + ENERGY_BAR_HEIGHT + 5,
    4,
  );
  context.fillStyle = COLORS.hpTrack;
  context.fill();
  context.fillStyle = unit.side === 'player' ? COLORS.hpPlayer : COLORS.hpEnemy;
  context.fillRect(
    left,
    top,
    BAR_WIDTH * clamp01(unit.hp / unit.maxHp),
    HP_BAR_HEIGHT,
  );
  context.fillStyle = COLORS.energy;
  context.fillRect(
    left,
    top + HP_BAR_HEIGHT + 1,
    BAR_WIDTH * clamp01(unit.energy / BATTLE.maxEnergy),
    ENERGY_BAR_HEIGHT,
  );
};

const HIT_TINT_ALPHA = 0.7;
const HIT_TINT = '#ff2a1a';
const SPARK_COUNT = 7;
const SPARK_COLORS = ['#fff6c2', '#ffd23f', '#ff8a1f'] as const;

const tints = new WeakMap<HTMLImageElement, HTMLCanvasElement | null>();

/** The figure's silhouette filled red (cached per image), for the damage flash. */
const tintedFigure = (figure: HTMLImageElement) => {
  if (tints.has(figure)) return tints.get(figure) ?? null;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = figure.naturalWidth;
  canvas.height = figure.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(figure, 0, 0);
  context.globalCompositeOperation = 'source-atop';
  context.fillStyle = HIT_TINT;
  context.fillRect(0, 0, canvas.width, canvas.height);
  tints.set(figure, canvas);
  return canvas;
};

/**
 * The impact of a hit at the unit's chest: a soft hot glow and short sparks flying out, spread
 * differently for every unit so simultaneous hits do not look stamped.
 */
const drawImpact = (
  context: CanvasRenderingContext2D,
  seed: number,
  progress: number,
  radius: number,
  chestY: number,
) => {
  context.save();
  context.translate(0, chestY + radius);
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, radius * 0.9);
  glow.addColorStop(0, `rgba(255, 240, 190, ${0.85 * (1 - progress)})`);
  glow.addColorStop(0.45, `rgba(255, 150, 40, ${0.45 * (1 - progress)})`);
  glow.addColorStop(1, 'rgba(255, 120, 20, 0)');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(0, 0, radius * 0.9, 0, Math.PI * 2);
  context.fill();

  context.lineCap = 'round';
  for (let spark = 0; spark < SPARK_COUNT; spark += 1) {
    const angle = ((spark + (seed % 5) * 0.37) / SPARK_COUNT) * Math.PI * 2;
    const reach =
      radius * (0.35 + progress * 0.95) * (0.8 + ((seed + spark) % 3) * 0.15);
    const length = radius * 0.32 * (1 - progress);
    context.globalAlpha = 1 - progress;
    context.strokeStyle =
      SPARK_COLORS[spark % SPARK_COLORS.length] ?? '#ffd23f';
    context.lineWidth = 3.2 * (1 - progress) + 1;
    context.beginPath();
    context.moveTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    context.lineTo(
      Math.cos(angle) * (reach + length),
      Math.sin(angle) * (reach + length),
    );
    context.stroke();
  }
  context.restore();
};

const drawFigure = (
  context: CanvasRenderingContext2D,
  unit: Unit,
  figure: HTMLImageElement,
  radius: number,
  clock: number,
) => {
  // Four square frames: base, upgraded, then two rear-facing strides.
  const frameSize = figure.naturalHeight;
  const size = radius * 3.2;
  const age = unit.strike ? clock - unit.strike.at : Infinity;
  const swing = age < 0.28 ? Math.sin((Math.PI * age) / 0.28) : 0;
  const hit = unit.hitFlash / TIMING.hitFlashSeconds;
  const breath = Math.sin(clock * BOB_SPEED + unit.bobPhase);
  const stride = Math.sin(clock * 16 + unit.bobPhase);
  const back = unit.facing !== undefined && Math.sin(unit.facing) < 0;
  const flip = unit.facing !== undefined && Math.cos(unit.facing) < -0.1;
  const step = unit.walking ? stride : swing;
  const frame = back ? (step > 0.25 ? 3 : 2) : unit.level > 1 ? 1 : 0;
  const paint = (source: CanvasImageSource) =>
    context.drawImage(
      source,
      frame * frameSize,
      0,
      frameSize,
      frameSize,
      -size / 2,
      -size,
      size,
      size,
    );

  context.save();
  context.translate(0, radius + 9 - Math.abs(step) * 4);
  context.scale(flip ? -1 : 1, 1 + breath * 0.025 - hit * 0.12);
  context.rotate(0.18 * swing - hit * 0.14 + step * 0.05);
  paint(figure);
  if (hit > 0) {
    // Damage flash: the sprite's own silhouette, tinted red, fading out.
    const tint = tintedFigure(figure);
    if (tint) {
      context.globalAlpha *= hit * HIT_TINT_ALPHA;
      paint(tint);
    }
  }
  context.restore();
  if (hit > 0) drawImpact(context, unit.id, 1 - hit, radius, -size * 0.45);
};

export const drawUnit = (
  context: CanvasRenderingContext2D,
  unit: Unit,
  image: HTMLImageElement | undefined,
  options: UnitDrawOptions,
) => {
  if (!unit.isAlive && unit.deathAge >= TIMING.deathSeconds) return;
  const radius = radiusOf(unit);
  const bob = options.isDragged
    ? 0
    : Math.sin(options.clock * BOB_SPEED + unit.bobPhase) * BOB_AMPLITUDE;

  context.save();
  context.globalAlpha = unit.isAlive
    ? 1
    : 1 - clamp01(unit.deathAge / TIMING.deathSeconds);
  context.translate(unit.x, unit.y);

  context.fillStyle = COLORS.shadow;
  context.beginPath();
  context.ellipse(
    0,
    radius * 0.9,
    radius * 0.9,
    radius * 0.32,
    0,
    0,
    Math.PI * 2,
  );
  context.fill();

  context.translate(0, bob - (options.isDragged ? 10 : 0));
  const scale = scaleOf(unit, options.isDragged);
  context.scale(scale, scale);

  if (options.isHighlighted) {
    context.beginPath();
    context.arc(
      0,
      0,
      radius + RING_WIDTH + 5 + Math.sin(options.clock * 8) * 2,
      0,
      Math.PI * 2,
    );
    context.lineWidth = 5;
    context.strokeStyle = COLORS.mergeGlow;
    context.stroke();
  }

  if (options.figure) {
    drawFigure(context, unit, options.figure, radius, options.clock);
  } else {
    drawPortrait(context, unit, radius, image);
    drawRing(context, unit, radius);
  }
  if (!options.showBars || !options.figure) drawLevelBadge(context, unit);
  if (options.showBars && unit.isAlive) {
    const top = options.figure ? -radius * 1.7 - 16 : -radius - RING_WIDTH - 16;
    drawBars(context, unit, top);
  }
  context.restore();
};
