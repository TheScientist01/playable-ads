/**
 * When a tap stops playing and starts opening the store. A playable ad hands the player to the
 * store "after some point": at the end of the round always, and — when `afterInteractions` is set
 * — after that many taps even mid-round. Once armed, the next tap is the store click.
 */
export type RedirectGate = {
  /**
   * Call on every tap. Returns `true` when this tap must open the store instead of reaching the
   * game (the gate was already armed); otherwise counts it and lets it through.
   */
  onTap: () => boolean;
  /** Arm now (the round ended). */
  arm: () => void;
  isArmed: () => boolean;
  reset: () => void;
};

export const createRedirectGate = (afterInteractions: number): RedirectGate => {
  let taps = 0;
  let isArmed = false;
  return {
    onTap: () => {
      if (isArmed) return true;
      taps += 1;
      if (afterInteractions > 0 && taps >= afterInteractions) isArmed = true;
      return false;
    },
    arm: () => {
      isArmed = true;
    },
    isArmed: () => isArmed,
    reset: () => {
      taps = 0;
      isArmed = false;
    },
  };
};
