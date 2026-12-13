import { CONTROLS, TIMING } from './config';
import { summonButtonCenter } from './layout';
import { canSummon, findMergePair, hasPendingCoins } from './prep';

import type { GameState } from './types';
import type { Point } from '../../../runtime/types';

/** Which line of copy a hint shows (`hint.<kind>` in translations). */
export type HintKind = 'summon' | 'merge' | 'rocks' | 'battle';

/**
 * The playable-ad hand: a tap on a button, a drag from one hero onto its pair, or just a line
 * of text. Shown during the scripted first moves, when the player is out of moves, and after a
 * few idle seconds.
 */
export type Hint =
  | { kind: HintKind; gesture: 'tap'; at: Point }
  | { kind: HintKind; gesture: 'drag'; from: Point; to: Point }
  | { kind: HintKind; gesture: 'none' };

const battleButtonCenter: Point = {
  x: CONTROLS.battle.x,
  y: CONTROLS.battle.y,
};

const summonHint: Hint = {
  kind: 'summon',
  gesture: 'tap',
  at: summonButtonCenter,
};
const battleHint: Hint = {
  kind: 'battle',
  gesture: 'tap',
  at: battleButtonCenter,
};

const mergeHint = (state: GameState): Hint | null => {
  const pair = findMergePair(state);
  if (!pair) return null;
  const [source, target] = pair;
  return {
    kind: 'merge',
    gesture: 'drag',
    from: { x: source.x, y: source.y },
    to: { x: target.x, y: target.y },
  };
};

/** Out of coins, nothing to merge, no coins on the way: the only move left is Battle. */
export const isOutOfMoves = (state: GameState) =>
  !canSummon(state) && !findMergePair(state) && !hasPendingCoins(state);

export const currentHint = (state: GameState): Hint | null => {
  if (state.phase !== 'prep' || state.drag) return null;

  if (state.tutorial === 'summon') return summonHint;
  if (state.tutorial === 'merge') return mergeHint(state) ?? summonHint;

  if (state.options.isAd) {
    if (hasPendingCoins(state)) return { kind: 'rocks', gesture: 'none' };
    if (canSummon(state)) return summonHint;
    return mergeHint(state) ?? battleHint;
  }

  if (state.rockHintAge < TIMING.rockHintSeconds) {
    return { kind: 'rocks', gesture: 'none' };
  }
  if (isOutOfMoves(state)) return battleHint;
  if (state.idleTime < TIMING.idleHintSeconds) return null;
  return mergeHint(state) ?? (canSummon(state) ? summonHint : battleHint);
};
