import { drawOutlinedText } from './canvas-text';
import { clamp01, easeOutBack } from './easing';

import type { Random } from './random';

/**
 * The juice every mini-game needs: floating numbers ("-322", "+24") and particle bursts (spawns,
 * hits, sparkles, shards). A game keeps a `floaters` and a `particles` array in its state, spawns
 * into them from its rules, steps them every frame and draws them in its renderer.
 */

export type Floater = {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  age: number;
  lifetime: number;
};

export type Particle = {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  gravity: number;
  color: string;
  size: number;
  age: number;
  lifetime: number;
};

export type EffectsLayer = {
  floaters: Floater[];
  particles: Particle[];
};

export type BurstOptions = {
  count: number;
  speed: number;
  size: number;
  lifetime: number;
  hasGravity?: boolean;
};

export type FloaterStyle = {
  fontFamily: string;
  stroke: string;
  strokeWidth: number;
  /** How far a floater rises over its lifetime, in logical px. */
  rise: number;
  /** Font weight; defaults to bold. */
  weight?: number;
};

const DEFAULT_FLOATER_LIFETIME = 0.9;
const PARTICLE_GRAVITY = 520;
const ANGLE_JITTER = 0.3;
const FLOATER_FADE_FROM = 0.65;
const FLOATER_POP_SPEED = 4;
const FLOATER_MIN_SCALE = 0.4;

export const spawnFloater = (
  layer: EffectsLayer,
  floater: Omit<Floater, 'age' | 'lifetime'> & { lifetime?: number },
) => {
  layer.floaters.push({
    lifetime: DEFAULT_FLOATER_LIFETIME,
    ...floater,
    age: 0,
  });
};

/** A ring of particles flying out of a point. */
export const spawnBurst = (
  layer: EffectsLayer,
  random: Random,
  x: number,
  y: number,
  color: string,
  options: BurstOptions,
) => {
  for (let index = 0; index < options.count; index += 1) {
    const angle =
      (index / options.count) * Math.PI * 2 +
      random.between(-ANGLE_JITTER, ANGLE_JITTER);
    const speed = options.speed * random.between(0.5, 1.1);
    layer.particles.push({
      x,
      y,
      velocityX: Math.cos(angle) * speed,
      velocityY: Math.sin(angle) * speed,
      gravity: options.hasGravity ? PARTICLE_GRAVITY : 0,
      color,
      size: options.size * random.between(0.6, 1.2),
      age: 0,
      lifetime: options.lifetime * random.between(0.7, 1.1),
    });
  }
};

/** Ages floaters and particles and drops the finished ones. */
export const stepEffectsLayer = (layer: EffectsLayer, deltaSeconds: number) => {
  layer.floaters.forEach((floater) => {
    floater.age += deltaSeconds;
  });
  layer.floaters = layer.floaters.filter(
    (floater) => floater.age < floater.lifetime,
  );

  layer.particles.forEach((particle) => {
    particle.age += deltaSeconds;
    particle.velocityY += particle.gravity * deltaSeconds;
    particle.x += particle.velocityX * deltaSeconds;
    particle.y += particle.velocityY * deltaSeconds;
  });
  layer.particles = layer.particles.filter(
    (particle) => particle.age < particle.lifetime,
  );
};

export const drawParticles = (
  context: CanvasRenderingContext2D,
  particles: readonly Particle[],
) => {
  particles.forEach((particle) => {
    context.globalAlpha = 1 - clamp01(particle.age / particle.lifetime);
    context.fillStyle = particle.color;
    context.beginPath();
    context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    context.fill();
  });
  context.globalAlpha = 1;
};

/** Floaters pop in, rise and fade out over their last third. */
export const drawFloaters = (
  context: CanvasRenderingContext2D,
  floaters: readonly Floater[],
  style: FloaterStyle,
) => {
  floaters.forEach((floater) => {
    const progress = clamp01(floater.age / floater.lifetime);
    const pop = Math.min(1, easeOutBack(clamp01(progress * FLOATER_POP_SPEED)));
    context.globalAlpha =
      progress < FLOATER_FADE_FROM
        ? 1
        : 1 - (progress - FLOATER_FADE_FROM) / (1 - FLOATER_FADE_FROM);
    drawOutlinedText(context, floater.text, {
      x: floater.x,
      y: floater.y - progress * style.rise,
      size: floater.size * Math.max(FLOATER_MIN_SCALE, pop),
      fontFamily: style.fontFamily,
      weight: style.weight,
      fill: floater.color,
      stroke: style.stroke,
      strokeWidth: style.strokeWidth,
    });
  });
  context.globalAlpha = 1;
};
