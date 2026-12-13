import { AD, BATTLE, BOARD, TIMING } from './config';
import { addScreenShake, spawnBurst, spawnFloater } from './effects';
import { HEROES, SKILLS } from './heroes';
import { cellCenter } from './layout';
import { attackOf } from './setup';

import type { GameState, Side, Unit } from './types';

const START_COOLDOWN_SPREAD = 0.4;
const HIT_RADIUS = 14;
const DAMAGE_COLOR = '#ff5a3c';
const HEAL_COLOR = '#6bff7a';
const NUMBER_SIZE = 24;
const SKILL_NUMBER_SIZE = 30;
const NUMBER_RISE = 28;
const DAMAGE_GROUP_SECONDS = 0.24;
const IMPACT_SOUND_GAP = 0.12;
const DEATH_COLOR = '#d9d4e8';
const HIT_COLOR = '#ffffff';
const SMASH_SHAKE = 0.35;
const SEPARATION_STRENGTH = 60;
/** Stop a little inside the range, so units do not flicker at its edge. */
const RANGE_SLACK = 0.9;
const BANNER_HOLD_SHARE = 0.6;

/** Units hold still while the "Fight!" banner is up, then the simulation runs. */
export const BATTLE_START_DELAY = TIMING.fightBannerSeconds * BANNER_HOLD_SHARE;
export const battleLimit = (state: GameState) =>
  state.options.isAd ? AD.battleSeconds : TIMING.battleMaxSeconds;

const opposite = (side: Side): Side => (side === 'player' ? 'enemy' : 'player');

const distance = (first: Unit, second: Unit) =>
  Math.hypot(first.x - second.x, first.y - second.y);

const livingOn = (state: GameState, side: Side) =>
  state.units.filter((unit) => unit.isAlive && unit.side === side);

const nearestEnemy = (state: GameState, unit: Unit) =>
  livingOn(state, opposite(unit.side)).reduce<Unit | null>(
    (best, candidate) =>
      !best || distance(unit, candidate) < distance(unit, best)
        ? candidate
        : best,
    null,
  );

const rollDamage = (state: GameState, amount: number) =>
  Math.round(
    amount *
      state.random.between(
        1 - BATTLE.damageVariance,
        1 + BATTLE.damageVariance,
      ),
  );

// Simultaneous hits share a number beside the fighter, clear of its health bar.
const showDamage = (
  state: GameState,
  target: Unit,
  amount: number,
  isSkill: boolean,
) => {
  const offset = state.random.between(-10, 10);
  const size = isSkill ? SKILL_NUMBER_SIZE : NUMBER_SIZE;
  const recent = state.floaters.find(
    (label) =>
      label.damage?.unitId === target.id && label.age < DAMAGE_GROUP_SECONDS,
  );
  if (recent?.damage) {
    recent.damage.amount += amount;
    recent.text = `-${recent.damage.amount}`;
    recent.size = Math.max(recent.size, size);
    return;
  }
  state.floaters.push({
    x: target.x + (target.side === 'enemy' ? 66 : -66) + offset,
    y: target.y + 6,
    color: DAMAGE_COLOR,
    text: `-${amount}`,
    size,
    age: 0,
    lifetime: 0.45,
    damage: { unitId: target.id, amount },
  });
};

const applyDamage = (
  state: GameState,
  target: Unit,
  amount: number,
  isSkill: boolean,
) => {
  if (!target.isAlive) return;
  // Group simultaneous strikes on the real-time clock, including area hits and ×2 battles.
  if (state.clock >= state.nextImpactSoundAt) {
    state.cues.push(isSkill ? 'sparkle' : 'hit');
    state.nextImpactSoundAt = state.clock + IMPACT_SOUND_GAP;
  }
  target.hp -= amount;
  target.hitFlash = TIMING.hitFlashSeconds;
  target.energy = Math.min(
    BATTLE.maxEnergy,
    target.energy + BATTLE.energyPerHit,
  );
  showDamage(state, target, amount, isSkill);
  if (target.hp > 0) return;
  target.hp = 0;
  target.isAlive = false;
  target.deathAge = 0;
  spawnBurst(state, target.x, target.y, DEATH_COLOR, {
    count: 16,
    speed: 150,
    size: 7,
    lifetime: 0.6,
  });
};

const shoot = (
  state: GameState,
  unit: Unit,
  target: Unit,
  damage: number,
  isSkill: boolean,
) => {
  state.nextId += 1;
  state.projectiles.push({
    id: state.nextId,
    x: unit.x,
    y: unit.y,
    targetId: target.id,
    damage,
    color: HEROES[unit.hero].color,
    isSkill,
  });
};

const castSkill = (state: GameState, unit: Unit, target: Unit) => {
  const stats = HEROES[unit.hero];
  const attack = attackOf(unit);

  if (stats.role === 'melee') {
    const radius = SKILLS.smashRadius * BOARD.pitch;
    livingOn(state, opposite(unit.side))
      .filter((enemy) => distance(unit, enemy) <= radius)
      .forEach((enemy) =>
        applyDamage(
          state,
          enemy,
          rollDamage(state, attack * SKILLS.smashMultiplier),
          true,
        ),
      );
    spawnBurst(state, unit.x, unit.y, stats.color, {
      count: 26,
      speed: 300,
      size: 7,
      lifetime: 0.5,
    });
    addScreenShake(state, SMASH_SHAKE);
    return;
  }

  if (stats.role === 'ranged') {
    livingOn(state, opposite(unit.side))
      .sort((first, second) => distance(unit, first) - distance(unit, second))
      .slice(0, SKILLS.volleyTargets)
      .forEach((enemy) =>
        shoot(
          state,
          unit,
          enemy,
          rollDamage(state, attack * SKILLS.volleyMultiplier),
          true,
        ),
      );
    return;
  }

  const healRadius = SKILLS.healRadius * BOARD.pitch;
  livingOn(state, unit.side)
    .filter((ally) => distance(unit, ally) <= healRadius)
    .forEach((ally) => {
      const healed = Math.min(
        ally.maxHp - ally.hp,
        Math.round(ally.maxHp * SKILLS.healShare),
      );
      ally.hp += healed;
      if (healed > 0) {
        spawnFloater(
          state,
          ally.x,
          ally.y - NUMBER_RISE,
          `+${healed}`,
          HEAL_COLOR,
          NUMBER_SIZE,
        );
      }
    });
  spawnBurst(state, unit.x, unit.y, HEAL_COLOR, {
    count: 20,
    speed: 180,
    size: 6,
    lifetime: 0.6,
  });
  shoot(state, unit, target, rollDamage(state, attack), false);
};

const attack = (state: GameState, unit: Unit, target: Unit) => {
  if (state.options.isAd) {
    unit.strike = {
      at: state.clock,
      angle: Math.atan2(target.y - unit.y, target.x - unit.x),
      isSkill: unit.energy >= BATTLE.maxEnergy,
    };
  }
  if (unit.energy >= BATTLE.maxEnergy) {
    unit.energy = 0;
    castSkill(state, unit, target);
    return;
  }
  unit.energy = Math.min(
    BATTLE.maxEnergy,
    unit.energy + BATTLE.energyPerAttack,
  );
  const damage = rollDamage(state, attackOf(unit));
  if (HEROES[unit.hero].role !== 'melee') {
    shoot(state, unit, target, damage, false);
    return;
  }
  applyDamage(state, target, damage, false);
  spawnBurst(state, target.x, target.y, HIT_COLOR, {
    count: 6,
    speed: 120,
    size: 4,
    lifetime: 0.25,
  });
};

const separate = (state: GameState, unit: Unit, deltaSeconds: number) => {
  const minimum = BATTLE.separation * BOARD.pitch;
  livingOn(state, unit.side).forEach((ally) => {
    if (ally.id === unit.id) return;
    const gap = distance(unit, ally);
    if (gap >= minimum || gap === 0) return;
    const push =
      ((minimum - gap) / minimum) * SEPARATION_STRENGTH * deltaSeconds;
    unit.x += ((unit.x - ally.x) / gap) * push;
    unit.y += ((unit.y - ally.y) / gap) * push;
  });
};

const stepUnit = (state: GameState, unit: Unit, deltaSeconds: number) => {
  const target = nearestEnemy(state, unit);
  if (!target) return;
  const stats = HEROES[unit.hero];
  const range = stats.range * BOARD.pitch;
  const gap = distance(unit, target);
  unit.facing = Math.atan2(target.y - unit.y, target.x - unit.x);
  unit.walking = gap > range;

  if (unit.walking) {
    const step = Math.min(
      stats.speed * deltaSeconds,
      gap - range * RANGE_SLACK,
    );
    unit.x += ((target.x - unit.x) / gap) * step;
    unit.y += ((target.y - unit.y) / gap) * step;
  } else {
    unit.cooldown -= deltaSeconds;
    if (unit.cooldown <= 0) {
      unit.cooldown = stats.cooldownSeconds;
      attack(state, unit, target);
    }
  }
  separate(state, unit, deltaSeconds);
};

const stepProjectiles = (state: GameState, deltaSeconds: number) => {
  state.projectiles = state.projectiles.filter((projectile) => {
    const target = state.units.find((unit) => unit.id === projectile.targetId);
    if (!target?.isAlive) return false;
    const gap = Math.hypot(target.x - projectile.x, target.y - projectile.y);
    if (gap <= HIT_RADIUS) {
      applyDamage(state, target, projectile.damage, projectile.isSkill);
      return false;
    }
    const step = Math.min(BATTLE.projectileSpeed * deltaSeconds, gap);
    projectile.x += ((target.x - projectile.x) / gap) * step;
    projectile.y += ((target.y - projectile.y) / gap) * step;
    return true;
  });
};

const healthShare = (state: GameState, side: Side) =>
  state.units
    .filter((unit) => unit.side === side)
    .reduce((total, unit) => total + unit.hp / unit.maxHp, 0);

/** The side that won, or `null` while both still stand and time remains. */
const battleWinner = (state: GameState): Side | null => {
  if (livingOn(state, 'enemy').length === 0) return 'player';
  if (livingOn(state, 'player').length === 0) return 'enemy';
  if (state.phaseTime - BATTLE_START_DELAY < battleLimit(state)) {
    return null;
  }
  return healthShare(state, 'player') >= healthShare(state, 'enemy')
    ? 'player'
    : 'enemy';
};

const finishBattle = (state: GameState, winner: Side) => {
  const loser = opposite(winner);
  state.phase = 'finishing';
  state.phaseTime = 0;
  state.heartLoser = loser;
  state.projectiles = [];
  state.units.forEach((unit) => {
    unit.walking = false;
  });
};

export const startBattle = (state: GameState) => {
  if (state.phase !== 'prep') return;
  state.cues.push('whoosh');
  state.phase = 'battle';
  state.phaseTime = 0;
  state.drag = null;
  state.battlePressAge = 0;
  state.units.forEach((unit) => {
    const center = cellCenter(unit.cell);
    unit.x = center.x;
    unit.y = center.y;
    unit.facing = unit.side === 'player' ? -Math.PI / 2 : Math.PI / 2;
    unit.energy = 0;
    unit.cooldown = state.random.between(0, START_COOLDOWN_SPREAD);
  });
};

export const stepBattle = (state: GameState, deltaSeconds: number) => {
  state.units.forEach((unit) => {
    unit.hitFlash = Math.max(0, unit.hitFlash - deltaSeconds);
  });
  if (state.phaseTime < BATTLE_START_DELAY) return;

  const elapsed = state.options.isAd
    ? deltaSeconds * AD.combatSpeed
    : deltaSeconds;
  // Repeat the fixed-size step at ×2 so shots and cooldowns behave as at ×1.
  // Only advance the match timer, never the wall clock used for analytics.
  for (let tick = 0; tick < state.battleSpeed; tick += 1) {
    if (tick > 0) state.phaseTime += deltaSeconds;
    state.units
      .filter((unit) => unit.isAlive)
      .forEach((unit) => stepUnit(state, unit, elapsed));
    stepProjectiles(state, elapsed);
    const winner = battleWinner(state);
    if (winner) {
      finishBattle(state, winner);
      break;
    }
  }
};
