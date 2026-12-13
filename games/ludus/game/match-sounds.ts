import dataUrl from '../assets/real/match-sounds.mp3?inline';

import type { SoundSprite } from '../../../runtime/sound';

/** [start, duration] in seconds. Each window includes its decay and a silent guard. */
export const MATCH_SOUNDS = {
  dataUrl,
  clips: {
    tap: [0.04, 0.36],
    pop: [0.48, 0.83],
    merge: [1.4, 0.96],
    coin: [2.45, 1.04],
    whoosh: [3.58, 0.95],
    hit: [4.62, 0.59],
    sparkle: [5.3, 0.77],
    win: [6.16, 1.73],
    lose: [7.98, 1.54],
  },
} as const satisfies SoundSprite;
