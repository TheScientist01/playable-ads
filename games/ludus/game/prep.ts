import { AD, ECONOMY, PAIR_BIAS } from './config';
import { addScreenShake, spawnBurst, spawnFloater } from './effects';
import { HERO_IDS, type HeroId } from './heroes';
import {
  cellCenter,
  isPlayerRow,
  isSameCell,
  neighbourCells,
  playerCells,
} from './layout';
import { createUnit, maxHpOf, TUTORIAL_SUMMON } from './setup';

import type { Cell, GameState, Rock, Unit } from './types';

const SUMMON_LEVEL = 1;
const SPARK_COLOR = '#fff3b0';
const MERGE_COLOR = '#ffd23f';
const ROCK_CHIP_COLOR = '#9aa77a';
const ROCK_SHARD_COLOR = '#6f8a47';
const LEVEL_UP_COLOR = '#7cf27a';
const LEVEL_UP_SIZE = 28;
const LEVEL_UP_RISE = 34;
const ROCK_BREAK_SHAKE = 0.6;

export const livingPlayerUnits = (state: GameState) =>
  state.units.filter((unit) => unit.side === 'player' && unit.isAlive);

export const unitAt = (state: GameState, cell: Cell) =>
  state.units.find(
    (unit) =>
      unit.isAlive && unit.side === 'player' && isSameCell(unit.cell, cell),
  );

const rockAt = (state: GameState, cell: Cell) =>
  state.rocks.find((rock) => !rock.isBroken && isSameCell(rock.cell, cell));

export const isCellFree = (state: GameState, cell: Cell) =>
  isPlayerRow(cell.row) && !unitAt(state, cell) && !rockAt(state, cell);

export const freePlayerCells = (state: GameState) =>
  playerCells().filter((cell) => isCellFree(state, cell));

export const canSummon = (state: GameState) =>
  state.phase === 'prep' &&
  state.coins >= ECONOMY.summonCost &&
  freePlayerCells(state).length > 0;

export const canMerge = (source: Unit, target: Unit) =>
  source.id !== target.id &&
  source.side === 'player' &&
  target.side === 'player' &&
  source.isAlive &&
  target.isAlive &&
  source.hero === target.hero &&
  source.level === target.level;

/** Coins still flying from a broken rock — the player is not out of resources yet. */
export const hasPendingCoins = (state: GameState) =>
  state.coinFlights.some((flight) => !flight.isCredited);

/**
 * A mergeable pair, preferring one whose target stands next to a rock (the merge that also pays).
 * Returns `[source, target]`: drag the first onto the second.
 */
export const findMergePair = (state: GameState): [Unit, Unit] | null => {
  const units = livingPlayerUnits(state);
  const pairs = units.flatMap((source) =>
    units
      .filter((target) => canMerge(source, target))
      .map((target): [Unit, Unit] => [source, target]),
  );
  const paying = pairs.find(([, target]) =>
    neighbourCells(target.cell).some((cell) => rockAt(state, cell)),
  );
  return paying ?? pairs[0] ?? null;
};

/** Heroes whose level-1 copies on the board are an odd number: one more summon makes a pair. */
const unpairedSummonHeroes = (state: GameState): HeroId[] =>
  HERO_IDS.filter(
    (hero) =>
      livingPlayerUnits(state).filter(
        (unit) => unit.hero === hero && unit.level === SUMMON_LEVEL,
      ).length %
        2 ===
      1,
  );

const firstSummon = (state: GameState) =>
  state.options.isAd
    ? { hero: 'alice' as const, cell: { column: 4, row: 6 } }
    : TUTORIAL_SUMMON;

const pickSummonHero = (state: GameState): HeroId => {
  if (state.summonCount === 0) return firstSummon(state).hero;
  const unpaired = unpairedSummonHeroes(state);
  if (unpaired.length > 0 && state.random.next() < PAIR_BIAS) {
    return state.random.pick(unpaired);
  }
  return state.random.pick(HERO_IDS);
};

const pickSummonCell = (state: GameState): Cell => {
  const preferred = firstSummon(state).cell;
  if (state.summonCount === 0 && isCellFree(state, preferred)) {
    return preferred;
  }
  return state.random.pick(freePlayerCells(state));
};

export const summon = (state: GameState) => {
  if (!canSummon(state)) return false;
  state.cues.push('pop');

  const unit = createUnit(
    state,
    {
      hero: pickSummonHero(state),
      level: SUMMON_LEVEL,
      cell: pickSummonCell(state),
    },
    'player',
  );
  unit.popAge = 0;
  state.units.push(unit);
  state.coins -= ECONOMY.summonCost;
  state.summonCount += 1;
  state.summonPressAge = 0;
  spawnBurst(state, unit.x, unit.y, SPARK_COLOR, {
    count: 14,
    speed: 160,
    size: 5,
    lifetime: 0.45,
  });
  if (state.tutorial === 'summon') state.tutorial = 'merge';
  return true;
};

const breakRock = (state: GameState, rock: Rock) => {
  const center = cellCenter(rock.cell);
  rock.isBroken = true;
  rock.breakAge = 0;
  state.rocksBroken += 1;
  if (state.options.isAd && state.rocksBroken <= 2) {
    state.prepRemaining = Math.max(state.prepRemaining, AD.payoutGraceSeconds);
  }
  state.coinFlights.push({
    fromX: center.x,
    fromY: center.y,
    age: 0,
    amount: ECONOMY.rockReward,
    isCredited: false,
  });
  spawnBurst(state, center.x, center.y, ROCK_SHARD_COLOR, {
    count: 18,
    speed: 260,
    size: 8,
    lifetime: 0.7,
    hasGravity: true,
  });
  addScreenShake(state, ROCK_BREAK_SHAKE);
};

export const hitRock = (state: GameState, rock: Rock) => {
  if (rock.isBroken) return;
  const center = cellCenter(rock.cell);
  rock.counter -= 1;
  rock.shake = 1;
  spawnBurst(state, center.x, center.y, ROCK_CHIP_COLOR, {
    count: 8,
    speed: 140,
    size: 5,
    lifetime: 0.4,
    hasGravity: true,
  });
  if (rock.counter <= 0) breakRock(state, rock);
};

/** Drag `source` onto `target`: the target levels up, the source is consumed, rocks around crack. */
export const mergeUnits = (state: GameState, source: Unit, target: Unit) => {
  if (!canMerge(source, target)) return false;
  state.cues.push('merge');

  state.units = state.units.filter((unit) => unit.id !== source.id);
  target.level += 1;
  target.maxHp = maxHpOf(target.hero, target.level);
  target.hp = target.maxHp;
  target.popAge = 0;
  state.mergeCount += 1;

  spawnBurst(state, target.x, target.y, MERGE_COLOR, {
    count: 22,
    speed: 220,
    size: 6,
    lifetime: 0.6,
  });
  spawnFloater(
    state,
    target.x,
    target.y - LEVEL_UP_RISE,
    `${target.level}`,
    LEVEL_UP_COLOR,
    LEVEL_UP_SIZE,
  );
  neighbourCells(target.cell)
    .map((cell) => rockAt(state, cell))
    .forEach((rock) => rock && hitRock(state, rock));

  if (state.tutorial !== 'free') {
    state.tutorial = 'free';
    state.rockHintAge = 0;
  }
  return true;
};

export const moveUnit = (state: GameState, unit: Unit, cell: Cell) => {
  if (!isCellFree(state, cell)) return false;
  unit.cell = { ...cell };
  return true;
};
