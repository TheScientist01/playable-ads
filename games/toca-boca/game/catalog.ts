/**
 * What the inventory offers. The art is real Toca Boca World art: furniture-pack illustrations
 * from the webshop's Figma file cut out of their backgrounds, and two Toca kids. Each piece can be
 * placed once.
 */

export const FURNITURE_IDS = [
  'foxCorner',
  'readingNook',
  'chillCorner',
  'gamerCorner',
  'creatorCorner',
  'winterCorner',
  'windowBamboo',
] as const;

export const FRIEND_IDS = ['spray', 'bunny'] as const;

export type FurnitureId = (typeof FURNITURE_IDS)[number];
export type FriendId = (typeof FRIEND_IDS)[number];
export type PieceId = FurnitureId | FriendId;

export type TabId = 'furniture' | 'friends' | 'paint';

export const TABS: readonly TabId[] = ['furniture', 'friends', 'paint'];

export const isFurniture = (piece: PieceId): piece is FurnitureId =>
  (FURNITURE_IDS as readonly string[]).includes(piece);

/** Drawn height in the room (logical px); the art keeps its own aspect ratio. */
export const PIECE_HEIGHT: Record<PieceId, number> = {
  foxCorner: 214,
  readingNook: 206,
  chillCorner: 206,
  gamerCorner: 214,
  creatorCorner: 214,
  winterCorner: 220,
  windowBamboo: 230,
  spray: 168,
  bunny: 172,
};

export const WALLPAPER_IDS = ['candy', 'mint', 'sky', 'sunny'] as const;

export type WallpaperId = (typeof WALLPAPER_IDS)[number];
