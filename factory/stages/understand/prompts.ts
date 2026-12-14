import type { Catalog } from '../catalog/catalog-stage.ts';

export type Moment = {
  title: string;
  why: string;
  startSec: number;
  endSec: number;
  /** The loop a viewer repeats in the ad, in one sentence. */
  loop: string;
  needs: string[];
};

export const momentsPrompt = (count: number, totalSeconds: number) =>
  [
    `These contact sheets are frames from ${Math.round(totalSeconds)} seconds of an agent playing a mobile game, in order.`,
    'Each frame is captioned with its time on the recording clock and, when there was one, the action taken then.',
    '',
    `Propose ${count} moments that would each make a strong 15–30 second playable ad: a short, satisfying, interactive slice of the real`,
    'core gameplay that a viewer could play with a few taps and that ends on a clear win. Prefer moments with real gameplay over menus.',
    'Ads must show real gameplay, so only propose what the frames actually show.',
    '',
    'Answer with JSON only:',
    '{"moments": [{"title": "short name", "why": "why it works as an ad", "startSec": 0, "endSec": 0,',
    '  "loop": "what the viewer does, in one sentence", "needs": ["units, buildings, UI and effects it needs"]}]}',
  ].join('\n');

export const parseMoments = (value: unknown, totalSeconds: number): Moment[] => {
  const raw = (value as { moments?: unknown })?.moments;
  if (!Array.isArray(raw) || !raw.length) throw new Error('expected {"moments": [...]}');
  const moments = raw.slice(0, 6).map((item: Record<string, unknown>, i) => {
    const startSec = Math.max(0, Number(item.startSec));
    const endSec = Math.min(totalSeconds, Number(item.endSec));
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) throw new Error(`moment ${i + 1} has no valid time range`);
    return {
      title: String(item.title ?? `Moment ${i + 1}`),
      why: String(item.why ?? ''),
      startSec,
      endSec,
      loop: String(item.loop ?? ''),
      needs: Array.isArray(item.needs) ? item.needs.map(String) : [],
    };
  });
  return moments;
};

export const momentsMarkdown = (moments: Moment[], runId: string) =>
  [
    '# Pick a moment',
    '',
    ...moments.flatMap((moment, i) => [
      `## ${i + 1}. ${moment.title} (${moment.startSec.toFixed(0)}–${moment.endSec.toFixed(0)} s)`,
      '',
      moment.why,
      '',
      `**The viewer:** ${moment.loop}`,
      '',
      `**Needs:** ${moment.needs.join(', ') || '—'}`,
      '',
    ]),
    `Choose with \`pnpm factory pick ${runId} <number>\`.`,
    '',
  ].join('\n');

/** The labelled part of the catalog as lines a model can read, most useful roles first. */
export const catalogLines = (catalog: Catalog, limit = 500) => {
  const animated = new Map(catalog.animations.map((animation) => [animation.frames[0], animation]));
  const inAnimation = new Set(catalog.animations.flatMap((animation) => animation.frames.slice(1)));
  return catalog.assets
    .filter((asset) => asset.role && !inAnimation.has(asset.id))
    .slice(0, limit)
    .map((asset) => {
      const animation = animated.get(asset.id);
      const size = asset.width ? ` ${asset.width}×${asset.height}` : '';
      return `${asset.id} | ${asset.role} | ${asset.description} | ${asset.name}${size}${animation ? ` | animation of ${animation.frames.length} frames` : ''}`;
    });
};

export const specPrompt = (moment: Moment, lines: string[], screenBackup: boolean) =>
  [
    `These frames show the moment "${moment.title}" from a mobile game, densely sampled and in order, with times and actions in the captions.`,
    `The viewer's loop: ${moment.loop}`,
    '',
    'Write the gameplay spec a developer will follow to rebuild this moment as a 15–30 second HTML5 canvas playable ad that looks and',
    'feels like the real game. Describe only what the frames show. Use these sections, in Markdown:',
    '',
    '## Summary — one paragraph.',
    '## Screen and layout — orientation, camera, background, where each HUD element sits (as fractions of the screen) and how it looks.',
    '## Entities — every unit, building, prop and effect: look, size relative to the screen, behaviour, animation, timing.',
    '## Core loop — what the viewer taps or drags, what happens, how long each step takes, how it escalates.',
    '## Text — every on-screen string, exactly as shown, with its style (font look, colour, outline, size).',
    '## Effects and feedback — hits, explosions, numbers, screen shake, sounds you can infer.',
    '## Start and end — the first 3 seconds (tutorial hand?) and the win, then the end card with a store button.',
    '## Assets — a table: element | catalog id(s) from the list below, or "rebuild from frame <time>" when the catalog has nothing usable.',
    '',
    screenBackup
      ? 'No assets could be extracted from this game; every element must be rebuilt from the frames, so say which frame shows each one best.'
      : `Catalog of extracted assets (id | role | description | original name and size):\n${lines.join('\n')}`,
  ].join('\n');
