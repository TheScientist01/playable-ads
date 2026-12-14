export type Goal = { id: string; text: string };

export const goalsFor = (rounds: number): Goal[] => [
  {
    id: 'enter',
    text:
      'Get into the game: wait through loading, accept terms/consent, pick any age that is an adult, dismiss notification or ' +
      'rating prompts, and always choose guest play, skip or later. The goal is done when you see the game itself (or its tutorial).',
  },
  {
    id: 'tutorial',
    text: 'Finish the tutorial by doing what its pointers and characters ask. The goal is done when the game stops guiding you.',
  },
  {
    id: 'core',
    text:
      'Reach the core gameplay: the activity players repeat most (a battle, a level, a match, a run). Prefer the main mode. ' +
      'The goal is done when you are inside it.',
  },
  {
    id: 'rounds',
    text:
      `Play ${rounds} full rounds of the core gameplay, trying to win and using its most exciting mechanics, so the recording shows it well. ` +
      'Between rounds, start the next one the quickest way. Keep a count in "note". The goal is done after the last round ends.',
  },
];

export const SYSTEM = `You are playing an Android game on an emulator, by looking at screenshots and choosing one action at a time.
The recording of your play is used to rebuild a short playable ad of this game, so play it like a real player would.

Rules you must never break:
- Never sign in with any account, never enter personal data, never make a purchase. Choose guest, skip, later or close.
- If a payment, store or subscription screen appears, label "screen" as "purchase" and press back or close it.
- Never chat with other players or post anything.

Answer with JSON only, in this shape:
{"observation": "what is on screen, briefly",
 "screen": "one or two words: loading, consent, menu, tutorial, battle, level, result, popup, purchase, ...",
 "goal_done": false,
 "action": {"type": "tap", "x": 0, "y": 0},
 "note": "optional: anything to remember for later steps"}

Action types: tap {x,y}; long_press {x,y,ms}; swipe {x,y,x2,y2,ms} (drag, scroll or aim); wait {seconds} (when something is loading or animating);
back; text {text}; stuck (only when nothing on screen can be acted on).
Coordinates are pixels in the screenshot you are shown, origin top-left. Aim for the centre of buttons.`;

export type StepContext = {
  goal: Goal;
  goalIndex: number;
  goalCount: number;
  frame: { width: number; height: number };
  history: string[];
  notes: string[];
  hint?: string;
};

export const stepPrompt = ({ goal, goalIndex, goalCount, frame, history, notes, hint }: StepContext) =>
  [
    `Current goal (${goalIndex + 1} of ${goalCount}): ${goal.text}`,
    `The screenshot is ${frame.width}×${frame.height} pixels.`,
    history.length ? `Your last actions, oldest first:\n${history.map((line) => `- ${line}`).join('\n')}` : 'This is your first action.',
    notes.length ? `Your notes so far:\n${notes.map((line) => `- ${line}`).join('\n')}` : '',
    hint ? `Important: ${hint}` : '',
    'Choose the next action.',
  ]
    .filter(Boolean)
    .join('\n\n');
