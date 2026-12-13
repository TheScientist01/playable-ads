import { createRandom } from '../../../runtime/random';

import { AD, BATTLE, HEARTS } from './config';
import { HEROES, type HeroId } from './heroes';
import { cellCenter, isSameCell } from './layout';

import type {
  Cell,
  Difficulty,
  GameOptions,
  GameState,
  Rock,
  Side,
  Unit,
} from './types';

type Placement = { hero: HeroId; level: number; cell: Cell };

/**
 * Your half at the start: two heroes and three rocks, laid out so the tutorial's first merge
 * lands next to the one-hit rock and pays out a summon straight away.
 */
const PLAYER_START: Placement[] = [
  { hero: 'volkov', level: 1, cell: { column: 1, row: 5 } },
  { hero: 'alice', level: 1, cell: { column: 3, row: 6 } },
];

const ROCKS_START: { cell: Cell; counter: number }[] = [
  { cell: { column: 2, row: 5 }, counter: 1 },
  { cell: { column: 4, row: 7 }, counter: 1 },
  { cell: { column: 0, row: 7 }, counter: 2 },
];

// Leave both scripted summon destinations open. The two one-hit rocks still
// fund the first two merges; the flanking rocks need repeated adjacent merges.
const AD_ROCKS = [
  [1, 3, 1, 0, 0],
  [4, 0, 0, 0, 4],
  [1, 0, 0, 3, 0],
  [6, 0, 0, 0, 4],
  [4, 0, 0, 0, 6],
  [3, 0, 1, 0, 3],
  [4, 6, 0, 0, 0],
  [0, 0, 3, 3, 1],
].flatMap((line, row) =>
  line.flatMap((counter, column) =>
    counter ? [{ cell: { column, row }, counter }] : [],
  ),
);

/** The first summon is scripted: the partner of the starting Volkov, one drag away. */
export const TUTORIAL_SUMMON: Placement = {
  hero: 'volkov',
  level: 1,
  cell: { column: 2, row: 4 },
};

/** The rival's army; row 3 is their front line. Tuned in `test/balance.test.ts`. */
const ENEMY_LINEUPS: Record<Difficulty, Placement[]> = {
  easy: [
    { hero: 'volkov', level: 2, cell: { column: 2, row: 3 } },
    { hero: 'alice', level: 1, cell: { column: 1, row: 1 } },
    { hero: 'ghostCat', level: 1, cell: { column: 3, row: 1 } },
  ],
  normal: [
    { hero: 'volkov', level: 2, cell: { column: 2, row: 3 } },
    { hero: 'volkov', level: 1, cell: { column: 4, row: 3 } },
    { hero: 'alice', level: 2, cell: { column: 1, row: 1 } },
    { hero: 'ghostCat', level: 1, cell: { column: 3, row: 1 } },
  ],
  hard: [
    { hero: 'volkov', level: 2, cell: { column: 2, row: 3 } },
    { hero: 'volkov', level: 2, cell: { column: 0, row: 3 } },
    { hero: 'alice', level: 2, cell: { column: 1, row: 1 } },
    { hero: 'ghostCat', level: 2, cell: { column: 3, row: 1 } },
  ],
};

const AD_RIVALS: Record<Difficulty, Placement[]> = {
  easy: ENEMY_LINEUPS.easy.slice(0, 2),
  normal: ENEMY_LINEUPS.easy,
  hard: [
    ...ENEMY_LINEUPS.easy,
    { hero: 'volkov', level: 1, cell: { column: 4, row: 3 } },
  ],
};

const levelMultiplier = (level: number) => BATTLE.levelGrowth ** (level - 1);

export const maxHpOf = (hero: HeroId, level: number) =>
  Math.round(HEROES[hero].maxHp * levelMultiplier(level));

export const attackOf = (unit: Pick<Unit, 'hero' | 'level'>) =>
  HEROES[unit.hero].attack * levelMultiplier(unit.level);

export const createUnit = (
  state: Pick<GameState, 'nextId' | 'random'>,
  placement: Placement,
  side: Side,
): Unit => {
  const center = cellCenter(placement.cell);
  const maxHp = maxHpOf(placement.hero, placement.level);
  state.nextId += 1;
  return {
    id: state.nextId,
    hero: placement.hero,
    side,
    level: placement.level,
    cell: { ...placement.cell },
    x: center.x,
    y: center.y,
    hp: maxHp,
    maxHp,
    energy: 0,
    cooldown: 0,
    isAlive: true,
    popAge: Number.POSITIVE_INFINITY,
    hitFlash: 0,
    deathAge: 0,
    bobPhase: state.random.between(0, Math.PI * 2),
  };
};

const createRock = (
  state: Pick<GameState, 'nextId'>,
  cell: Cell,
  counter: number,
): Rock => {
  state.nextId += 1;
  return {
    id: state.nextId,
    cell: { ...cell },
    counter,
    shake: 0,
    isBroken: false,
    breakAge: 0,
  };
};

export const createGame = (settings: GameOptions): GameState => {
  const options = settings.isAd
    ? { ...settings, prepSeconds: AD.prepSeconds, startCoins: 0 }
    : settings;
  const allies = options.isAd
    ? [...PLAYER_START, TUTORIAL_SUMMON]
    : PLAYER_START;
  const rivals = options.isAd ? AD_RIVALS : ENEMY_LINEUPS;
  const state: GameState = {
    options,
    random: createRandom(options.seed),
    cues: [],
    nextImpactSoundAt: 0,
    clock: 0,
    phase: 'ready',
    phaseTime: 0,
    battleSpeed: 1,
    showNumbers: true,
    prepRemaining: options.prepSeconds,
    coins: options.startCoins,
    units: [],
    rocks: [],
    projectiles: [],
    floaters: [],
    particles: [],
    coinFlights: [],
    drag: null,
    tutorial: options.isAd ? 'merge' : 'summon',
    idleTime: 0,
    rockHintAge: 0,
    nextId: 0,
    summonCount: 0,
    mergeCount: 0,
    rocksBroken: 0,
    playerHearts: HEARTS.player,
    enemyHearts: HEARTS.enemy,
    heartLoser: null,
    screenShake: 0,
    summonPressAge: Number.POSITIVE_INFINITY,
    battlePressAge: Number.POSITIVE_INFINITY,
  };

  state.units = [
    ...allies.map((placement) => createUnit(state, placement, 'player')),
    ...rivals[options.difficulty].map((placement) =>
      createUnit(state, placement, 'enemy'),
    ),
  ];
  const rocks = options.isAd
    ? AD_ROCKS.filter(
        ({ cell }) => !state.units.some((unit) => isSameCell(unit.cell, cell)),
      )
    : ROCKS_START;
  state.rocks = rocks.map(({ cell, counter }) =>
    createRock(state, cell, counter),
  );

  return state;
};
