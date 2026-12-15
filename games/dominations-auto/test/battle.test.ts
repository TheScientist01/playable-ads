import { describe, expect, it } from 'vitest';

import { AFTER_RALLY, FINAL_PERCENT, HAND_POINT, PORTRAIT_CAMERA, RESULT, TIMELINE, TROOPS, WORLD } from '../game/config';
import {
  CARD,
  allDeployed,
  building,
  cardRect,
  clockLeft,
  createBattle,
  deployPoint,
  endButton,
  endCardVisible,
  finished,
  formatClock,
  goHomeButton,
  handPoint,
  handlePointer,
  isStoreTarget,
  living,
  playNowButton,
  portrait,
  rallyCooldown,
  rallyReady,
  showHand,
  step,
  toScreen,
  toWorld,
  type Battle,
} from '../game/session';

import type { Point } from '../../../runtime/types';

const DT = 1 / 30;

const tap = (s: Battle, p: Point) => {
  handlePointer(s, { phase: 'down', x: p.x, y: p.y });
  handlePointer(s, { phase: 'up', x: p.x, y: p.y });
};

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

const run = (s: Battle, seconds: number, onTick?: (s: Battle) => void) => {
  const end = s.time + seconds;
  while (s.time < end - 1e-9) {
    onTick?.(s);
    step(s, DT);
  }
  return s;
};

const runUntil = (s: Battle, done: (s: Battle) => boolean, limit: number, onTick?: (s: Battle) => void) => {
  while (!done(s) && s.time < limit) {
    onTick?.(s);
    step(s, DT);
  }
  return s;
};

/** Taps wherever the tutorial hand points, as soon as it shows, like a viewer following it. */
const followTheHand = (seed: number) => {
  const s = createBattle(seed);
  let last = -10;
  return runUntil(
    s,
    (state) => state.phase === 'won',
    30,
    (state) => {
      if (!showHand(state) || state.time - last < 0.4) return;
      last = state.time;
      tap(state, handPoint(state));
    },
  );
};

describe('DomiNations "Flood the Field" playable', () => {
  it('a viewer who follows the tutorial hand reaches the victory screen within 30 s', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = followTheHand(seed);
      expect(s.phase).toBe('won');
      expect(s.time).toBeLessThan(30);
      expect(s.percent).toBe(FINAL_PERCENT);
      expect(s.stars.every((star) => star !== null)).toBe(true);
    }
  });

  it('a viewer who never taps still gets the whole raid and the win on the ad timeline', () => {
    const s = createBattle(3);
    run(s, 1.0);
    expect(s.firstDropAt).toBeNull();
    runUntil(s, (state) => state.firstDropAt !== null, 2);
    expect(s.firstDropAt).toBeGreaterThanOrEqual(TIMELINE.autoTapAfter - 1e-6);
    runUntil(s, (state) => state.stock.pikeman === 0, 10);
    expect(s.time).toBeLessThanOrEqual(TIMELINE.dumpPikemenAt + 0.05);
    runUntil(s, (state) => allDeployed(state), 10);
    expect(s.time).toBeLessThanOrEqual(TIMELINE.dumpArchersAt + 0.05);
    runUntil(s, (state) => state.rallyAt !== null, 12);
    expect(s.rallyAt).toBeCloseTo(TIMELINE.autoRallyAt, 1);
    runUntil(s, (state) => state.centerDownAt !== null, 20);
    expect(s.centerDownAt).toBeCloseTo(16, 0);
    runUntil(s, finished, 25);
    expect(s.phase).toBe('won');
    expect(s.time).toBeCloseTo(18, 0);
    run(s, RESULT.endCard + 0.1);
    expect(endCardVisible(s)).toBe(true);
    expect(s.time).toBeLessThan(23);
  });

  it('each tap on the grass pours out a squad of 10 Pikemen and the card counts down', () => {
    const s = createBattle(1);
    expect(s.selected).toBe('pikeman');
    tap(s, { x: 200, y: 420 });
    expect(s.stock.pikeman).toBe(TROOPS.pikeman.stock - 10);
    expect(s.units.filter((u) => u.kind === 'pikeman')).toHaveLength(10);
    expect(s.firstDropAt).toBe(0);
    for (let i = 0; i < 4; i++) tap(s, { x: 200 + i * 10, y: 420 });
    expect(s.stock.pikeman).toBe(0);
    // The card switches to King's Longbowman by itself; the same gesture keeps working.
    expect(s.selected).toBe('longbow');
    tap(s, { x: 180, y: 460 });
    expect(s.stock.longbow).toBe(TROOPS.longbow.stock - 5);
    expect(s.units.filter((u) => u.kind === 'longbow')).toHaveLength(5);
  });

  it('the first drop ends scouting and starts the battle clock at 2m 59s', () => {
    const s = createBattle(2);
    run(s, 0.5);
    expect(s.firstDropAt).toBeNull();
    tap(s, { x: 200, y: 420 });
    expect(formatClock(clockLeft(s))).toBe('2m 59s');
  });

  it('holding a finger down keeps squads coming', () => {
    const s = createBattle(4);
    handlePointer(s, { phase: 'down', x: 200, y: 420 });
    run(s, 0.65);
    expect(s.deployed.pikeman).toBeGreaterThanOrEqual(30);
    handlePointer(s, { phase: 'up', x: 200, y: 420 });
    const held = s.deployed.pikeman;
    run(s, 0.4);
    expect(s.deployed.pikeman).toBe(held);
  });

  it('troops never land on a building or under the card bar', () => {
    const s = createBattle(5);
    const colosseum = building(s, 'colosseum');
    const at = deployPoint(s, colosseum?.anchor ?? { x: 560, y: 380 });
    expect(Math.hypot(at.x - (colosseum?.anchor.x ?? 0), at.y - (colosseum?.anchor.y ?? 0))).toBeGreaterThan(40);
    tap(s, { x: 300, y: cardRect(s, 'tower').y + 10 });
    expect(s.deployed.pikeman).toBe(0);
  });

  it('pikemen march to the nearest buildings and the first one falls early', () => {
    const s = createBattle(6);
    tap(s, { x: 192, y: 410 });
    run(s, 3.0);
    expect(s.percent).toBeGreaterThanOrEqual(1);
    expect(s.buildings.some((b) => b.destroyedAt !== null)).toBe(true);
    const engaged = s.buildings.filter((b) => b.engagedAt !== null);
    expect(engaged.length).toBeGreaterThan(0);
  });

  it('a spent card turns grey and counts the troops still alive', () => {
    const s = followTheHand(7);
    expect(s.deployed).toEqual({ pikeman: 50, longbow: 15 });
    const alive = living(s, 'pikeman');
    expect(alive).toBeLessThan(50);
    expect(alive).toBeGreaterThan(0);
  });

  it('the rally card fires the whole army at one building, then recharges', () => {
    const s = createBattle(8);
    tap(s, center(cardRect(s, 'rally')));
    expect(s.rallyAt).toBeNull();
    runUntil(s, (state) => rallyReady(state), 12);
    const before = s.time;
    tap(s, center(cardRect(s, 'rally')));
    expect(s.rallyAt).toBeCloseTo(before, 5);
    expect(s.rallyTarget).toBe('colosseum');
    expect(s.units.filter((u) => u.diedAt === null).every((u) => u.target === 'colosseum')).toBe(true);
    expect(rallyCooldown(s)).toBeGreaterThan(19);
    run(s, AFTER_RALLY.cooldownShown + 0.1);
    expect(rallyCooldown(s)).toBe(0);
  });

  it('the sweep springs both traps and levels the Town Center with its banner and stars', () => {
    const s = followTheHand(9);
    expect(s.traps.map((t) => t.kind)).toEqual(['ambush', 'spikes']);
    expect(building(s, 'center')?.destroyedAt).not.toBeNull();
    expect(s.bannerAt).toBe(s.centerDownAt);
    expect(s.stars[0]).toBe(s.centerDownAt);
    expect(s.stars[1]).toBeGreaterThan(s.centerDownAt ?? Infinity);
  });

  it('Go Home and the end card open the store; the battlefield before them does not', () => {
    const s = followTheHand(10);
    expect(s.phase).toBe('won');
    expect(isStoreTarget(s, center(goHomeButton(s)))).toBe(false);
    run(s, RESULT.storeFrom + 0.05);
    expect(isStoreTarget(s, center(goHomeButton(s)))).toBe(true);
    expect(isStoreTarget(s, { x: 100, y: 300 })).toBe(false);
    run(s, RESULT.endCard);
    expect(isStoreTarget(s, { x: 100, y: 300 })).toBe(true);
    expect(isStoreTarget(s, center(playNowButton(s)))).toBe(true);
  });

  it('the result card waits for the 85% surge and the 0s clock', () => {
    const s = followTheHand(11);
    expect(s.percent).toBe(85);
    expect(formatClock(clockLeft(s))).toBe('0s');
  });
});

/** A 390×844 phone on the 720×1280 portrait stage, notch and home bar included. */
const PHONE_VIEW = { left: 0, top: -139, right: 720, bottom: 1419 };
const PHONE_SAFE = { left: 0, top: -52, right: 720, bottom: 1356 };
const onPhone = (s: Battle) => {
  s.view = { ...PHONE_VIEW };
  s.safe = { ...PHONE_SAFE };
  return s;
};
const within = (r: { x: number; y: number; w: number; h: number }, v: typeof PHONE_SAFE) =>
  r.x >= v.left && r.y >= v.top && r.x + r.w <= v.right && r.y + r.h <= v.bottom;

describe('on a portrait phone', () => {
  it('the battlefield fills the screen and taps land where they are drawn', () => {
    const s = onPhone(createBattle(1));
    expect(portrait(s)).toBe(true);
    const topLeft = toWorld(s, { x: PHONE_VIEW.left, y: PHONE_VIEW.top });
    const bottomRight = toWorld(s, { x: PHONE_VIEW.right, y: PHONE_VIEW.bottom });
    expect(bottomRight.x - topLeft.x).toBeLessThanOrEqual(PORTRAIT_CAMERA.width);
    expect(topLeft.y).toBeGreaterThanOrEqual(-0.001);
    expect(bottomRight.y).toBeLessThanOrEqual(WORLD.height + 0.001);
    const p = { x: 512, y: 333 };
    const back = toWorld(s, toScreen(s, p));
    expect(back.x).toBeCloseTo(p.x, 6);
    expect(back.y).toBeCloseTo(p.y, 6);
    // The meadow the hand taps and the Colosseum are both in the first frame.
    const colosseum = building(s, 'colosseum');
    for (const point of [HAND_POINT, colosseum?.anchor ?? HAND_POINT]) {
      const at = toScreen(s, point);
      expect(at.x).toBeGreaterThan(0);
      expect(at.x).toBeLessThan(PHONE_VIEW.right);
    }
  });

  it('the cards, End Battle and the store buttons stay clear of the notch and the home bar', () => {
    const s = onPhone(createBattle(2));
    for (const slot of ['rally', 'pikeman', 'longbow', 'tower', 'hero', 'spell'] as const) expect(within(cardRect(s, slot), PHONE_SAFE)).toBe(true);
    expect(within(endButton(s), PHONE_SAFE)).toBe(true);
    expect(within(goHomeButton(s), PHONE_SAFE)).toBe(true);
    expect(within(playNowButton(s), PHONE_SAFE)).toBe(true);
    expect(cardRect(s, 'rally').y + CARD.height).toBeGreaterThan(PHONE_SAFE.bottom - 80);
  });

  it('a viewer who follows the tutorial hand still wins within 30 s and lands on the store', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = onPhone(createBattle(seed));
      let last = -10;
      runUntil(s, (state) => state.phase === 'won', 30, (state) => {
        if (!showHand(state) || state.time - last < 0.4) return;
        last = state.time;
        tap(state, handPoint(state));
      });
      expect(s.phase).toBe('won');
      expect(s.time).toBeLessThan(30);
      expect(s.userTaps).toBeGreaterThan(3);
      run(s, RESULT.storeFrom + 0.05);
      expect(isStoreTarget(s, center(goHomeButton(s)))).toBe(true);
    }
  });
});
