import { describe, expect, it } from 'vitest';

import { createRandom } from '../random';

const SAMPLE_COUNT = 1000;

describe('createRandom', () => {
  it('replays the same sequence from the same seed', () => {
    const first = createRandom(42);
    const second = createRandom(42);
    const firstValues = Array.from({ length: 20 }, () => first.next());
    const secondValues = Array.from({ length: 20 }, () => second.next());
    expect(firstValues).toEqual(secondValues);
  });

  it('gives different sequences for different seeds', () => {
    expect(createRandom(1).next()).not.toBe(createRandom(2).next());
  });

  it('keeps next() in [0, 1) and integer() in [min, max)', () => {
    const random = createRandom(7);
    for (let index = 0; index < SAMPLE_COUNT; index += 1) {
      const value = random.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      const whole = random.integer(3, 6);
      expect([3, 4, 5]).toContain(whole);
    }
  });

  it('picks every element eventually and refuses an empty array', () => {
    const random = createRandom(9);
    const seen = new Set(
      Array.from({ length: 200 }, () => random.pick(['a', 'b', 'c'])),
    );
    expect(seen).toEqual(new Set(['a', 'b', 'c']));
    expect(() => random.pick([])).toThrow();
  });
});
