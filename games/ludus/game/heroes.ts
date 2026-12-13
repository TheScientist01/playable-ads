/**
 * The heroes of the arena. Art is the real LUDUS card art (bundled crops, replaceable in
 * settings); the stats are the mini-game's own, tuned in `test/balance.test.ts`.
 */

export const HERO_IDS = ['volkov', 'alice', 'ghostCat'] as const;

export type HeroId = (typeof HERO_IDS)[number];

/** melee walks in and hits; ranged shoots; support shoots and heals with its skill. */
export type HeroRole = 'melee' | 'ranged' | 'support';

export type HeroStats = {
  role: HeroRole;
  maxHp: number;
  attack: number;
  /** In board pitches (tile centre-to-centre). */
  range: number;
  cooldownSeconds: number;
  /** Logical px per second. */
  speed: number;
  /** Projectile and skill colour. */
  color: string;
  /** Letter drawn when the portrait has not loaded. */
  initial: string;
};

export const HEROES: Record<HeroId, HeroStats> = {
  volkov: {
    role: 'melee',
    maxHp: 900,
    attack: 58,
    range: 1.1,
    cooldownSeconds: 0.85,
    speed: 95,
    color: '#ffb347',
    initial: 'V',
  },
  alice: {
    role: 'ranged',
    maxHp: 480,
    attack: 64,
    range: 3.2,
    cooldownSeconds: 1,
    speed: 70,
    color: '#c56bff',
    initial: 'A',
  },
  ghostCat: {
    role: 'support',
    maxHp: 600,
    attack: 42,
    range: 2.6,
    cooldownSeconds: 0.9,
    speed: 75,
    color: '#5ef08a',
    initial: 'G',
  },
};

export const SKILLS = {
  /** melee: hits everyone around it. */
  smashRadius: 1.35,
  smashMultiplier: 2.4,
  /** ranged: one projectile into each of the nearest enemies. */
  volleyTargets: 3,
  volleyMultiplier: 1.7,
  /** support: heals allies around it by a share of their max HP. */
  healRadius: 2,
  healShare: 0.3,
} as const;
