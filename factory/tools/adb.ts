import { execText, exec as defaultExec, type Exec } from './exec.ts';
import { pngSize } from './image.ts';

export type Size = { width: number; height: number };

/** Everything the factory does to a phone, so stages can be tested with a fake one. */
export type Device = {
  serial: string;
  screenshot: () => Promise<Buffer>;
  tap: (x: number, y: number) => Promise<void>;
  swipe: (x1: number, y1: number, x2: number, y2: number, ms: number) => Promise<void>;
  back: () => Promise<void>;
  text: (value: string) => Promise<void>;
  install: (apks: string[]) => Promise<void>;
  pushObb: (pkg: string, files: string[]) => Promise<void>;
  launch: (pkg: string) => Promise<void>;
  stop: (pkg: string) => Promise<void>;
  /** The package of the app in the foreground, if any. */
  foreground: () => Promise<string | null>;
  shell: (command: string, timeoutMs?: number) => Promise<string>;
  pull: (remote: string, local: string) => Promise<void>;
  /** Becomes root if the image allows it; false on Play Store images. */
  root: () => Promise<boolean>;
  /** Records the screen to `remote` for up to `seconds`, resolving when the recording ends. */
  record: (remote: string, seconds: number) => Promise<void>;
  stopRecording: () => Promise<void>;
};

/** `input text` treats spaces and shell characters specially. */
export const escapeInputText = (value: string) => value.replace(/[^A-Za-z0-9@._\- ]/g, '').replace(/ /g, '%s');

export const adbDevice = (adb: string, serial: string, run: Exec = defaultExec): Device => {
  const call = (args: string[], timeoutMs = 60_000) => execText(run, adb, ['-s', serial, ...args], { timeoutMs });
  const shell = (command: string, timeoutMs?: number) => call(['shell', command], timeoutMs);
  const round = Math.round;
  return {
    serial,
    screenshot: async () => {
      const result = await run(adb, ['-s', serial, 'exec-out', 'screencap', '-p'], { timeoutMs: 30_000 });
      if (result.code !== 0) throw new Error(`screencap failed: ${result.stderr.slice(-300)}`);
      pngSize(result.stdout);
      return result.stdout;
    },
    tap: async (x, y) => void (await shell(`input tap ${round(x)} ${round(y)}`)),
    swipe: async (x1, y1, x2, y2, ms) => void (await shell(`input swipe ${round(x1)} ${round(y1)} ${round(x2)} ${round(y2)} ${round(ms)}`)),
    back: async () => void (await shell('input keyevent KEYCODE_BACK')),
    text: async (value) => void (await shell(`input text '${escapeInputText(value)}'`)),
    install: async (apks) => void (await call([apks.length > 1 ? 'install-multiple' : 'install', '-r', '-g', ...apks], 15 * 60_000)),
    pushObb: async (pkg, files) => {
      if (!files.length) return;
      await shell(`mkdir -p /sdcard/Android/obb/${pkg}`);
      for (const file of files) await call(['push', file, `/sdcard/Android/obb/${pkg}/`], 15 * 60_000);
    },
    launch: async (pkg) => void (await shell(`monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`)),
    stop: async (pkg) => void (await shell(`am force-stop ${pkg}`)),
    foreground: async () => {
      const text = await shell('dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | head -n 1');
      return /\s([\w.]+)\/[\w.$]+/.exec(text)?.[1] ?? null;
    },
    shell,
    pull: async (remote, local) => void (await call(['pull', remote, local], 60 * 60_000)),
    root: async () => {
      const result = await run(adb, ['-s', serial, 'root'], { timeoutMs: 30_000 });
      const said = `${result.stdout.toString('utf8')} ${result.stderr}`;
      if (result.code !== 0 || /cannot run as root|production builds/i.test(said)) return false;
      await call(['wait-for-device'], 120_000);
      return (await shell('id -u')).trim() === '0';
    },
    record: async (remote, seconds) => {
      await run(adb, ['-s', serial, 'shell', `screenrecord --time-limit ${round(seconds)} --bit-rate 6000000 ${remote}`], {
        timeoutMs: (seconds + 30) * 1000,
      });
    },
    stopRecording: async () => {
      await run(adb, ['-s', serial, 'shell', 'pkill -INT screenrecord'], { timeoutMs: 15_000 });
    },
  };
};
