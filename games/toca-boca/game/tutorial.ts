import { FURNITURE_IDS } from './catalog';
import { HUD, ROOM, TIMING } from './config';
import { cardCenter, tabCenter } from './layout';
import { canFinish, isCozy, isPlaced } from './room';

import type { GameState } from './types';
import type { Point } from '../../../runtime/types';

/** Which line of copy a hint shows (`hint.<kind>` in translations). */
export type HintKind = 'drag' | 'more' | 'done';

export type Hint =
  | { kind: HintKind; gesture: 'tap'; at: Point }
  | { kind: HintKind; gesture: 'drag'; from: Point; to: Point };

const ROOM_DROP: Point = {
  x: (ROOM.left + ROOM.right) / 2,
  y: ROOM.standMin - 60,
};
const DONE: Point = { x: HUD.done.x, y: HUD.done.y };

/** The next furniture set still in the panel, as a drag from its card into the room. */
const nextPieceHint = (state: GameState, kind: HintKind): Hint => {
  if (state.tab !== 'furniture') {
    return { kind, gesture: 'tap', at: tabCenter('furniture') };
  }
  const index = Math.max(
    0,
    FURNITURE_IDS.findIndex((piece) => !isPlaced(state, piece)),
  );
  const first = state.placed[0];
  const to = state.options.isAd
    ? { ...ROOM_DROP, x: first && first.x < ROOM_DROP.x ? 390 : 150 }
    : ROOM_DROP;
  return { kind, gesture: 'drag', from: cardCenter(index), to };
};

/**
 * The playable-ad hand: drag the first set in, then — after a few idle seconds — the next one;
 * once the room is cozy, the check button.
 */
export const currentHint = (state: GameState): Hint | null => {
  if (state.phase !== 'playing' || state.drag) return null;
  if (!state.hasPlacedOnce) return nextPieceHint(state, 'drag');
  if (state.options.isAd && canFinish(state)) {
    return state.idleTime >= TIMING.idleHintSeconds
      ? { kind: 'done', gesture: 'tap', at: DONE }
      : null;
  }
  if (isCozy(state) && canFinish(state)) {
    return state.cozyAge > TIMING.bannerSeconds ||
      state.idleTime > TIMING.idleHintSeconds
      ? { kind: 'done', gesture: 'tap', at: DONE }
      : null;
  }
  if (state.idleTime < TIMING.idleHintSeconds) return null;
  return nextPieceHint(state, 'more');
};
