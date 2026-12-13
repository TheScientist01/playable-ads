/**
 * The game's store pages and the click that opens them. A mini-game never calls a backend: it ends
 * on this click. Inside an ad network the click must go through that network's own API (that is
 * how the network counts the install click); on a webshop it is an ordinary link.
 */

export type StoreLinks = {
  appStore: string;
  googlePlay: string;
};

export type Platform = 'ios' | 'android' | 'other';

export type StoreChannel = 'meta' | 'google' | 'tiktok' | 'mraid' | 'web';

type AdWindow = Window & {
  FbPlayableAd?: { onCTAClick: () => void };
  ExitApi?: { exit: () => void };
  playableSDK?: { openAppStore: () => void };
  mraid?: { open: (url: string) => void };
};

const ANDROID = /android/i;
const IOS = /iphone|ipad|ipod/i;
/** iPadOS reports itself as a Mac; a touch screen gives it away. */
const MAC = /macintosh/i;

export const detectPlatform = (
  userAgent: string,
  maxTouchPoints = 0,
): Platform => {
  if (ANDROID.test(userAgent)) return 'android';
  if (IOS.test(userAgent) || (MAC.test(userAgent) && maxTouchPoints > 1)) {
    return 'ios';
  }
  return 'other';
};

/** The store for the player's device; a desktop gets the App Store page (it opens in any browser). */
export const storeUrlFor = (links: StoreLinks, platform: Platform) =>
  platform === 'android'
    ? links.googlePlay || links.appStore
    : links.appStore || links.googlePlay;

export const currentStoreUrl = (links: StoreLinks) =>
  typeof navigator === 'undefined'
    ? storeUrlFor(links, 'other')
    : storeUrlFor(
        links,
        detectPlatform(navigator.userAgent, navigator.maxTouchPoints),
      );

/**
 * Opens the store through whichever host runs the game: Meta's `FbPlayableAd`, Google's
 * `ExitApi`, TikTok / Pangle's `playableSDK`, an MRAID container (AppLovin, ironSource, Unity
 * Ads, Mintegral, Vungle), else a new browser tab. Returns which one it used (for analytics).
 */
export const openStore = (links: StoreLinks): StoreChannel => {
  const host = window as AdWindow;
  if (host.FbPlayableAd?.onCTAClick) {
    host.FbPlayableAd.onCTAClick();
    return 'meta';
  }
  if (host.ExitApi?.exit) {
    host.ExitApi.exit();
    return 'google';
  }
  if (host.playableSDK?.openAppStore) {
    host.playableSDK.openAppStore();
    return 'tiktok';
  }
  const url = currentStoreUrl(links);
  if (host.mraid?.open) {
    host.mraid.open(url);
    return 'mraid';
  }
  window.open(url, '_blank', 'noopener');
  return 'web';
};

/** Whether the game runs inside an ad network (then the network's API must handle the click). */
export const isInsideAdNetwork = () => {
  if (typeof window === 'undefined') return false;
  const host = window as AdWindow;
  return Boolean(
    host.FbPlayableAd ?? host.ExitApi ?? host.playableSDK ?? host.mraid,
  );
};
