import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { chromium } from 'playwright-core';

export type Viewport = { width: number; height: number; name: string };

export const VIEWPORTS: Viewport[] = [
  { name: 'iphone-landscape', width: 874, height: 402 },
  { name: 'android-landscape', width: 800, height: 360 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'hd', width: 1280, height: 720 },
  { name: 'desktop', width: 1920, height: 1080 },
  { name: 'phone-portrait', width: 390, height: 844 },
];

export type ViewportResult = {
  viewport: Viewport;
  errors: string[];
  /** The canvas covers the whole page. */
  covered: boolean;
  /** Later frames differ from the first: the game is alive. */
  animates: boolean;
  shots: string[];
};

/**
 * Installed Google Chrome by default. `FACTORY_CHROME=bundled` uses Playwright's own Chromium (servers and containers,
 * where its sandbox has no user namespaces), or set it to a browser executable.
 */
export const browserOptions = (chrome = process.env.FACTORY_CHROME) => {
  if (!chrome) return { channel: 'chrome', headless: true };
  return { headless: true, chromiumSandbox: false, ...(chrome === 'bundled' ? {} : { executablePath: chrome }) };
};

/** Opens the exported single-file ad offline at each size, taps through it like a viewer, and keeps screenshots. */
export const playthrough = async (html: string, outDir: string, viewports = VIEWPORTS): Promise<ViewportResult[]> => {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch(browserOptions());
  const results: ViewportResult[] = [];
  try {
    for (const viewport of viewports) {
      const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height }, hasTouch: true, isMobile: viewport.width < 1000 });
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      await page.goto(pathToFileURL(html).href);
      await page.waitForSelector('canvas', { timeout: 15_000 });
      await page.waitForTimeout(1500);
      const covered = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        if (!canvas) return false;
        const box = canvas.getBoundingClientRect();
        return box.left <= 1 && box.top <= 1 && box.right >= innerWidth - 1 && box.bottom >= innerHeight - 1;
      });
      const shots: string[] = [];
      const shoot = async (label: string) => {
        const file = join(outDir, `${viewport.name}-${label}.png`);
        await page.screenshot({ path: file });
        shots.push(file);
        return file;
      };
      const first = await page.screenshot();
      await shoot('start');
      // A viewer taps around the middle of the screen a few times, then waits for the ending.
      for (let i = 0; i < 12; i++) {
        await page.mouse.click(viewport.width * (0.35 + 0.05 * (i % 6)), viewport.height * (0.45 + 0.04 * (i % 3)));
        await page.waitForTimeout(700);
        if (i === 5) await shoot('mid');
      }
      await page.waitForTimeout(8000);
      const last = await page.screenshot();
      await shoot('end');
      results.push({ viewport, errors, covered, animates: !first.equals(last), shots });
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return results;
};
