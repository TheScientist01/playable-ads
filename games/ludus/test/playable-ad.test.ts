import { expect, it } from 'vitest';

import { BATTLE_START_DELAY } from '../game/battle';
import { CONTROLS, ECONOMY } from '../game/config';
import {
  cellAt,
  cellCenter,
  isPlayerRow,
  summonButtonCenter,
} from '../game/layout';
import { findMergePair } from '../game/prep';
import { handlePointer, startRound, stepGame } from '../game/session';
import { createGame } from '../game/setup';

import type { GameState } from '../game/types';

const round = () => {
  const state = createGame({
    seed: 37,
    difficulty: 'normal',
    startCoins: 18,
    prepSeconds: 60,
    isAd: true,
  });
  startRound(state);
  return state;
};

const advance = (state: GameState, seconds: number) => {
  for (let frame = 0; frame < seconds * 60; frame += 1) stepGame(state, 1 / 60);
};

const merge = (state: GameState) => {
  const pair = findMergePair(state);
  if (!pair) throw new Error('Expected a mergeable pair');
  const [source, target] = pair;
  handlePointer(state, { phase: 'down', x: source.x, y: source.y });
  handlePointer(state, { phase: 'move', x: target.x, y: target.y });
  handlePointer(state, { phase: 'up', x: target.x, y: target.y });
  expect(target.level).toBe(2);
};

it('keeps the recorded rock formation clear of fighters and summon cells', () => {
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    const state = createGame({ ...round().options, difficulty });
    const cells = [...state.units, ...state.rocks].map((piece) => piece.cell);
    const occupied = new Set(cells.map((cell) => `${cell.column}:${cell.row}`));
    expect(occupied.size).toBe(cells.length);
    expect(occupied.has('4:6')).toBe(false);
    expect(state.rocks.some((rock) => !isPlayerRow(rock.cell.row))).toBe(true);
    for (const cell of cells) {
      const { x, y } = cellCenter(cell);
      expect(cellAt(x, y)).toEqual(cell);
    }
  }
});

it('toggles damage text and speeds up combat without changing elapsed real time', () => {
  const state = round();
  handlePointer(state, { phase: 'down', ...CONTROLS.battle });
  expect(
    state.units
      .filter((unit) => unit.side === 'player')
      .every((unit) => unit.facing === -Math.PI / 2),
  ).toBe(true);
  advance(state, 1);
  handlePointer(state, { phase: 'down', ...CONTROLS.numbers });
  handlePointer(state, { phase: 'down', ...CONTROLS.speed });
  handlePointer(state, { phase: 'up', ...CONTROLS.speed });
  advance(state, 0.5);
  expect(state.showNumbers).toBe(false);
  expect(state.phaseTime).toBeCloseTo(2);
  expect(state.clock).toBeCloseTo(1.5);
  handlePointer(state, { phase: 'down', ...CONTROLS.speed });
  expect(state.battleSpeed).toBe(1);
  expect(round().showNumbers).toBe(true);
});

it('plays a merge immediately and one reward when the coins arrive', () => {
  const state = round();
  merge(state);
  expect(state.cues.splice(0)).toEqual(['tap', 'merge']);
  advance(state, 1);
  expect(state.cues.splice(0)).toEqual(['coin']);
  handlePointer(state, { phase: 'down', ...summonButtonCenter });
  handlePointer(state, { phase: 'down', ...summonButtonCenter });
  expect(state.cues.splice(0)).toEqual(['pop']);
  handlePointer(state, { phase: 'down', ...CONTROLS.battle });
  expect(state.cues.splice(0)).toEqual(['whoosh']);
});

it('pays for a second merge, then resolves combat after the heart animation', () => {
  const state = round();
  merge(state);
  expect(state.rocksBroken).toBe(1);
  expect(state.coins).toBe(0);
  advance(state, 1);
  expect(state.coins).toBe(ECONOMY.rockReward);
  handlePointer(state, { phase: 'down', ...summonButtonCenter });
  merge(state);
  expect(state.rocksBroken).toBe(2);
  advance(state, 1);
  handlePointer(state, { phase: 'down', ...summonButtonCenter });
  handlePointer(state, { phase: 'down', ...CONTROLS.battle });
  expect(state.phase).toBe('battle');
  for (let frame = 0; frame < 660 && state.phase === 'battle'; frame += 1)
    stepGame(state, 1 / 60);
  expect(state.units.some((unit) => unit.hp < unit.maxHp)).toBe(true);
  expect(state.phase).toBe('finishing');
  advance(state, 2);
  expect(state.phase).toBe('won');
  expect(state.cues.filter((cue) => cue === 'win')).toHaveLength(1);
  expect(state.enemyHearts).toBe(0);
  expect(round().rocksBroken).toBe(0);
});

it('combines simultaneous hits per fighter without hiding the health bar', () => {
  const state = round();
  handlePointer(state, { phase: 'down', ...CONTROLS.battle });
  state.phaseTime = BATTLE_START_DELAY;
  const [first, second] = state.units;
  state.units.forEach((unit) => {
    unit.cooldown = 1;
  });
  state.projectiles = [first, first, second].map((unit, id) => ({
    id,
    targetId: unit.id,
    x: unit.x,
    y: unit.y,
    damage: 30,
    color: '#ffffff',
    isSkill: false,
  }));
  stepGame(state, 1 / 60);
  expect(state.floaters.map(({ text }) => text)).toEqual(['-60', '-30']);
  expect(state.cues.filter((cue) => cue === 'hit')).toHaveLength(1);
  expect(Math.abs(state.floaters[0].x - first.x)).toBeGreaterThan(50);
  expect(first.hp).toBe(first.maxHp - 60);
});

it('allows a late first payout and still ends an unattended fight', () => {
  const state = round();
  advance(state, state.prepRemaining - 0.25);
  merge(state);
  advance(state, 2);
  expect(state.phase).toBe('prep');
  expect(state.coins).toBe(ECONOMY.rockReward);
  advance(state, 15);
  expect(state.phase).toBe('lost');
  expect(state.cues.filter((cue) => cue === 'lose')).toHaveLength(1);
});

it('keeps the second late rock payout spendable before automatic battle', () => {
  const state = round();
  merge(state);
  advance(state, 1);
  handlePointer(state, { phase: 'down', ...summonButtonCenter });
  advance(state, state.prepRemaining - 0.25);
  merge(state);
  expect(state.rocksBroken).toBe(2);
  advance(state, 2);
  expect(state.phase).toBe('prep');
  expect(state.coins).toBe(ECONOMY.rockReward);
  handlePointer(state, { phase: 'down', ...summonButtonCenter });
  expect(state.summonCount).toBe(2);
  expect(state.coins).toBe(0);
  advance(state, 3);
  expect(state.phase).toBe('battle');
});

it('finishes in 15–25 seconds with a two-second pause before each move', () => {
  const state = round();
  for (let pair = 0; pair < 2; pair += 1) {
    advance(state, 2);
    merge(state);
    advance(state, 2);
    handlePointer(state, { phase: 'down', ...summonButtonCenter });
  }
  advance(state, 2);
  handlePointer(state, { phase: 'down', ...CONTROLS.battle });
  while (state.clock < 25 && state.phase !== 'won' && state.phase !== 'lost') {
    stepGame(state, 1 / 60);
  }
  expect(state.phase).toBe('won');
  expect(state.clock).toBeGreaterThanOrEqual(15);
  expect(state.clock).toBeLessThanOrEqual(25);
});
