import { describe, expect, it } from 'vitest';

import {
  clamp01,
  easeInOutQuad,
  easeOutBack,
  easeOutCubic,
  lerp,
  pulse,
} from '../easing';

describe('easing', () => {
  it.each([
    ['easeOutCubic', easeOutCubic],
    ['easeInOutQuad', easeInOutQuad],
    ['easeOutBack', easeOutBack],
  ])('%s starts at 0 and ends at 1', (_name, curve) => {
    expect(curve(0)).toBeCloseTo(0);
    expect(curve(1)).toBeCloseTo(1);
  });

  it('easeOutBack overshoots before settling', () => {
    expect(easeOutBack(0.7)).toBeGreaterThan(1);
  });

  it('pulse peaks in the middle and is 0 at both ends', () => {
    expect(pulse(0)).toBeCloseTo(0);
    expect(pulse(0.5)).toBeCloseTo(1);
    expect(pulse(1)).toBeCloseTo(0);
  });

  it('lerp and clamp01', () => {
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(2)).toBe(1);
  });
});
