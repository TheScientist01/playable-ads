/**
 * Every text of the mini-game. The canvas texts (hints, COMBO, the end banner) are drawn as plain
 * text, so keep them free of formatting.
 */
export const TRANSLATIONS = {
  'start.title': {
    'en-US': 'Level 1',
  },
  'start.subtitle': {
    'en-US': 'Serve your customers before they leave!',
  },
  'hint.cook': {
    'en-US': 'Tap to cook!',
  },
  'hint.serve': {
    'en-US': 'Tap the dish to serve!',
  },
  'hint.burnt': {
    'en-US': 'Burnt! Tap to throw it away',
  },
  'fx.combo': {
    'en-US': 'COMBO',
  },
  'fx.goalReached': {
    'en-US': 'Goal reached!',
  },
  'fx.timeUp': {
    'en-US': "Time's up!",
  },
  'result.winTitle': {
    'en-US': 'Level complete!',
  },
  'result.loseTitle': {
    'en-US': "Time's up!",
  },
  'result.cta': {
    'en-US': 'Play now',
  },
  'result.retry': {
    'en-US': 'Play again',
  },
  'aria.game': {
    'en-US': 'Cooking Diary restaurant mini-game',
  },
  'card.play': {
    'en-US': 'Play',
  },
  'card.store': {
    'en-US': 'Open Cooking Diary in the app store',
  },
  'controls.mute': {
    'en-US': 'Mute sound',
  },
  'controls.unmute': {
    'en-US': 'Turn sound on',
  },
} as const;
