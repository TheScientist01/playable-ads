import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { recording, totalCost, type Usage } from '../../models/model.ts';
import { FACTORY } from '../../run/paths.ts';
import type { StageRunner } from '../../run/pipeline.ts';
import { readManifest, writeManifest } from '../../run/state.ts';
import { execText, exec as defaultExec } from '../../tools/exec.ts';
import { need, pythonArgs, type Tools } from '../../tools/sdk.ts';
import type { ExtractManifest, RawAsset } from '../extract/extract-stage.ts';
import { filterAssets, gridSheets, groupSequences, labellingOrder, type Animation } from './filter.ts';
import { inBatches, labelSheet, type Label } from './label.ts';

export type CatalogAsset = RawAsset & { id: string; path: string } & Partial<Label>;
export type Catalog = { engine: string; screenBackup: boolean; assets: CatalogAsset[]; animations: Animation[]; sheets: string[] };
export type CatalogManifest = { file: string; assets: number; labelled: number; dropped: number; animations: number; usage: { calls: number; costUsd: number } };

const LABEL_BUDGET = 1200;
const PARALLEL = 3;

/** Writes numbered contact sheets with the Pillow helper; returns their paths. */
export const makeSheets = async (tools: Tools, out: string, items: { file: string; caption: string }[], layout: { cols: number; rows: number; cell: number }) => {
  const spec = `${out}-spec.json`;
  await writeFile(spec, JSON.stringify({ out, ...layout, items }));
  const text = await execText(defaultExec, need(tools, 'uv'), pythonArgs(join(FACTORY, 'py', 'sheets.py'), [spec]), { timeoutMs: 30 * 60_000 });
  return JSON.parse(text.trim().split('\n').at(-1)!) as string[];
};

export const catalogStage: StageRunner = async ({ paths, config, tools, models, log }) => {
  const extracted = await readManifest<ExtractManifest>(paths, 'extract');
  const file = paths.stage('catalog', 'catalog.json');
  await mkdir(paths.stage('catalog', 'sheets'), { recursive: true });
  if (extracted.screenBackup) {
    await writeFile(file, JSON.stringify({ engine: extracted.engine, screenBackup: true, assets: [], animations: [], sheets: [] } satisfies Catalog, null, 2));
    await writeManifest(paths, 'catalog', { file, assets: 0, labelled: 0, dropped: 0, animations: 0, usage: { calls: 0, costUsd: 0 } } satisfies CatalogManifest);
    return { status: 'done', note: 'no extracted assets: the generator works from the recording' };
  }

  const raw = (JSON.parse(await readFile(join(extracted.dir, 'index.json'), 'utf8')) as { assets: RawAsset[] }).assets;
  const { kept, dropped } = filterAssets(raw, config.catalog.minSide);
  const assets: CatalogAsset[] = kept.map((asset, i) => ({ ...asset, id: `a${String(i + 1).padStart(5, '0')}`, path: join(extracted.dir, asset.file) }));
  const animations = [...groupSequences(assets), ...gridSheets(assets)];
  log(`  ${assets.length} assets kept, ${dropped} dropped as noise, ${animations.length} animations`);

  // Label one frame per animation, the rest inherit it.
  const firstFrames = new Set(animations.map((animation) => animation.frames[0]));
  const laterFrames = new Set(animations.flatMap((animation) => animation.frames.slice(1)));
  const images = assets.filter((asset) => (asset.type === 'Sprite' || asset.type === 'Slice' || asset.type === 'Texture2D') && !laterFrames.has(asset.id));
  const toLabel = labellingOrder(images).slice(0, LABEL_BUDGET);
  const perSheet = config.catalog.batch;
  const cols = 8;
  const sheets = await makeSheets(
    tools,
    paths.stage('catalog', 'sheets', 'assets'),
    toLabel.map((asset) => ({ file: asset.path, caption: firstFrames.has(asset.id) ? `${asset.name} (anim)` : asset.name })),
    { cols, rows: Math.ceil(perSheet / cols), cell: 160 },
  );

  const usage: Usage[] = [];
  const model = recording(models('asset'), usage);
  log(`  labelling ${toLabel.length} images on ${sheets.length} sheets with ${model.name}`);
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const failures: string[] = [];
  await inBatches(sheets, PARALLEL, async (sheet, index) => {
    const items = toLabel.slice(index * perSheet, (index + 1) * perSheet);
    try {
      const labels = await labelSheet(model, sheet, items);
      for (const [n, label] of labels) Object.assign(byId.get(items[n - 1].id)!, label);
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
      log(`  sheet ${index + 1} could not be labelled: ${failures.at(-1)}`);
    }
  });
  // One odd answer is skipped; every sheet failing is the model or the key, and unlabelled art would only hide it.
  if (sheets.length && failures.length === sheets.length) throw new Error(`No sheet could be labelled: ${failures[0]}`);
  for (const animation of animations) {
    const label = byId.get(animation.frames[0]);
    for (const id of animation.frames.slice(1)) if (label?.role) Object.assign(byId.get(id)!, { role: label.role, description: label.description, tags: label.tags });
  }

  const catalog: Catalog = { engine: extracted.engine, screenBackup: false, assets, animations, sheets };
  await writeFile(file, JSON.stringify(catalog, null, 2));
  const labelled = assets.filter((asset) => asset.role).length;
  await writeManifest(paths, 'catalog', {
    file,
    assets: assets.length,
    labelled,
    dropped,
    animations: animations.length,
    usage: { calls: usage.length, costUsd: totalCost(usage) },
  } satisfies CatalogManifest);
  return { status: 'done', note: `${assets.length} assets, ${labelled} labelled, ${animations.length} animations` };
};
