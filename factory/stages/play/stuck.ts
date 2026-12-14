import { hammingDistance } from '../../tools/image.ts';

/**
 * Notices when the agent's actions stop changing the screen. Only screens after real actions count, so a
 * loading screen the agent is deliberately waiting on is not "stuck".
 */
export const createStuckDetector = (repeats: number, tolerance = 4) => {
  const recent: string[] = [];
  let level = 0;
  return {
    push: (hash: string) => {
      recent.push(hash);
      if (recent.length > repeats) recent.shift();
    },
    stuck: () => recent.length >= repeats && recent.every((hash) => hammingDistance(hash, recent[0]) <= tolerance),
    /** How hard to try getting unstuck: 1 hint the model, 2 press back, 3 relaunch the app, 4 restore the last checkpoint. */
    escalate: () => {
      level = Math.min(level + 1, 4);
      recent.length = 0;
      return level;
    },
    /** Progress was made; start the escalation over. */
    progress: () => {
      level = 0;
      recent.length = 0;
    },
  };
};
