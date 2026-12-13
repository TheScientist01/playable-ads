/**
 * A seeded pseudo-random source (mulberry32). Games use it instead of `Math.random` so a round
 * can be replayed from its seed — in a balance test, or to script a tutorial — and so the server
 * and the first client render agree before the round starts.
 */
export type Random = {
  /** A float in [0, 1). */
  next: () => number;
  /** An integer in [min, maxExclusive). */
  integer: (min: number, maxExclusive: number) => number;
  /** A float in [min, max). */
  between: (min: number, max: number) => number;
  /** One element of a non-empty array. */
  pick: <Value>(values: readonly Value[]) => Value;
};

const UINT32_RANGE = 4294967296;
const MULBERRY_INCREMENT = 0x6d2b79f5;

export const createRandom = (seed: number): Random => {
  let state = seed >>> 0;

  const next = () => {
    state = (state + MULBERRY_INCREMENT) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32_RANGE;
  };

  const integer = (min: number, maxExclusive: number) =>
    min + Math.floor(next() * (maxExclusive - min));

  const between = (min: number, max: number) => min + next() * (max - min);

  const pick = <Value>(values: readonly Value[]): Value => {
    if (values.length === 0) {
      throw new Error('createRandom().pick: empty array');
    }
    return values[integer(0, values.length)] as Value;
  };

  return { next, integer, between, pick };
};

/** A fresh seed for a new round; call it in the browser only (on Play), never during render. */
export const createSeed = () => Math.floor(Math.random() * UINT32_RANGE);
