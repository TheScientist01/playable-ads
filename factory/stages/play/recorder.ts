import { join } from 'node:path';

import type { Device } from '../../tools/adb.ts';

export type Segment = { file: string; startMs: number; endMs: number };

/**
 * Records the screen in back-to-back segments (Android caps one recording at three minutes), pulling each
 * one off the device as it finishes. Times are on the same clock as the action log.
 */
export const startRecorder = (device: Device, dir: string, segmentSeconds: number, clock: () => number) => {
  const segments: Segment[] = [];
  const errors: string[] = [];
  let stopping = false;
  let quickFailures = 0;
  const loop = (async () => {
    for (let index = 1; !stopping; index++) {
      const remote = `/sdcard/factory-rec-${index}.mp4`;
      const startMs = clock();
      await device.record(remote, segmentSeconds).catch((error: unknown) => errors.push(String(error)));
      const endMs = clock();
      const file = join(dir, `segment-${String(index).padStart(3, '0')}.mp4`);
      try {
        await device.pull(remote, file);
        await device.shell(`rm -f ${remote}`);
        segments.push({ file, startMs, endMs });
        quickFailures = 0;
      } catch (error) {
        errors.push(String(error));
        if (endMs - startMs < 1000 && ++quickFailures >= 3) {
          errors.push('Screen recording keeps failing; the run continues without video.');
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  })();
  return {
    segments,
    errors,
    stop: async () => {
      stopping = true;
      await device.stopRecording().catch(() => {});
      await loop;
      return segments;
    },
  };
};
