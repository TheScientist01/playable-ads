import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { formatStatus, parseArgs } from '../cli.ts';
import { describeEvent, formatLine } from '../stages/agent-log.ts';
import { filterAssets, gridSheets, groupSequences, labellingOrder, type Sliced } from '../stages/catalog/filter.ts';
import { inBatches, parseLabels } from '../stages/catalog/label.ts';
import { detectEngine } from '../stages/extract/engine.ts';
import type { RawAsset } from '../stages/extract/extract-stage.ts';
import { apkeepArgs, chooseSource, collectPackages } from '../stages/fetch.ts';
import { entryHtml, permissionArgs, registerGame, withViteInput } from '../stages/generate.ts';
import { parseListing, remoteDirs, selectFiles } from '../stages/harvest.ts';
import { actionNear, samplingRate } from '../stages/understand/frames.ts';
import { recordingsOf } from '../stages/understand/understand-stage.ts';
import { catalogLines, momentsMarkdown, parseMoments } from '../stages/understand/prompts.ts';
import { pairFrames, provenanceCounts, reportHtml } from '../stages/verify/report.ts';
import { FACTORY, REPO } from '../run/paths.ts';
import { createRun, findRun, writeManifest } from '../run/state.ts';
import { withSettings } from '../tools/emulator.ts';
import { pythonArgs } from '../tools/sdk.ts';
import { zipEntries } from '../tools/zip.ts';

const temp = () => mkdtemp(join(tmpdir(), 'stages-'));

describe('fetch', () => {
  it('uses Google Play only with the dedicated account', () => {
    const account = { FACTORY_GOOGLE_EMAIL: 'bot@example.com', FACTORY_GOOGLE_AAS_TOKEN: 'aas' };
    expect(chooseSource(undefined, {})).toBe('apk-pure');
    expect(chooseSource(undefined, account)).toBe('google-play');
    expect(() => chooseSource('google-play', {})).toThrow('FACTORY_GOOGLE_EMAIL');
    expect(apkeepArgs('com.a.b', 'google-play', account, '/out')).toEqual([
      '-a', 'com.a.b', '-d', 'google-play', '-e', 'bot@example.com', '-t', 'aas', '--accept-tos', '-o', 'split_apk=true,include_additional_files=true', '/out',
    ]);
    expect(apkeepArgs('com.a.b', 'apk-pure', {}, '/out')).toEqual(['-a', 'com.a.b', '-d', 'apk-pure', '-o', 'acknowledge_dangers=true,arch=arm64-v8a', '/out']);
  });

  it('unpacks a split-APK bundle and puts the base APK before its splits', async () => {
    const dir = await temp();
    const bundle = await temp();
    await mkdir(join(bundle, 'Android', 'obb', 'com.a.b'), { recursive: true });
    for (const file of ['config.arm64_v8a.apk', 'com.a.b.apk', 'Android/obb/com.a.b/main.1.com.a.b.obb']) await writeFile(join(bundle, file), 'x');
    execFileSync('zip', ['-qr', join(dir, 'com.a.b.apkm'), '.'], { cwd: bundle });
    const { apks, obbs } = await collectPackages(dir);
    expect(apks.map((file) => file.path.split('/').at(-1))).toEqual(['com.a.b.apk', 'config.arm64_v8a.apk']);
    expect(obbs).toHaveLength(1);
  });
});

describe('harvest', () => {
  it('reads the device listing and keeps within the limits, skipping code', () => {
    const listing = parseListing('120 /sdcard/Android/data/x/files/a.bundle\n9 /data/data/x/lib/libgame.so\nnoise\n500 /sdcard/Android/data/x/files/big.bundle\n0 /e');
    expect(listing).toHaveLength(4);
    const { chosen, skipped } = selectFiles(listing, 400, 1000);
    expect(chosen.map((file) => file.path)).toEqual(['/sdcard/Android/data/x/files/a.bundle']);
    expect(skipped.map((file) => file.bytes)).toEqual([500]);
    expect(remoteDirs('x', false)).toEqual(['/sdcard/Android/data/x']);
    expect(remoteDirs('x', true)).toHaveLength(2);
  });
});

describe('extract', () => {
  it('lists zip entries and recognises the engine', async () => {
    const dir = await temp();
    await mkdir(join(dir, 'lib', 'arm64-v8a'), { recursive: true });
    await writeFile(join(dir, 'lib', 'arm64-v8a', 'libunity.so'), 'x');
    await writeFile(join(dir, 'AndroidManifest.xml'), 'x');
    execFileSync('zip', ['-qr', 'game.apk', 'lib', 'AndroidManifest.xml'], { cwd: dir });
    const names = await zipEntries(join(dir, 'game.apk'));
    expect(names).toEqual(expect.arrayContaining(['lib/arm64-v8a/libunity.so', 'AndroidManifest.xml']));
    expect(detectEngine(names)).toBe('unity');
    expect(detectEngine(['lib/arm64-v8a/libUE4.so'])).toBe('unreal');
    expect(detectEngine(['lib/arm64-v8a/libcocos2djs.so'])).toBe('cocos');
    expect(detectEngine(['classes.dex'])).toBe('unknown');
  });
});

const asset = (overrides: Partial<RawAsset>): RawAsset => ({
  type: 'Sprite',
  name: 'thing',
  container: null,
  source: 'a.apk',
  pathId: 1,
  file: 'sprites/thing.png',
  sha1: 'x',
  bytes: 10,
  width: 64,
  height: 64,
  opaque: 0.8,
  colors: 40,
  ahash: 'ff00ff00ff00ff00',
  ...overrides,
});

describe('atlas slicing', () => {
  const uv = ['/opt/homebrew/bin/uv', `${process.env.HOME}/.local/bin/uv`].find((path) => existsSync(path));

  it.skipIf(!uv)('cuts atlases into pieces and leaves single pictures alone', () => {
    const output = execFileSync(uv!, pythonArgs(join(FACTORY, 'py', 'test_atlas.py'), []), { cwd: join(FACTORY, 'py'), encoding: 'utf8' });
    expect(output.trim()).toBe('ok');
  }, 300_000);
});

describe('catalog', () => {
  it('drops tiny, empty and repeated images, keeping sprites over their atlas', () => {
    const { kept, dropped } = filterAssets(
      [
        asset({ type: 'Texture2D', name: 'atlas' }),
        asset({ type: 'Texture2D', name: 'hud', sliced: 2, ahash: '3' }),
        asset({ type: 'Slice', name: 'hud@0,0', ahash: '4' }),
        asset({ name: 'sprite' }),
        asset({ name: 'tiny', width: 8, ahash: '1' }),
        asset({ name: 'blank', opaque: 0, ahash: '2' }),
        asset({ name: 'sound', type: 'AudioClip', width: undefined, height: undefined }),
      ],
      16,
    );
    expect(kept.map((item) => item.name)).toEqual(['sprite', 'hud@0,0', 'sound']);
    expect(dropped).toBe(4);
  });

  it('groups numbered frames into animations', () => {
    const named = ['walk_03', 'walk_01', 'walk_02', 'idle', 'run (1)', 'run (2)'].map((name, i) => ({ id: `a${i}`, name, type: 'Sprite' }));
    expect(groupSequences(named)).toEqual([{ name: 'walk', frames: ['a1', 'a2', 'a0'] }]);
  });

  it('treats an even grid of slices as a sprite sheet animation, in reading order', () => {
    const cell = (i: number, w = 50): Sliced => ({ id: `s${i}`, name: `crown_flip@${i}`, type: 'Slice', parent: 'crown.png', box: [(i % 4) * 64 + (64 - w) / 2, Math.floor(i / 4) * 64, w, 56] });
    const sheet = [5, 0, 3, 1, 2, 4, 7, 6].map((i) => cell(i, i % 2 ? 50 : 20));
    expect(gridSheets(sheet)).toEqual([{ name: 'crown_flip', frames: ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7'] }]);
    const atlas: Sliced[] = [[0, 0, 300, 30], [0, 40, 48, 48], [60, 40, 48, 48], [400, 300, 120, 60], [700, 10, 40, 40]].map((box, i) => ({ id: `h${i}`, name: `hud@${i}`, type: 'Slice', parent: 'hud.png', box: box as Sliced['box'] }));
    expect(gridSheets(atlas)).toEqual([]);
  });

  it('labels likely art first', () => {
    const order = labellingOrder([asset({ name: 'misc', width: 900 }), asset({ name: 'btn_red', width: 10 }), asset({ name: 'x', container: 'assets/ui/hud.png' })]);
    expect(order.map((item) => item.name)).toEqual(['x', 'btn_red', 'misc']);
  });

  it('reads labels, defaulting unknown roles, and rejects a mostly empty answer', () => {
    const labels = parseLabels([{ n: 1, role: 'ui', description: 'button', tags: ['red'] }, { n: 2, role: 'spaceship' }, { n: 9 }], 3);
    expect(labels.get(1)).toEqual({ role: 'ui', description: 'button', tags: ['red'] });
    expect(labels.get(2)?.role).toBe('other');
    expect(() => parseLabels([{ n: 1, role: 'ui' }], 6)).toThrow('only 1 of 6');
  });

  it('runs batches with a concurrency limit and keeps order', async () => {
    let running = 0;
    let peak = 0;
    const results = await inBatches([1, 2, 3, 4, 5], 2, async (n) => {
      peak = Math.max(peak, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
      return n * 10;
    });
    expect(results).toEqual([10, 20, 30, 40, 50]);
    expect(peak).toBe(2);
  });
});

describe('understand', () => {
  it('samples slower for long recordings', () => {
    expect(samplingRate(60, 1, 160)).toBe(1);
    expect(samplingRate(800, 1, 160)).toBe(0.2);
  });

  it('captions a frame with the closest action', () => {
    const actions = [{ t: 1000, action: { type: 'tap' as const, x: 1, y: 2 } }, { t: 5000, action: { type: 'back' as const } }, { t: 4800, event: 'goal' }];
    expect(actionNear(actions, 1400)).toBe('tap(1,2)');
    expect(actionNear(actions, 3000)).toBe('');
  });

  it('checks moments and lists them for the checkpoint', () => {
    const beats = [
      { title: 'Deploy', startSec: 10, endSec: 30, adSec: 6, viewer: 'tap to deploy' },
      { title: 'Town Center', startSec: 60, endSec: 75, adSec: 10, viewer: 'tap the Town Center' },
      { title: 'Victory', startSec: 180, endSec: 190, adSec: 8, viewer: 'victory screen' },
    ];
    const moments = parseMoments({ moments: [{ title: 'Raid', why: 'loud', loop: 'tap to deploy', needs: ['archers'], beats }] }, 200);
    expect(moments[0]).toMatchObject({ title: 'Raid', startSec: 10, endSec: 190, adSeconds: 24 });
    expect(() => parseMoments({ moments: [{ beats: [beats[0], { ...beats[1], startSec: 80, endSec: 20 }] }] }, 200)).toThrow('time range');
    expect(() => parseMoments({ moments: [{ beats: [beats[0], beats[1], { ...beats[2], adSec: 30 }] }] }, 200)).toThrow('20–30 s');
    expect(() => parseMoments({ moments: [{ beats: [beats[0]] }] }, 200)).toThrow('at least 2 beats');
    const markdown = momentsMarkdown(moments, 'run1');
    expect(markdown).toContain('(24 s ad)');
    expect(markdown).toContain('pnpm factory pick run1 <number>');
  });

  it('lists labelled catalog assets, animations once', () => {
    const lines = catalogLines({
      engine: 'unity',
      screenBackup: false,
      sheets: [],
      animations: [{ name: 'walk', frames: ['a1', 'a2'] }],
      assets: [
        { ...asset({ name: 'walk_1' }), id: 'a1', path: '', role: 'unit', description: 'archer walking', tags: [] },
        { ...asset({ name: 'walk_2' }), id: 'a2', path: '', role: 'unit', description: 'archer walking', tags: [] },
        { ...asset({ name: 'raw' }), id: 'a3', path: '' },
      ],
    });
    expect(lines).toEqual(['a1 | unit | archer walking | walk_1 64×64 | animation of 2 frames']);
  });
});

describe('recordings to understand', () => {
  const ffmpeg = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find((path) => existsSync(path));

  it.skipIf(!ffmpeg)('prefers a video added by hand over the agent recording, and drops the agent log with it', async () => {
    const { paths } = await createRun('com.a.b', { slug: 'game' }, new Date(), await temp());
    const dir = paths.stage('play', 'recordings');
    await mkdir(dir, { recursive: true });
    const clip = (name: string) => execFileSync(ffmpeg!, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=64x32:d=1', join(dir, name)]);
    clip('segment-001.mp4');
    await writeManifest(paths, 'play', { segments: [{ file: join(dir, 'segment-001.mp4'), startMs: 0, endMs: 1000 }] });
    expect(await recordingsOf(paths, ffmpeg!)).toMatchObject({ agent: true, segments: [{ file: join(dir, 'segment-001.mp4') }] });
    clip('mine.mp4');
    const chosen = await recordingsOf(paths, ffmpeg!);
    expect(chosen.agent).toBe(false);
    expect(chosen.segments.map((segment) => segment.file.split('/').at(-1))).toEqual(['mine.mp4']);
  });
});

describe('code agent log', () => {
  it('turns stream and transcript events into one line per step', () => {
    const write = { type: 'assistant', message: { content: [{ type: 'text', text: 'Packing\nthe UI sheet.' }, { type: 'tool_use', name: 'Write', input: { file_path: join(REPO, 'games/x/main.ts') } }] } };
    expect(describeEvent(write)).toEqual(['says: Packing the UI sheet.', '→ write games/x/main.ts']);
    expect(describeEvent({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'npx vitest run games/x' } }] } })).toEqual(['→ $ npx vitest run games/x']);
    expect(describeEvent({ type: 'user', message: { content: [{ type: 'tool_result', is_error: true, content: 'Exit code 1' }] } })).toEqual(['  ✗ Exit code 1']);
    expect(describeEvent({ type: 'result', duration_ms: 90_000, num_turns: 12, total_cost_usd: 3.5 })).toEqual(['finished after 1.5 min, 12 turns, $3.50']);
    expect(formatLine('not json')).toEqual([]);
  });
});

describe('generate', () => {
  it('adds the game to the Vite inputs once', () => {
    const config = "export default defineConfig({\n  build: {\n    rollupOptions: {\n      input: [\n        'index.html',\n        'dominations.html',\n      ],\n    },\n  },\n});\n";
    const once = withViteInput(config, 'clash');
    expect(once).toContain("        'dominations.html',\n        'clash.html',\n      ]");
    expect(withViteInput(once, 'clash')).toBe(once);
  });

  it('gives the agent an allow list by default and full access only on request, with the deny list either way', () => {
    const normal = permissionArgs(false);
    expect(normal).toEqual(expect.arrayContaining(['--permission-mode', 'acceptEdits', 'Bash(cwebp:*)', 'Bash(cd:*)', '--disallowedTools', 'Bash(git push:*)']));
    expect(normal).not.toContain('--dangerously-skip-permissions');
    const full = permissionArgs(true);
    expect(full.slice(0, 2)).toEqual(['--dangerously-skip-permissions', '--disallowedTools']);
    expect(full).toEqual(expect.arrayContaining(['Bash(curl:*)', 'Bash(rm -rf:*)']));
  });

  it('writes the entry page and registers it', async () => {
    const repo = await temp();
    await writeFile(join(repo, 'vite.config.ts'), "input: [\n  'index.html',\n]");
    await registerGame('clash', 'Raid <time>', repo);
    expect(await readFile(join(repo, 'clash.html'), 'utf8')).toBe(entryHtml('clash', 'Raid <time>'));
    expect(entryHtml('clash', 'Raid <time>')).toContain('<title>Raid time · Playable</title>');
    expect(await readFile(join(repo, 'vite.config.ts'), 'utf8')).toContain("'clash.html'");
  });
});

describe('verify report', () => {
  it('pairs the ad frames with the real game across the moment', () => {
    const frames = Array.from({ length: 10 }, (_, i) => ({ file: `f${i}.jpg`, t: i, caption: `${i}s` }));
    expect(pairFrames(frames, ['start.png', 'mid.png', 'end.png']).map((pair) => pair.frame.file)).toEqual(['f0.jpg', 'f5.jpg', 'f9.jpg']);
    expect(pairFrames([], ['a'])).toEqual([]);
  });

  it('reports gates, provenance and cost with links relative to the report', () => {
    const html = reportHtml(
      {
        title: 'Raid',
        slug: 'clash',
        runId: 'r1',
        gates: [{ name: 'Type check', ok: false, detail: 'error <TS2304>' }],
        viewports: [],
        reference: [],
        assets: [{ asset: 'games/clash/assets/a.webp', from: 'extracted', source: 'a00001' }, { asset: 'b.webp', from: 'rebuilt' }],
        costs: [{ stage: 'play', costUsd: 1.5 }],
      },
      '/runs/r1/verify',
    );
    expect(html).toContain('Some gates failed');
    expect(html).toContain('error &lt;TS2304&gt;');
    expect(html).toContain('1 extracted, 1 rebuilt');
    expect(html).toContain('$1.50');
    expect(provenanceCounts([{ asset: 'a', from: 'generated' }])).toEqual({ generated: 1 });
  });
});

describe('cli and emulator', () => {
  it('parses flags and positionals', () => {
    expect(parseArgs(['com.a.b', '--source', 'apk-pure', '--skip-play'])).toEqual({ positional: ['com.a.b'], flags: { source: 'apk-pure', 'skip-play': true } });
  });

  it('shows each stage with its note or error', async () => {
    const { state } = await createRun('com.a.b', { slug: 'game' }, new Date(), await temp());
    state.stages.fetch = { status: 'done', note: '1 APK' };
    state.stages.play = { status: 'failed', error: 'adb went away' };
    const text = formatStatus(state);
    expect(text).toContain('✓ fetch      1 APK');
    expect(text).toContain('✗ play       adb went away');
  });

  it('finds a run by the unique end of its id', async () => {
    const base = await temp();
    const { state } = await createRun('com.a.b', { slug: 'game' }, new Date(), base);
    expect((await findRun(state.id.slice(-4), base)).root).toBe(join(base, 'com.a.b', state.id));
    await expect(findRun('nope', base)).rejects.toThrow('No run nope');
  });

  it('rewrites AVD settings without duplicating keys', () => {
    expect(withSettings('a=1\nhw.keyboard=no\n', { 'hw.keyboard': 'yes', b: '2' })).toBe('a=1\nhw.keyboard=yes\nb=2\n');
  });
});
