import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { FACTORY } from '../../run/paths.ts';
import type { StageRunner } from '../../run/pipeline.ts';
import { hasManifest, readManifest, writeManifest } from '../../run/state.ts';
import { execText, exec as defaultExec } from '../../tools/exec.ts';
import { need, pythonArgs } from '../../tools/sdk.ts';
import { zipEntries } from '../../tools/zip.ts';
import type { FetchManifest } from '../fetch.ts';
import type { HarvestManifest } from '../harvest.ts';
import { detectEngine, type Engine } from './engine.ts';

export type RawAsset = {
  /** `Slice`: a piece cut out of a packed atlas texture along its transparent gaps. */
  type: 'Texture2D' | 'Sprite' | 'Slice' | 'AudioClip' | 'Font' | 'TextAsset';
  name: string;
  /** Unity's own path for the asset, e.g. `assets/ui/buttons/btn_red.png`, when the bundle records one. */
  container: string | null;
  source: string;
  pathId: number;
  /** Relative to the extract folder. */
  file: string;
  sha1: string;
  bytes: number;
  width?: number;
  height?: number;
  opaque?: number;
  colors?: number;
  ahash?: string;
  /** On an atlas texture: how many slices were cut from it. */
  sliced?: number;
  /** On a slice: the atlas file it was cut from, and where, as [x, y, w, h]. */
  parent?: string;
  box?: [number, number, number, number];
};

export type ExtractManifest = {
  engine: Engine;
  dir: string;
  assets: number;
  byType: Record<string, number>;
  skippedObjects: number;
  /** Nothing could be extracted: the catalog and generator rebuild assets from recorded frames. */
  screenBackup: boolean;
};

export const countByType = (assets: RawAsset[]) =>
  assets.reduce<Record<string, number>>((counts, asset) => ({ ...counts, [asset.type]: (counts[asset.type] ?? 0) + 1 }), {});

export const extractStage: StageRunner = async ({ paths, tools, log }) => {
  const fetched = await readManifest<FetchManifest>(paths, 'fetch');
  const names = (await Promise.all(fetched.apks.map((file) => zipEntries(file.path)))).flat();
  const engine = detectEngine(names);
  const dir = paths.stage('extract', 'raw');
  log(`  engine: ${engine}`);

  if (engine !== 'unity') {
    await writeManifest(paths, 'extract', { engine, dir, assets: 0, byType: {}, skippedObjects: 0, screenBackup: true } satisfies ExtractManifest);
    return { status: 'done', note: `${engine} game: no extractor yet, assets will be rebuilt from the recording` };
  }

  const harvested = hasManifest(paths, 'harvest') ? (await readManifest<HarvestManifest>(paths, 'harvest')).dir : null;
  const inputs = [...fetched.apks, ...fetched.obbs].map((file) => file.path);
  if (harvested && existsSync(harvested)) inputs.push(harvested);
  log(`  exporting from ${inputs.length} sources with UnityPy (this can take a while)`);
  await execText(defaultExec, need(tools, 'uv'), pythonArgs(join(FACTORY, 'py', 'extract_unity.py'), [dir, ...inputs]), { timeoutMs: 3 * 60 * 60_000 });

  const index = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8')) as { assets: RawAsset[]; errors: number };
  const byType = countByType(index.assets);
  await writeManifest(paths, 'extract', {
    engine,
    dir,
    assets: index.assets.length,
    byType,
    skippedObjects: index.errors,
    screenBackup: index.assets.length === 0,
  } satisfies ExtractManifest);
  const summary = Object.entries(byType).map(([type, count]) => `${count} ${type}`).join(', ');
  return { status: 'done', note: index.assets.length ? summary : 'nothing extracted: assets will be rebuilt from the recording' };
};
