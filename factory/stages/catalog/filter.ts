import type { RawAsset } from '../extract/extract-stage.ts';

const isImage = (asset: RawAsset) => asset.type === 'Texture2D' || asset.type === 'Sprite' || asset.type === 'Slice';

const PREFERENCE: Partial<Record<RawAsset['type'], number>> = { Sprite: 2, Slice: 1 };

/** Drops what cannot be useful art: tiny images, near-empty or flat ones, repeats of the same picture, and atlases already cut into slices. */
export const filterAssets = (assets: RawAsset[], minSide: number) => {
  const seen = new Set<string>();
  const kept: RawAsset[] = [];
  let dropped = 0;
  // Sprites, then slices: a piece cut from an atlas is more useful than the atlas texture it repeats.
  const ordered = [...assets].sort((a, b) => (PREFERENCE[b.type] ?? 0) - (PREFERENCE[a.type] ?? 0));
  for (const asset of ordered) {
    if (asset.sliced) {
      dropped++;
      continue;
    }
    if (isImage(asset)) {
      const small = Math.min(asset.width ?? 0, asset.height ?? 0) < minSide;
      const empty = (asset.opaque ?? 1) < 0.02 || (asset.colors ?? 99) <= 1;
      const key = `${asset.ahash}:${asset.width}x${asset.height}`;
      if (small || empty || seen.has(key)) {
        dropped++;
        continue;
      }
      seen.add(key);
    }
    kept.push(asset);
  }
  return { kept, dropped };
};

const NUMBERED = /^(.*?)[\s_-]*\(?(\d{1,4})\)?$/;

export type Animation = { name: string; frames: string[] };

/** Frame sequences named like `archer_walk_01` … `archer_walk_08`, as ordered lists of asset ids. */
export const groupSequences = (assets: { id: string; name: string; type: string }[], minFrames = 3): Animation[] => {
  const groups = new Map<string, { index: number; id: string }[]>();
  for (const asset of assets) {
    if (asset.type !== 'Sprite' && asset.type !== 'Texture2D') continue;
    const match = NUMBERED.exec(asset.name.replace(/\.(png|jpe?g)$/i, ''));
    if (!match || !match[1]) continue;
    const key = `${asset.type}:${match[1].toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), { index: Number(match[2]), id: asset.id }]);
  }
  return [...groups.entries()]
    .filter(([, frames]) => new Set(frames.map((frame) => frame.index)).size >= minFrames)
    .map(([key, frames]) => ({
      name: key.split(':')[1],
      frames: frames.sort((a, b) => a.index - b.index).map((frame) => frame.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

const USEFUL = /(ui|hud|button|btn|icon|unit|troop|hero|char|building|tower|wall|fx|effect|vfx|particle|explo|fire|smoke|coin|gem|card|banner|star|reward|chest|map|bg|background|tile|terrain)/i;

/** Which images to label first when there are more than the labelling budget: likely art, then bigger. */
export const labellingOrder = <T extends { name: string; container: string | null; width?: number; height?: number }>(assets: T[]) =>
  [...assets].sort((a, b) => {
    const useful = (asset: T) => Number(USEFUL.test(`${asset.container ?? ''} ${asset.name}`));
    const area = (asset: T) => (asset.width ?? 0) * (asset.height ?? 0);
    return useful(b) - useful(a) || area(b) - area(a);
  });
