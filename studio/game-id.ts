export type GameId = { package: string; name: string };

const PACKAGE = /^[A-Za-z][\w]*(\.[A-Za-z0-9_]+)+$/;

/** A Play Store link, a package id or just the game's name, as the factory's package id plus a display name. */
export const parseGame = (input: string): GameId => {
  const text = input.trim();
  if (!text) throw new Error('Name the game, or paste its Google Play link.');
  if (/^https?:\/\//i.test(text)) {
    const id = new URL(text).searchParams.get('id');
    if (!id || !PACKAGE.test(id)) throw new Error('That link has no app id: use a play.google.com/store/apps/details?id=… link.');
    return { package: id, name: id };
  }
  if (PACKAGE.test(text)) return { package: text, name: text };
  const words = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (!words.length) throw new Error('Use letters or digits in the game name.');
  const slug = words.join('_').slice(0, 40);
  return { package: `studio.${/^[a-z]/.test(slug) ? slug : `game_${slug}`}`, name: text.slice(0, 80) };
};
