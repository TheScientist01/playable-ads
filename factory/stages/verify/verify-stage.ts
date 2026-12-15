import { existsSync } from 'node:fs';
import { stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { REPO, type RunPaths, type Stage } from '../../run/paths.ts';
import type { StageRunner } from '../../run/pipeline.ts';
import { hasManifest, readManifest, writeManifest } from '../../run/state.ts';
import { exec as defaultExec, type Exec } from '../../tools/exec.ts';
import type { GenerateManifest } from '../generate.ts';
import type { UnderstandManifest } from '../understand/understand-stage.ts';
import { playthrough, type ViewportResult } from './playthrough.ts';
import { reportHtml, type Cost, type Gate } from './report.ts';

export type VerifyManifest = { gates: Gate[]; report: string; passed: boolean };

const gate = async (name: string, command: string, args: string[], run: Exec): Promise<Gate> => {
  const result = await run(command, args, { cwd: REPO, timeoutMs: 15 * 60_000 });
  const output = `${result.stdout.toString('utf8')}\n${result.stderr}`.trim();
  return { name, ok: result.code === 0, detail: result.code === 0 ? (output.split('\n').at(-1) ?? 'ok').slice(0, 200) : output.slice(-600) };
};

/** What every stage's manifest says the models cost. */
export const collectCosts = async (paths: RunPaths): Promise<Cost[]> => {
  const costs: Cost[] = [];
  for (const stage of ['play', 'catalog', 'understand'] as Stage[]) {
    if (!hasManifest(paths, stage)) continue;
    const manifest = await readManifest<{ usage?: { costUsd: number } }>(paths, stage);
    if (manifest.usage) costs.push({ stage, costUsd: manifest.usage.costUsd });
  }
  if (hasManifest(paths, 'generate')) costs.push({ stage: 'generate', costUsd: (await readManifest<GenerateManifest>(paths, 'generate')).costUsd ?? 0 });
  return costs;
};

export const verifyStage: StageRunner = async ({ run, paths, config, log }) => {
  const generated = await readManifest<GenerateManifest>(paths, 'generate');
  const understood = await readManifest<UnderstandManifest>(paths, 'understand');
  const slug = generated.slug;
  log('  type check, tests and single-file export');
  const gates = [
    await gate('Type check', 'npx', ['tsc', '--noEmit', '-p', '.'], defaultExec),
    await gate('Game tests', 'npx', ['vitest', 'run', `games/${slug}`], defaultExec),
    await gate('Single-file export', 'node', ['scripts/export-playable.mjs', slug], defaultExec),
  ];
  const html = join(REPO, 'dist', `${slug}-playable.html`);
  const bytes = existsSync(html) ? (await stat(html)).size : 0;
  gates.push({ name: `Size under ${(config.verify.maxBytes / 1e6).toFixed(0)} MB`, ok: bytes > 0 && bytes <= config.verify.maxBytes, detail: `${(bytes / 1e6).toFixed(2)} MB` });

  const viewports = bytes ? await playthrough(html, paths.stage('verify', 'shots')) : [];
  if (viewports.length) {
    log(`  played the ad at ${viewports.length} sizes`);
    // Ads are landscape: in portrait a still "rotate your phone" screen is the right answer.
    const landscape = (result: ViewportResult) => result.viewport.width > result.viewport.height;
    const broken = viewports.filter((result) => result.errors.length || !result.covered || (!result.animates && landscape(result)));
    gates.push({
      name: 'Headless playthrough',
      ok: broken.length === 0,
      detail: broken.length ? broken.map((result) => `${result.viewport.name}: ${result.errors[0] ?? (!result.covered ? 'canvas does not cover the screen' : 'nothing moves')}`).join('; ') : `${viewports.length} sizes`,
    });
  }

  const report = paths.stage('verify', 'report.html');
  await writeFile(
    report,
    reportHtml(
      { title: understood.moment.title, slug, runId: run.id, gates, viewports, reference: understood.frames, assets: generated.assets, costs: await collectCosts(paths) },
      paths.stage('verify'),
    ),
  );
  const passed = gates.every((item) => item.ok);
  await writeManifest(paths, 'verify', { gates, report, passed } satisfies VerifyManifest);
  return {
    status: 'waiting',
    note: `Checkpoint 2: ${passed ? 'all gates passed' : `${gates.filter((item) => !item.ok).length} gates failed`}. Open ${report}, then \`pnpm factory approve ${run.id}\`.`,
  };
};
