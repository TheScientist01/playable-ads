import type { RawAsset } from '../extract/extract-stage.ts';

const isImage = (asset: RawAsset) => asset.type === 'Texture2D' || asset.type === 'Sprite' || asset.type === 'Slice';

const PREFERENCE: Partial<Record<RawAsset['type'], number>> = { Sprite: 2, Slice: 1 };

/** Drops what cannot be useful art: tiny images, near-empty or flat ones, repeats of the same picture, and atlases already cut into slices. */
export const filterAssets = (assets: RawAsset[], minSide: number) => {
  // The same picture often ships twice (two bundles, two atlas variants), a pixel or two apart in size.
  const seen = new Map<string, [number, number][]>();
  const repeat = (asset: RawAsset) => {
    const sizes = seen.get(asset.ahash ?? '') ?? [];
    const width = asset.width ?? 0;
    const height = asset.height ?? 0;
    if (sizes.some(([w, h]) => Math.abs(w - width) <= 3 && Math.abs(h - height) <= 3)) return true;
    seen.set(asset.ahash ?? '', [...sizes, [width, height]]);
    return false;
  };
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
      if (small || empty || repeat(asset)) {
        dropped++;
        continue;
      }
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

type Box = [number, number, number, number];
export type Sliced = { id: string; name: string; type: string; parent?: string; box?: Box };

/** Centres of slices grouped into evenly spaced lanes (columns or rows), or null when they are not even. */
const lanes = (centres: number[], tolerance: number) => {
  const sorted = [...centres].sort((a, b) => a - b);
  const found: number[] = [];
  for (const centre of sorted) if (!found.length || centre - found[found.length - 1] > tolerance) found.push(centre);
  const gaps = found.slice(1).map((centre, i) => centre - found[i]);
  return gaps.length && Math.max(...gaps) > Math.min(...gaps) * 1.3 ? null : found.length;
};

/** Sprite sheets: an atlas whose slices sit on an evenly spaced grid, with similar heights, is one
 *  animation in reading order. Widths may differ: a spinning coin is thin side-on. */
export const gridSheets = (assets: Sliced[], minFrames = 4, maxFrames = 64): Animation[] => {
  const byParent = new Map<string, (Sliced & { box: Box })[]>();
  for (const asset of assets) {
    if (asset.type === 'Slice' && asset.parent && asset.box) byParent.set(asset.parent, [...(byParent.get(asset.parent) ?? []), asset as Sliced & { box: Box }]);
  }
  const animations: Animation[] = [];
  for (const slices of byParent.values()) {
    if (slices.length < minFrames || slices.length > maxFrames) continue;
    const heights = slices.map((slice) => slice.box[3]).sort((a, b) => a - b);
    const height = heights[Math.floor(heights.length / 2)];
    if (heights[0] < height * 0.65 || heights[heights.length - 1] > height * 1.35) continue;
    const width = Math.max(...slices.map((slice) => slice.box[2]));
    const columns = lanes(slices.map((slice) => slice.box[0] + slice.box[2] / 2), width / 2);
    const rows = lanes(slices.map((slice) => slice.box[1] + slice.box[3] / 2), height / 2);
    if (!columns || !rows || columns * rows < slices.length || slices.length < columns * rows * 0.75) continue;
    const ordered = [...slices].sort((a, b) => Math.round((a.box[1] - b.box[1]) / (height / 2)) || a.box[0] - b.box[0]);
    animations.push({ name: slices[0].name.split('@')[0].toLowerCase(), frames: ordered.map((slice) => slice.id) });
  }
  return animations.sort((a, b) => a.name.localeCompare(b.name));
};

const USEFUL = /(ui|hud|button|btn|icon|unit|troop|hero|char|building|tower|wall|fx|effect|vfx|particle|explo|fire|smoke|coin|gem|card|banner|star|reward|chest|map|bg|background|tile|terrain)/i;

/** Which images to label first when there are more than the labelling budget: likely art, then bigger. */
export const labellingOrder = <T extends { name: string; container: string | null; width?: number; height?: number }>(assets: T[]) =>
  [...assets].sort((a, b) => {
    const useful = (asset: T) => Number(USEFUL.test(`${asset.container ?? ''} ${asset.name}`));
    const area = (asset: T) => (asset.width ?? 0) * (asset.height ?? 0);
    return useful(b) - useful(a) || area(b) - area(a);
  });
