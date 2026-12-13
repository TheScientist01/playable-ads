import {
  battleLimit,
  BATTLE_START_DELAY,
  startBattle,
  stepBattle,
} from './battle';
import { CONTROLS, TIMING } from './config';
import { spawnBurst, stepEffects } from './effects';
import {
  cellAt,
  cellCenter,
  heartCenter,
  isInBattleButton,
  isInSummonButton,
  isPlayerRow,
  lostHeartIndex,
} from './layout';
import {
  canMerge,
  livingPlayerUnits,
  mergeUnits,
  moveUnit,
  summon,
  unitAt,
} from './prep';

import type { GameState, Phase, Side } from './types';
import type { GamePointerEvent } from '../../../runtime/types';

/** Prep-phase units glide to their cell at this rate (per second, exponential). */
const SNAP_RATE = 18;
const HEART_BURST_COLOR = '#ff3b47';
/** The heart shatters this far into `finishing`. */
export const HEART_SHATTER_AT = 0.45;

export const startRound = (state: GameState) => {
  if (state.phase !== 'ready') return;
  state.phase = 'prep';
  state.phaseTime = 0;
  state.idleTime = 0;
};

const snapUnitsToCells = (state: GameState, deltaSeconds: number) => {
  const blend = Math.min(1, deltaSeconds * SNAP_RATE);
  state.units.forEach((unit) => {
    if (state.drag?.unitId === unit.id) return;
    const center = cellCenter(unit.cell);
    unit.x += (center.x - unit.x) * blend;
    unit.y += (center.y - unit.y) * blend;
  });
};

const heartsOf = (state: GameState, side: Side) =>
  side === 'player' ? state.playerHearts : state.enemyHearts;

const shatterHeart = (state: GameState, side: Side) => {
  const center = heartCenter(side, lostHeartIndex(side, heartsOf(state, side)));
  spawnBurst(state, center.x, center.y, HEART_BURST_COLOR, {
    count: 18,
    speed: 200,
    size: 6,
    lifetime: 0.7,
    hasGravity: true,
  });
  if (side === 'player') state.playerHearts -= 1;
  else state.enemyHearts -= 1;
};

const stepFinishing = (state: GameState, previousTime: number) => {
  const loser = state.heartLoser;
  if (!loser) return;
  if (previousTime < HEART_SHATTER_AT && state.phaseTime >= HEART_SHATTER_AT) {
    shatterHeart(state, loser);
  }
  if (state.phaseTime >= TIMING.finishSeconds) {
    state.phase = loser === 'enemy' ? 'won' : 'lost';
    state.cues.push(state.phase === 'won' ? 'win' : 'lose');
    state.phaseTime = 0;
  }
};

const stepPrep = (state: GameState, deltaSeconds: number) => {
  state.prepRemaining = Math.max(0, state.prepRemaining - deltaSeconds);
  state.idleTime += deltaSeconds;
  if (state.tutorial === 'free') state.rockHintAge += deltaSeconds;
  snapUnitsToCells(state, deltaSeconds);
  if (state.prepRemaining <= 0) startBattle(state);
};

type PhaseStep = (
  state: GameState,
  deltaSeconds: number,
  previousTime: number,
) => void;

const PHASE_STEPS: Partial<Record<Phase, PhaseStep>> = {
  prep: stepPrep,
  battle: stepBattle,
  finishing: (state, _deltaSeconds, previousTime) =>
    stepFinishing(state, previousTime),
};

export const stepGame = (state: GameState, deltaSeconds: number) => {
  const previousTime = state.phaseTime;
  state.clock += deltaSeconds;
  state.phaseTime += deltaSeconds;
  state.summonPressAge += deltaSeconds;
  state.battlePressAge += deltaSeconds;
  state.units.forEach((unit) => {
    unit.popAge += deltaSeconds;
    if (state.options.isAd && state.phase === 'finishing') {
      unit.hitFlash = Math.max(0, unit.hitFlash - deltaSeconds);
    }
    if (!unit.isAlive) unit.deathAge += deltaSeconds;
  });
  state.rocks.forEach((rock) => {
    rock.shake = Math.max(
      0,
      rock.shake - deltaSeconds / TIMING.rockShakeSeconds,
    );
    if (rock.isBroken) rock.breakAge += deltaSeconds;
  });

  PHASE_STEPS[state.phase]?.(state, deltaSeconds, previousTime);
  stepEffects(state, deltaSeconds);
};

const dropDraggedUnit = (state: GameState, x: number, y: number) => {
  const drag = state.drag;
  state.drag = null;
  const unit = livingPlayerUnits(state).find(
    (candidate) => candidate.id === drag?.unitId,
  );
  const cell = cellAt(x, y);
  if (!unit || !cell || !isPlayerRow(cell.row)) return;

  const target = unitAt(state, cell);
  if (target && canMerge(unit, target)) {
    mergeUnits(state, unit, target);
    return;
  }
  if (!target) moveUnit(state, unit, cell);
};

const toggleBattleControl = (state: GameState, event: GamePointerEvent) => {
  const hit = (button: typeof CONTROLS.speed | typeof CONTROLS.numbers) =>
    Math.abs(event.x - button.x) <= button.width / 2 &&
    Math.abs(event.y - button.y) <= button.height / 2;
  if (hit(CONTROLS.speed)) state.battleSpeed = state.battleSpeed === 1 ? 2 : 1;
  else if (hit(CONTROLS.numbers)) state.showNumbers = !state.showNumbers;
  else return;
  state.cues.push('tap');
};

export const handlePointer = (state: GameState, event: GamePointerEvent) => {
  if (state.phase === 'battle' && event.phase === 'down') {
    toggleBattleControl(state, event);
    return;
  }
  if (state.phase !== 'prep') return;
  state.idleTime = 0;

  if (event.phase === 'cancel') {
    state.drag = null;
    return;
  }
  if (event.phase === 'move') {
    if (state.drag) {
      state.drag.x = event.x;
      state.drag.y = event.y;
    }
    return;
  }
  if (event.phase === 'up') {
    if (state.drag) dropDraggedUnit(state, event.x, event.y);
    return;
  }

  if (isInSummonButton(event.x, event.y)) {
    summon(state);
    return;
  }
  if (isInBattleButton(event.x, event.y)) {
    startBattle(state);
    return;
  }
  const cell = cellAt(event.x, event.y);
  const unit = cell && unitAt(state, cell);
  if (unit) {
    state.cues.push('tap');
    state.drag = { unitId: unit.id, x: event.x, y: event.y };
  }
};

/** Seconds the timer pill shows: prep countdown, then the battle clock. */
export const timerSeconds = (state: GameState) => {
  if (state.phase === 'ready') return state.options.prepSeconds;
  if (state.phase === 'prep') return state.prepRemaining;
  if (state.phase === 'battle') {
    return Math.max(
      0,
      battleLimit(state) - Math.max(0, state.phaseTime - BATTLE_START_DELAY),
    );
  }
  return 0;
};
