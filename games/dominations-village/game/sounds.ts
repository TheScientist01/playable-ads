import dataUrl from '../assets/village-sounds.mp3?inline';

import type { SoundSprite } from '../../../runtime/sound';

/** [start, duration] in seconds. Each window includes its decay and a silent guard. */
export const VILLAGE_SOUNDS = {
  dataUrl,
  clips: {
    music: [0.02, 18.18],
    tap: [18.28, 0.54],
    hit: [18.9, 0.46],
    whoosh: [19.44, 0.36],
    boom: [19.88, 1.64],
    coin: [21.6, 0.64],
    merge: [22.32, 0.94],
    sparkle: [23.34, 0.94],
    win: [24.36, 1.84],
    lose: [26.28, 0.94],
    pop: [27.3, 0.2],
  },
} as const satisfies SoundSprite;
