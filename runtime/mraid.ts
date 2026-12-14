/**
 * MRAID: the API ad containers (AppLovin, ironSource, Unity Ads, Mintegral, Vungle) inject as
 * `window.mraid`. A playable must not start before the container is `ready` and should pause while
 * it is not viewable. Outside a container both helpers are no-ops that run immediately.
 */

type MraidEvent = 'ready' | 'viewableChange';

type Mraid = {
  getState: () => string;
  isViewable: () => boolean;
  setOrientationProperties?: (properties: {
    allowOrientationChange: boolean;
    forceOrientation: 'portrait' | 'landscape' | 'none';
  }) => void;
  addEventListener: (
    event: MraidEvent,
    listener: (value?: boolean) => void,
  ) => void;
};

const mraidOf = (): Mraid | null => {
  if (typeof window === 'undefined') return null;
  return (window as Window & { mraid?: Mraid }).mraid ?? null;
};

/** Runs `start` once the ad container is ready and the ad is on screen. */
export const whenAdReady = (start: () => void) => {
  const mraid = mraidOf();
  if (!mraid) {
    start();
    return;
  }
  const startWhenViewable = () => {
    if (mraid.isViewable()) {
      start();
      return;
    }
    let hasStarted = false;
    mraid.addEventListener('viewableChange', (isViewable) => {
      if (!isViewable || hasStarted) return;
      hasStarted = true;
      start();
    });
  };
  if (mraid.getState() === 'loading') {
    mraid.addEventListener('ready', startWhenViewable);
    return;
  }
  startWhenViewable();
};

/** Asks the container to show the ad in landscape; containers without the call ignore it. */
export const requestLandscape = () => {
  mraidOf()?.setOrientationProperties?.({
    allowOrientationChange: true,
    forceOrientation: 'landscape',
  });
};

/** Calls `listener(isViewable)` whenever the container shows or hides the ad. */
export const onAdViewableChange = (listener: (isViewable: boolean) => void) => {
  mraidOf()?.addEventListener('viewableChange', (isViewable) =>
    listener(Boolean(isViewable)),
  );
};
