import type { WallpaperId } from '../catalog';

/**
 * The look of Toca Boca World's Home Designer, sampled from the App Store screenshots: flat
 * pastels with thick dark outlines, a cream inventory panel with round teal category tabs, the
 * green check button, rounded heavy lettering.
 *
 * "Wallop Toca Boca" is the brand face (not yet delivered to this project — see the project's
 * DEV-TODO); until it is, the canvas falls back to a rounded system face.
 */
export const FONT_FAMILY =
  '"Wallop Toca Boca", "Nunito", ui-rounded, "SF Pro Rounded", system-ui, sans-serif';

export const FONT_SPECS = ['700 24px "Wallop Toca Boca"'] as const;

export const FONT_WEIGHT = 700;

export const COLORS = {
  ink: '#1f1f27',
  white: '#ffffff',
  backdrop: '#dcefff',
  backdropDots: 'rgba(255, 255, 255, 0.55)',
  baseboard: '#ffffff',
  floor: '#e9b27c',
  floorDark: '#d39a63',
  floorLine: 'rgba(31, 31, 39, 0.28)',
  rug: '#ffffff',
  rugStripe: '#ff6b7f',
  shadow: 'rgba(31, 31, 39, 0.18)',
  panel: '#fff8e8',
  panelEdge: '#1f1f27',
  card: '#ffffff',
  cardEdge: '#e5d9bf',
  cardUsed: 'rgba(255, 248, 232, 0.72)',
  tab: '#ffffff',
  tabActive: '#3ed6d0',
  tabActiveDark: '#22a9a4',
  check: '#36c25b',
  checkDark: '#228c3d',
  disabled: '#c9c9cf',
  pill: '#ffffff',
  hintRibbon: 'rgba(31, 31, 39, 0.8)',
  bannerLight: '#fff6a8',
  bannerDark: '#ffb21f',
  removeTint: 'rgba(255, 90, 90, 0.35)',
  poof: 'rgba(255, 255, 255, 0.9)',
  sparkle: '#fff7c2',
} as const;

export type WallpaperStyle = {
  base: string;
  stripe: string;
  motif: 'hearts' | 'dots' | 'stars' | 'stripes';
  motifColor: string;
};

/** The four wallpapers of the paint tab. */
export const WALLPAPERS: Record<WallpaperId, WallpaperStyle> = {
  candy: {
    base: '#ffe1e6',
    stripe: '#ffc9d3',
    motif: 'hearts',
    motifColor: '#ff8fa3',
  },
  mint: {
    base: '#d9f6e9',
    stripe: '#c3eedb',
    motif: 'dots',
    motifColor: '#ffffff',
  },
  sky: {
    base: '#dfe9ff',
    stripe: '#cbdcff',
    motif: 'stars',
    motifColor: '#ffd23f',
  },
  sunny: {
    base: '#fff3c4',
    stripe: '#ffe7a0',
    motif: 'stripes',
    motifColor: '#ffd36b',
  },
};

export const OUTLINE = {
  thin: 3,
  regular: 5,
  heavy: 8,
} as const;
