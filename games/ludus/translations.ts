/**
 * Every text of the mini-game. The canvas texts (HUD, buttons, hints, "Fight!") are drawn as plain
 * text, so keep them free of formatting; names and leagues mirror the real match screen.
 */
export const TRANSLATIONS = {
  'start.title': {
    'en-US': 'Hi! Merge your heroes and win the arena!',
  },
  'start.subtitle': {
    'en-US': 'Summon heroes, merge two of a kind, then fight',
  },
  'hud.playerName': {
    'en-US': 'You',
  },
  'hud.playerLeague': {
    'en-US': 'Beginner',
  },
  'hud.rivalName': {
    'en-US': 'Pro_Gamer',
  },
  'hud.rivalLeague': {
    'en-US': 'Grand-Master',
  },
  'hud.versus': {
    'en-US': 'Vs',
  },
  'controls.summon': {
    'en-US': 'Summon',
  },
  'controls.battle': {
    'en-US': 'To battle',
  },
  'hint.summon': {
    'en-US': 'Tap to summon!',
  },
  'hint.merge': {
    'en-US': 'Drag to merge!',
  },
  'hint.rocks': {
    'en-US': 'Merge next to rocks to break them!',
  },
  'hint.battle': {
    'en-US': 'Tap to battle!',
  },
  'battle.fight': {
    'en-US': 'Fight!',
  },
  'result.winTitle': {
    'en-US': 'Victory',
  },
  'result.loseTitle': {
    'en-US': 'Defeat',
  },
  'result.cta': {
    'en-US': 'Play now',
  },
  'result.retry': {
    'en-US': 'Play again',
  },
  'aria.game': {
    'en-US': 'LUDUS merge arena mini-game',
  },
  'card.tapToPlay': {
    'en-US': 'Tap to play!',
  },
  'card.level': {
    'en-US': 'Lv.1',
  },
  'card.store': {
    'en-US': 'Open LUDUS in the app store',
  },
  'controls.mute': {
    'en-US': 'Mute sound',
  },
  'controls.unmute': {
    'en-US': 'Turn sound on',
  },
} as const;
