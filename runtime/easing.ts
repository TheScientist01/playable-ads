/** Easing curves and interpolation for tweens; every curve maps 0..1 to 0..1 (±overshoot). */

const BACK_OVERSHOOT = 1.70158;
const BACK_OVERSHOOT_PLUS_ONE = BACK_OVERSHOOT + 1;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const clamp01 = (value: number) => clamp(value, 0, 1);

export const lerp = (from: number, to: number, progress: number) =>
  from + (to - from) * progress;

export const easeOutCubic = (progress: number) => 1 - (1 - progress) ** 3;

export const easeInOutQuad = (progress: number) =>
  progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;

/** Overshoots past 1 before settling: the "pop" of a spawned or merged piece. */
export const easeOutBack = (progress: number) =>
  1 +
  BACK_OVERSHOOT_PLUS_ONE * (progress - 1) ** 3 +
  BACK_OVERSHOOT * (progress - 1) ** 2;

/** 0 → 1 → 0 over the 0..1 range: pulses and one-shot flashes. */
export const pulse = (progress: number) =>
  Math.sin(clamp01(progress) * Math.PI);
