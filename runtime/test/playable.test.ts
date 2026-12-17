import { describe, expect, it } from 'vitest';

import { createRedirectGate } from '../redirect-gate';
import { fitStage, toStagePoint } from '../stage-fit';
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
  const stage = { width: 540, height: 960 };
  const none = { top: 0, right: 0, bottom: 0, left: 0 };

  it('centers the game between the notch and home indicator without narrowing it', () => {
    const fit = fitStage({ width: 402, height: 874 }, stage, {
      ...none, top: 59, bottom: 34,
    });
    expect(fit.left).toBeCloseTo(0);
    expect(fit.scaleX * stage.width).toBeCloseTo(402);
    expect(fit.top).toBeGreaterThanOrEqual(59);
    expect(fit.top + stage.height * fit.scaleY).toBeLessThanOrEqual(840);
    const center = toStagePoint(201, 449.5, fit);
    expect(center.x).toBeCloseTo(270);
    expect(center.y).toBeCloseTo(480);
  });

  it('keeps the short-screen battle controls visible and maps touches after resizing', () => {
    const arena = { width: 540, height: 1140, trimTop: 84, trimBottom: 24 };
    const fit = fitStage({ width: 375, height: 667 }, arena, none);
    expect(fit.left).toBeCloseTo(0);
    expect(fit.top + 94 * fit.scaleY).toBeGreaterThan(0);
    expect(fit.top + 1102 * fit.scaleY).toBeLessThan(667);
    const tap = toStagePoint(460 * fit.scaleX, fit.top + 1050 * fit.scaleY, fit);
    expect(tap.x).toBeCloseTo(460);
    expect(tap.y).toBeCloseTo(1050);
  });

  it('keeps the portrait play area inside landscape safe insets', () => {
    const fit = fitStage({ width: 874, height: 402 }, stage, {
      top: 0, left: 59, right: 59, bottom: 21,
    });
    expect(fit.left).toBeGreaterThan(59);
    expect(fit.top).toBeCloseTo(0);
    expect(toStagePoint(437, 381, fit).y).toBeCloseTo(960);
  });

  it('places a portrait window at its origin inside landscape coordinates', () => {
    // The middle 600 px of a 960 x 540 scene, on a phone held upright.
    const window = { width: 600, height: 540, x: 180 };
    const fit = fitStage({ width: 390, height: 844 }, window, none);
    expect(toStagePoint(0, 422, fit).x).toBeCloseTo(180);
    expect(toStagePoint(390, 422, fit).x).toBeCloseTo(780);
    expect(toStagePoint(195, 422, fit).y).toBeCloseTo(270);
  });
});
