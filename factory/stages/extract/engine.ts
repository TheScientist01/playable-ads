export type Engine = 'unity' | 'unreal' | 'cocos' | 'godot' | 'unknown';

/** The engine a game was built with, from the file names inside its APKs (native libraries live in the ABI split). */
export const detectEngine = (names: string[]): Engine => {
  if (names.some((name) => /^lib\/[^/]+\/libunity\.so$/.test(name) || name.startsWith('assets/bin/Data/'))) return 'unity';
  if (names.some((name) => /^lib\/[^/]+\/lib(UE4|Unreal)\.so$/.test(name))) return 'unreal';
  if (names.some((name) => /^lib\/[^/]+\/libcocos/.test(name) || name.startsWith('assets/res/') && name.endsWith('.jsc'))) return 'cocos';
  if (names.some((name) => /^lib\/[^/]+\/libgodot_android\.so$/.test(name))) return 'godot';
  return 'unknown';
};
