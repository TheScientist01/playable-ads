import type { Catalog } from '../catalog/catalog-stage.ts';

/** One step of the ad, taken from a stretch of the recording and squeezed into `adSec` seconds of the ad. */
export type Beat = {
  title: string;
  startSec: number;
  endSec: number;
  adSec: number;
  /** What the viewer does or sees during the beat. */
  viewer: string;
};

/** A storyboard: the whole arc of the recording compressed into one short ad that ends on the win. */
export type Moment = {
  title: string;
  why: string;
  /** The span of the recording the beats come from. */
  startSec: number;
  endSec: number;
  /** The loop a viewer repeats in the ad, in one sentence. */
  loop: string;
  needs: string[];
  beats: Beat[];
  adSeconds: number;
};

export const AD_SECONDS = { min: 20, max: 30 };

export const momentsPrompt = (count: number, totalSeconds: number) =>
  [
    `These contact sheets are frames from ${Math.round(totalSeconds)} seconds of a mobile game being played, in order.`,
    'Each frame is captioned with its time on the recording clock and, when there was one, the action taken then.',
    '',
    'First work out the game logic the recording shows: what the player controls, what they tap or drag, how the fight or level',
    'progresses, what counts as winning, and how the win is shown (victory screen, stars, rewards).',
    '',
    `Then propose ${count} storyboards for one playable ad of ${AD_SECONDS.min}–${AD_SECONDS.max} seconds in total. A storyboard is not a single`,
    'slice of the recording: it compresses the WHOLE arc, from the first action to the win, into those seconds. It combines 3–5 beats',
    'taken from anywhere in the recording, in story order: a hook the viewer plays within the first 3 seconds, the escalation, the',
    'decisive blow, and the last beat is always the win and the victory or result screen. Long stretches are shortened and sped up',
    '(60 seconds of fighting can become 6 seconds of the ad) while the mechanics, units, buildings, UI and effects stay those of the',
    'real game. The viewer needs only a few taps; anything else plays by itself. The storyboards should differ in what they emphasise',
    '(for example deploying troops, smashing the main building, or collecting loot), not in whether they reach the win.',
    'Ads must show real gameplay, so only use what the frames actually show.',
    '',
    'Answer with JSON only:',
    '{"moments": [{"title": "short name", "why": "why it works as an ad", "loop": "what the viewer does, in one sentence",',
    '  "needs": ["units, buildings, UI and effects it needs"],',
    '  "beats": [{"title": "short name", "startSec": 0, "endSec": 0, "adSec": 0, "viewer": "what the viewer does or sees"}]}]}',
    `startSec and endSec are on the recording clock; adSec is how long the beat lasts in the ad, and the adSec of a storyboard add up to ${AD_SECONDS.min}–${AD_SECONDS.max}.`,
  ].join('\n');

const parseBeat = (item: Record<string, unknown>, i: number, totalSeconds: number): Beat => {
  const startSec = Math.max(0, Number(item.startSec));
  const endSec = Math.min(totalSeconds, Number(item.endSec));
  const adSec = Number(item.adSec);
  if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) throw new Error(`beat ${i + 1} has no valid time range`);
  if (!Number.isFinite(adSec) || adSec <= 0) throw new Error(`beat ${i + 1} has no adSec`);
  return { title: String(item.title ?? `Beat ${i + 1}`), startSec, endSec, adSec, viewer: String(item.viewer ?? '') };
};

export const parseMoments = (value: unknown, totalSeconds: number): Moment[] => {
  const raw = (value as { moments?: unknown })?.moments;
  if (!Array.isArray(raw) || !raw.length) throw new Error('expected {"moments": [...]}');
  return raw.slice(0, 6).map((item: Record<string, unknown>, i) => {
    if (!Array.isArray(item.beats) || item.beats.length < 2) throw new Error(`storyboard ${i + 1} needs at least 2 beats`);
    const beats = item.beats.map((beat: Record<string, unknown>, j) => parseBeat(beat, j, totalSeconds));
    const adSeconds = beats.reduce((sum, beat) => sum + beat.adSec, 0);
    if (adSeconds < AD_SECONDS.min || adSeconds > AD_SECONDS.max) {
      throw new Error(`storyboard ${i + 1} lasts ${adSeconds} s; its beats must add up to ${AD_SECONDS.min}–${AD_SECONDS.max} s`);
    }
    return {
      title: String(item.title ?? `Storyboard ${i + 1}`),
      why: String(item.why ?? ''),
      startSec: Math.min(...beats.map((beat) => beat.startSec)),
      endSec: Math.max(...beats.map((beat) => beat.endSec)),
      loop: String(item.loop ?? ''),
      needs: Array.isArray(item.needs) ? item.needs.map(String) : [],
      beats,
      adSeconds,
    };
  });
};

const beatLine = (beat: Beat, i: number) =>
  `${i + 1}. **${beat.title}**: ${beat.adSec} s of the ad, from ${beat.startSec.toFixed(0)}–${beat.endSec.toFixed(0)} s of the recording. ${beat.viewer}`;

export const momentsMarkdown = (moments: Moment[], runId: string) =>
  [
    '# Pick a storyboard',
    '',
    `Each storyboard compresses the recording into one ad of ${AD_SECONDS.min}–${AD_SECONDS.max} seconds that ends on the win.`,
    '',
    ...moments.flatMap((moment, i) => [
      `## ${i + 1}. ${moment.title} (${moment.adSeconds} s ad)`,
      '',
      moment.why,
      '',
      `**The viewer:** ${moment.loop}`,
      '',
      ...moment.beats.map(beatLine),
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
    `These frames come from a mobile game recording, densely sampled from each beat of the storyboard "${moment.title}", in order,`,
    'with recording times and actions in the captions. The beats, in ad order:',
    ...moment.beats.map(beatLine),
    `The viewer's loop: ${moment.loop}`,
    '',
    `Write the gameplay spec a developer will follow to rebuild this storyboard as ONE HTML5 canvas playable ad of ${moment.adSeconds} seconds`,
    `(never more than ${AD_SECONDS.max}) that looks and feels like the real game. The ad compresses the whole arc, not one slice: speed up and`,
    'shorten what takes long in the recording, keep the real mechanics, and make it end on the win and the victory screen.',
    'Describe only what the frames show. Use these sections, in Markdown:',
    '',
    '## Summary — one paragraph.',
    '## Game logic — what the player controls, the rules the recording shows, what counts as winning.',
    '## Ad timeline — a table: beat | ad seconds (from–to) | what the viewer taps or drags | what plays by itself | what is sped up or cut.',
    '## Screen and layout — orientation, camera, background, where each HUD element sits (as fractions of the screen) and how it looks.',
    '## Entities — every unit, building, prop and effect: look, size relative to the screen, behaviour, animation, timing in the ad.',
    '## Core loop — what the viewer taps or drags, what happens, how it escalates from beat to beat.',
    '## Text — every on-screen string, exactly as shown, with its style (font look, colour, outline, size).',
    '## Effects and feedback — hits, explosions, numbers, screen shake, sounds you can infer.',
    `## Start and end — the first 3 seconds (tutorial hand?), the win and the victory screen by ${moment.adSeconds} s, then the end card with a store button.`,
    '   If the viewer stops tapping, the ad plays on by itself and still reaches the win in time.',
    '## Assets — a table: element | catalog id(s) from the list below, or "rebuild from frame <time>" when the catalog has nothing usable.',
    '',
    screenBackup
      ? 'No assets could be extracted from this game; every element must be rebuilt from the frames, so say which frame shows each one best.'
      : `Catalog of extracted assets (id | role | description | original name and size):\n${lines.join('\n')}`,
  ].join('\n');
