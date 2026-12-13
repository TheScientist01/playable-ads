import { describe, expect, it } from 'vitest';

import { createRedirectGate } from '../redirect-gate';
import { containFit, toStagePoint } from '../stage-fit';
import { detectPlatform, storeUrlFor } from '../store';

const LINKS = {
  appStore: 'https://apps.apple.com/app/id1',
  googlePlay: 'https://play.google.com/store/apps/details?id=x',
};

describe('store links', () => {
  it('sends Android to Google Play, iOS and desktop to the App Store', () => {
    expect(
      storeUrlFor(LINKS, detectPlatform('Mozilla/5.0 (Linux; Android 14)')),
    ).toBe(LINKS.googlePlay);
    expect(
      storeUrlFor(
        LINKS,
        detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'),
      ),
    ).toBe(LINKS.appStore);
    expect(
      storeUrlFor(LINKS, detectPlatform('Mozilla/5.0 (Windows NT 10.0)')),
    ).toBe(LINKS.appStore);
  });

  it('treats a touch "Mac" (iPadOS) as iOS', () => {
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 5)).toBe(
      'ios',
    );
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 0)).toBe(
      'other',
    );
  });

  it('falls back to the other store when one link is empty', () => {
    expect(storeUrlFor({ ...LINKS, googlePlay: '' }, 'android')).toBe(
      LINKS.appStore,
    );
    expect(storeUrlFor({ ...LINKS, appStore: '' }, 'ios')).toBe(
      LINKS.googlePlay,
    );
  });
});

describe('redirect gate', () => {
  it('with 0 taps only arms at the end of the round', () => {
    const gate = createRedirectGate(0);
    for (let tap = 0; tap < 50; tap += 1) expect(gate.onTap()).toBe(false);
    gate.arm();
    expect(gate.onTap()).toBe(true);
  });

  it('after N taps the next tap opens the store, and reset starts over', () => {
    const gate = createRedirectGate(3);
    expect([gate.onTap(), gate.onTap(), gate.onTap()]).toEqual([
      false,
      false,
      false,
    ]);
    expect(gate.onTap()).toBe(true);
    gate.reset();
    expect(gate.onTap()).toBe(false);
  });
});

describe('stage fit', () => {
  it('letterboxes a tall stage in a landscape box and maps taps back to the stage', () => {
    const box = containFit(1000, 500, 540, 960);
    expect(box.scale).toBeCloseTo(500 / 960);
    expect(box.offsetY).toBeCloseTo(0);
    const center = toStagePoint(
      500,
      250,
      { left: 0, top: 0, width: 1000, height: 500 },
      540,
      960,
      'contain',
    );
    expect(center.x).toBeCloseTo(270);
    expect(center.y).toBeCloseTo(480);
  });
});
