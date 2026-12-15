import { describe, expect, it } from 'vitest';

import { TILE } from '../game/base-art';
import { PLATE_SCALE, ROUND_SECONDS, STREAM_GAP, UNITS } from '../game/config';
import {
  badgeLanding,
  bannerHold,
  cardRect,
  createBattle,
  deployPoint,
  endButton,
  finished,
  handlePointer,
  hasTroops,
  hintPoint,
  insideWalls,
  inWoods,
  isOutside,
  isOpen,
  isStoreTarget,
  showHint,
  step,
  wallBetween,
  type Battle,
} from '../game/session';

import type { Point } from '../../../runtime/types';

const DT = 1 / 30;

const tap = (s: Battle, p: Point) => {
  handlePointer(s, { phase: 'down', x: p.x, y: p.y });
  handlePointer(s, { phase: 'up', x: p.x, y: p.y });
};

const run = (s: Battle, seconds: number, onTick?: (s: Battle) => void) => {
  for (let t = 0; t < seconds && !finished(s); t += DT) {
    onTick?.(s);
    step(s, DT);
  }
  return s;
};

/** Taps where the tutorial hand points whenever a squad is ready, like a viewer following it. */
const followTheHandWith = (seed: number, onTick?: (s: Battle) => void) => {
  const s = createBattle(seed);
  let last = -10;
  return run(s, ROUND_SECONDS + 5, (state) => {
    onTick?.(state);
    if (state.time - last < 1.2) return;
    last = state.time;
    tap(state, hintPoint(state));
  });
};

const followTheHand = (seed: number) => followTheHandWith(seed);

describe('DomiNations battle playable', () => {
  it('a viewer who follows the hand destroys the Town Center and wins', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = followTheHand(seed);
      expect(s.phase).toBe('won');
      expect(s.centerDownAt).not.toBeNull();
      expect(s.badges[0]).not.toBeNull();
      expect(s.gold + s.food).toBeGreaterThan(5000);
    }
  });

  it('the raid is short enough for an ad', () => {
    const times = Array.from({ length: 10 }, (_, i) => followTheHand(i + 1).centerDownAt ?? Infinity);
    expect(Math.max(...times)).toBeLessThan(45);
  });

  it('a viewer who never taps still sees squads march in and the round end', () => {
    const s = run(createBattle(7), ROUND_SECONDS + 10);
    expect(s.deploys).toBeGreaterThan(3);
    expect(finished(s)).toBe(true);
  });

  it('no troop ever passes through a standing wall', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = createBattle(seed);
      let last = -10;
      run(s, ROUND_SECONDS, (state) => {
        const before = new Map(state.units.map((u) => [u.id, { x: u.x, y: u.y }]));
        if (state.time - last > 0.9) {
          last = state.time;
          tap(state, { x: 140 + ((seed * 97 + state.time * 61) % 600), y: 60 + ((seed * 53 + state.time * 37) % 440) });
        }
        step(state, DT);
        for (const u of state.units) {
          const from = before.get(u.id);
          const wall = from && wallBetween(state, from, u);
          if (!from || !wall) continue;
          const along = Math.hypot(u.x - wall.a.x, u.y - wall.a.y) / Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y);
          expect(along < 0.08 || along > 0.92, `crossed ${wall.key}`).toBe(true);
        }
      });
    }
  });

  it('a squad that lands by the wall, away from the towers, has to break through it', () => {
    const s = createBattle(5);
    tap(s, { x: 200, y: 100 });
    run(s, 25, (state) => {
      state.idle = 0;
    });
    const broken = s.walls.filter((w) => !w.tower && isOpen(s, w));
    expect(broken.length).toBeGreaterThan(0);
    expect(s.targets.find((t) => t.kind === 'tower' && t.destroyedAt !== null)).toBeUndefined();
    expect(s.targets.some((t) => t.kind !== 'tower' && t.hp < t.maxHp)).toBe(true);
  });

  it('troops strike the Town Center from outside its footprint, not from its roof', () => {
    let strikes = 0;
    for (let seed = 1; seed <= 6; seed++) {
      followTheHandWith(seed, (state) => {
        const center = state.targets.find((t) => t.kind === 'center');
        if (!center) return;
        const half = { x: (center.footprint * TILE.width * PLATE_SCALE) / 2, y: (center.footprint * TILE.height * PLATE_SCALE) / 2 };
        for (const u of state.units) {
          if (u.diedAt !== null || u.kind !== 'infantry' || u.target !== center.key || state.time - u.attackAt > 0) continue;
          strikes++;
          expect(Math.abs(u.x - center.anchor.x) / half.x + Math.abs(u.y - center.anchor.y) / half.y).toBeGreaterThan(0.95);
        }
      });
    }
    expect(strikes).toBeGreaterThan(0);
  });

  it('the towers hold their fire once the Town Center has fallen', () => {
    for (let seed = 1; seed <= 6; seed++) {
      followTheHandWith(seed, (state) => {
        if (state.centerDownAt === null) return;
        expect(state.targets.every((t) => t.shotAt <= state.centerDownAt!)).toBe(true);
      });
    }
  });

  it('nobody inside the walls ever hacks at them: walls are broken from outside only', () => {
    for (let seed = 1; seed <= 6; seed++) {
      followTheHandWith(seed, (state) => {
        for (const u of state.units) expect(u.diedAt !== null || u.wall === null || !insideWalls(u), `unit ${u.id} on a wall from inside`).toBe(true);
      });
    }
  });

  it('a squad stopped by the wall walks to an opening nearby instead of breaking a new one', () => {
    const s = createBattle(4);
    const plain = s.walls.filter((w) => !w.tower);
    const gap = plain[Math.floor(plain.length * 0.35)];
    gap.hp = 0;
    gap.destroyedAt = 0;
    const mid = { x: (gap.a.x + gap.b.x) / 2, y: (gap.a.y + gap.b.y) / 2 };
    const length = Math.hypot(gap.b.x - gap.a.x, gap.b.y - gap.a.y);
    const along = { x: (gap.b.x - gap.a.x) / length, y: (gap.b.y - gap.a.y) / length };
    const out = { x: -along.y, y: along.x };
    tap(s, { x: mid.x + along.x * 140 + out.x * 40, y: mid.y + along.y * 140 + out.y * 40 });
    run(s, 14, (state) => {
      state.idle = 0;
    });
    expect(s.walls.filter((w) => w !== gap && !w.tower && w.hp < w.maxHp)).toHaveLength(0);
    expect(s.units.some((u) => insideWalls(u)) || s.targets.some((t) => t.kind !== 'tower' && t.hp < t.maxHp)).toBe(true);
  });

  it('troops always land in the open meadow: outside the walls and out of the woods', () => {
    const s = createBattle(3);
    for (const p of [
      { x: 700, y: 200 },
      { x: 10, y: 300 },
      { x: 940, y: 530 },
      { x: 520, y: 360 },
      { x: 60, y: 520 },
    ]) {
      const at = deployPoint(s, p);
      expect(isOutside(at)).toBe(true);
      expect(inWoods(at)).toBe(false);
    }
  });

  it('a tap deploys one squad of the selected card and spends its stock', () => {
    const s = createBattle(1);
    tap(s, cardRect(s, 'archer'));
    expect(s.selected).toBe('archer');
    const card = cardRect(s, 'archer');
    expect(s.units).toHaveLength(0);
    tap(s, { x: 300, y: 400 });
    expect(s.units).toHaveLength(1);
    run(s, STREAM_GAP.archer * UNITS.archer.squad);
    expect(s.units).toHaveLength(UNITS.archer.squad);
    expect(s.units.every((u) => u.kind === 'archer')).toBe(true);
    expect(s.stock.archer).toBe(UNITS.archer.stock - UNITS.archer.squad);
    expect(card.x).toBeLessThan(200);
    expect(card.y).toBeGreaterThan(400);
  });

  it('troops never land under the card tray', () => {
    const s = createBattle(2);
    for (const p of [{ x: 300, y: 530 }, { x: 600, y: 500 }, { x: 80, y: 480 }]) expect(deployPoint(s, p).y).toBeLessThanOrEqual(cardRect(s, 'infantry').y);
  });

  it('a squad marches out in file, not as a blob', () => {
    const s = createBattle(2);
    tap(s, { x: 300, y: 440 });
    run(s, 2.4);
    const [lead, ...rest] = [...s.units].sort((a, b) => a.bornAt - b.bornAt);
    const spans = rest.map((u) => Math.hypot(u.x - lead.x, u.y - lead.y));
    expect(Math.max(...spans)).toBeGreaterThan(28);
  });

  it('holding a finger down keeps troops coming until it lifts', () => {
    const s = createBattle(3);
    handlePointer(s, { phase: 'down', x: 300, y: 440 });
    run(s, 3);
    const held = UNITS.infantry.stock - s.stock.infantry;
    expect(held).toBeGreaterThan(UNITS.infantry.squad + 3);
    handlePointer(s, { phase: 'up', x: 300, y: 440 });
    run(s, 1);
    expect(UNITS.infantry.stock - s.stock.infantry).toBeLessThanOrEqual(held + 1);
  });

  it('troops through a breach spring the hidden trap there', () => {
    const fired = Array.from({ length: 6 }, (_, i) => followTheHand(i + 1).traps.filter((t) => t.firedAt !== null).length);
    expect(Math.max(...fired)).toBeGreaterThan(0);
  });

  it('the result counts every troop that fell', () => {
    const s = followTheHand(3);
    const lost = s.lost.infantry + s.lost.archer + s.lost.rider;
    const sent = UNITS.infantry.stock + UNITS.archer.stock + UNITS.rider.stock - s.stock.infantry - s.stock.archer - s.stock.rider;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThanOrEqual(sent);
  });

  it('the fall of the Town Center gets its star banner, and the result waits for its medal to land', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = followTheHand(seed);
      const banner = s.banners.find((b) => b.kind === 'stars' && b.badges.includes(0));
      expect(banner?.at).toBeGreaterThanOrEqual(s.centerDownAt ?? Infinity);
      expect(s.time).toBeGreaterThanOrEqual(badgeLanding(s, 0) ?? Infinity);
    }
  });

  it('banners queue on the band instead of covering each other', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { banners } = followTheHand(seed);
      banners.slice(1).forEach((b, i) => expect(b.at).toBeGreaterThanOrEqual(banners[i].at + bannerHold(banners[i])));
    }
  });

  it('the hint stops asking for troops once every card is empty', () => {
    const s = createBattle(4);
    for (let i = 0; i < 40 && hasTroops(s); i++) {
      for (const kind of ['infantry', 'archer', 'rider'] as const) tap(s, cardRect(s, kind));
      tap(s, { x: 300, y: 400 });
      run(s, 1.5);
    }
    expect(hasTroops(s)).toBe(false);
    s.idle = 10;
    expect(showHint(s)).toBe(false);
  });

  it('End Battle before any damage counts as a defeat', () => {
    const s = createBattle(1);
    const button = endButton(s);
    tap(s, { x: button.x + 10, y: button.y + 10 });
    expect(s.phase).toBe('lost');
  });

  it('the store opens only once the result card is up', () => {
    const s = followTheHand(2);
    expect(s.phase).toBe('won');
    expect(isStoreTarget(s)).toBe(false);
    run(s, 0);
    for (let t = 0; t < 1.2; t += DT) step(s, DT);
    expect(isStoreTarget(s)).toBe(true);
  });
});
