import { clamp01, easeInOutQuad } from '../../../runtime/easing';

import { REVEAL } from './config';

import type { GameState } from './types';

/** Keep the before/after comparison purely visual, including the frozen last frame. */
export const revealFrame = (state: GameState) => {
  if (!state.options.isAd) return null;
  if (state.phase === 'done') return { panelExit: 1, sweep: 1 };
  if (state.phase !== 'finishing') return null;
  return {
    panelExit: easeInOutQuad(clamp01(state.phaseTime / REVEAL.panelSeconds)),
    sweep: easeInOutQuad(
      clamp01((state.phaseTime - REVEAL.sweepStart) / REVEAL.sweepSeconds),
    ),
  };
};
