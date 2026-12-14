import { relative } from 'node:path';

import type { Provenance } from '../generate.ts';
import type { Frame } from '../understand/frames.ts';
import type { ViewportResult } from './playthrough.ts';

export type Gate = { name: string; ok: boolean; detail: string };
export type Cost = { stage: string; costUsd: number };

export type ReportInput = {
  title: string;
  slug: string;
  runId: string;
  gates: Gate[];
  viewports: ViewportResult[];
  reference: Frame[];
  assets: Provenance[];
  costs: Cost[];
};

const escape = (text: string) => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);

export const provenanceCounts = (assets: Provenance[]) =>
  assets.reduce<Record<string, number>>((counts, asset) => ({ ...counts, [asset.from]: (counts[asset.from] ?? 0) + 1 }), {});

/** Every frame of the real game next to the ad's frame at the same point (start, middle, end). */
export const pairFrames = (reference: Frame[], shots: string[]) => {
  if (!reference.length || !shots.length) return [];
  return shots.map((shot, i) => ({ shot, frame: reference[Math.round((i / Math.max(1, shots.length - 1)) * (reference.length - 1))] }));
};

/** The checkpoint 2 report: gates, the ad next to the real game, where every asset came from, and what it cost. */
export const reportHtml = (input: ReportInput, dir: string) => {
  const link = (file: string) => escape(relative(dir, file));
  const ok = input.gates.every((gate) => gate.ok);
  const main = input.viewports.find((result) => result.viewport.name === 'iphone-landscape') ?? input.viewports[0];
  const pairs = main ? pairFrames(input.reference, main.shots) : [];
  const counts = provenanceCounts(input.assets);
  const total = input.costs.reduce((sum, cost) => sum + cost.costUsd, 0);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escape(input.title)} · factory report</title>
<style>
body{font:15px/1.5 system-ui,sans-serif;margin:32px;color:#222;max-width:1400px}
h1{margin:0 0 4px}.verdict{font-weight:600;color:${ok ? '#1a7f37' : '#b42318'}}
table{border-collapse:collapse;margin:12px 0}td,th{border:1px solid #ddd;padding:6px 10px;text-align:left;vertical-align:top}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0}.pair img,.grid img{width:100%;border:1px solid #ccc}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}figcaption{font-size:13px;color:#555}
code{background:#f3f3f3;padding:1px 4px;border-radius:3px}
</style></head><body>
<h1>${escape(input.title)}</h1>
<p>Run <code>${escape(input.runId)}</code> · game <code>games/${escape(input.slug)}/</code></p>
<p class="verdict">${ok ? 'All gates passed.' : 'Some gates failed; see below.'}</p>
<p>Approve with <code>pnpm factory approve ${escape(input.runId)}</code>, or fix the game and run <code>pnpm factory resume ${escape(input.runId)}</code> to verify again.</p>
<h2>Gates</h2>
<table><tr><th>Gate</th><th>Result</th><th>Detail</th></tr>
${input.gates.map((gate) => `<tr><td>${escape(gate.name)}</td><td>${gate.ok ? '✅' : '❌'}</td><td>${escape(gate.detail)}</td></tr>`).join('\n')}
</table>
<h2>The ad next to the real game</h2>
${pairs
  .map(
    ({ shot, frame }) =>
      `<div class="pair"><figure><img src="${link(frame.file)}"><figcaption>Real game, ${escape(frame.caption)}</figcaption></figure><figure><img src="${link(shot)}"><figcaption>Ad, ${escape(shot.split('/').at(-1)!)}</figcaption></figure></div>`,
  )
  .join('\n')}
<h2>Every screen size</h2>
<table><tr><th>Size</th><th>Covers the screen</th><th>Animates</th><th>Errors</th></tr>
${input.viewports
  .map(
    (result) =>
      `<tr><td>${result.viewport.name} ${result.viewport.width}×${result.viewport.height}</td><td>${result.covered ? '✅' : '❌'}</td><td>${result.animates ? '✅' : '❌'}</td><td>${escape(result.errors.join('; ') || '—')}</td></tr>`,
  )
  .join('\n')}
</table>
<div class="grid">${input.viewports.flatMap((result) => result.shots.slice(-1).map((shot) => `<figure><img src="${link(shot)}"><figcaption>${result.viewport.name}</figcaption></figure>`)).join('')}</div>
<h2>Where the assets came from</h2>
<p>${Object.entries(counts).map(([from, count]) => `${count} ${from}`).join(', ') || 'The code agent did not list its assets.'}</p>
<table><tr><th>Asset</th><th>From</th><th>Source</th></tr>
${input.assets.map((asset) => `<tr><td>${escape(asset.asset)}</td><td>${escape(asset.from)}</td><td>${escape(asset.source ?? '')}</td></tr>`).join('\n')}
</table>
<h2>Model cost</h2>
<table>${input.costs.map((cost) => `<tr><td>${escape(cost.stage)}</td><td>$${cost.costUsd.toFixed(2)}</td></tr>`).join('')}<tr><th>Total</th><th>$${total.toFixed(2)}</th></tr></table>
<p>Costs are what the model backends reported; HTTP APIs report none here.</p>
</body></html>
`;
};
