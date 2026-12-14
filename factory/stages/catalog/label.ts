import { completeJson } from '../../models/json.ts';
import type { Model } from '../../models/model.ts';

export const ROLES = ['unit', 'building', 'character', 'ui', 'icon', 'effect', 'background', 'terrain', 'prop', 'text', 'other'] as const;
export type AssetRole = (typeof ROLES)[number];
export type Label = { role: AssetRole; description: string; tags: string[] };

export type SheetItem = { id: string; name: string; container: string | null; width?: number; height?: number };

export const labelPrompt = (items: SheetItem[]) =>
  [
    'This contact sheet shows images extracted from a mobile game, one per numbered cell (numbers are under each cell).',
    'Their original names and paths, which are often the best clue:',
    ...items.map((item, i) => `${i + 1}. ${item.name}${item.container ? ` (${item.container})` : ''} ${item.width}×${item.height}`),
    '',
    `For every cell, say what it is. "role" is one of: ${ROLES.join(', ')}.`,
    '"description" is a few words a game developer would use ("red End Battle button", "archer walking, frame 3", "gold coin icon").',
    '"tags" are 1–4 lowercase words (era, colour, faction, state...).',
    'Answer with JSON only: [{"n": 1, "role": "ui", "description": "...", "tags": ["..."]}, ...]',
  ].join('\n');

export const parseLabels = (value: unknown, count: number): Map<number, Label> => {
  if (!Array.isArray(value)) throw new Error('expected a JSON array');
  const labels = new Map<number, Label>();
  for (const raw of value as Record<string, unknown>[]) {
    const n = Number(raw?.n);
    if (!Number.isInteger(n) || n < 1 || n > count) continue;
    const role = (ROLES as readonly string[]).includes(String(raw.role)) ? (raw.role as AssetRole) : 'other';
    const tags = Array.isArray(raw.tags) ? raw.tags.map(String).slice(0, 4) : [];
    labels.set(n, { role, description: String(raw.description ?? '').slice(0, 120), tags });
  }
  if (labels.size < Math.ceil(count / 2)) throw new Error(`labels for only ${labels.size} of ${count} cells`);
  return labels;
};

export const labelSheet = async (model: Model, sheet: string, items: SheetItem[]) =>
  completeJson(model, { prompt: labelPrompt(items), images: [{ path: sheet }] }, (value) => parseLabels(value, items.length));

/** Runs `work` over `items` with at most `limit` in flight. */
export const inBatches = async <T, R>(items: T[], limit: number, work: (item: T, index: number) => Promise<R>) => {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await work(items[index], index);
      }
    }),
  );
  return results;
};
