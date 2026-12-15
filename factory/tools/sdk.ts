import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

import { exec as defaultExec, type Exec } from './exec.ts';

export type Tools = {
  sdkRoot: string;
  adb: string | null;
  emulator: string | null;
  sdkmanager: string | null;
  avdmanager: string | null;
  apkeep: string | null;
  uv: string | null;
  ffmpeg: string | null;
  cwebp: string | null;
  javaHome: string | null;
  /** Environment for Android SDK tools: SDK root and Java set. */
  env: NodeJS.ProcessEnv;
};

const which = (name: string, env: NodeJS.ProcessEnv) =>
  (env.PATH ?? '')
    .split(delimiter)
    .map((dir) => join(dir, name))
    .find((path) => existsSync(path)) ?? null;

const first = (...paths: (string | null | undefined)[]) => paths.find((path): path is string => Boolean(path && existsSync(path))) ?? null;

const CMDLINE = (root: string) => [
  join(root, 'cmdline-tools', 'latest', 'bin'),
  '/opt/homebrew/share/android-commandlinetools/cmdline-tools/latest/bin',
];

export const findTools = async (env: NodeJS.ProcessEnv = process.env, run: Exec = defaultExec): Promise<Tools> => {
  const home = homedir();
  const sdkRoot = env.ANDROID_HOME ?? env.ANDROID_SDK_ROOT ?? join(home, 'Library', 'Android', 'sdk');
  let javaHome = env.JAVA_HOME ?? null;
  if (!javaHome) {
    const result = await run('/usr/libexec/java_home', []).catch(() => null);
    javaHome = result?.code === 0 ? result.stdout.toString('utf8').trim() : first('/Applications/Android Studio.app/Contents/jbr/Contents/Home');
  }
  return {
    sdkRoot,
    adb: first(join(sdkRoot, 'platform-tools', 'adb')) ?? which('adb', env),
    emulator: first(join(sdkRoot, 'emulator', 'emulator')) ?? which('emulator', env),
    sdkmanager: first(...CMDLINE(sdkRoot).map((dir) => join(dir, 'sdkmanager'))) ?? which('sdkmanager', env),
    avdmanager: first(...CMDLINE(sdkRoot).map((dir) => join(dir, 'avdmanager'))) ?? which('avdmanager', env),
    apkeep: which('apkeep', env) ?? first(join(home, '.cargo', 'bin', 'apkeep')),
    uv: which('uv', env) ?? first('/opt/homebrew/bin/uv', join(home, '.local', 'bin', 'uv')),
    ffmpeg: which('ffmpeg', env) ?? first('/opt/homebrew/bin/ffmpeg'),
    cwebp: which('cwebp', env) ?? first('/opt/homebrew/bin/cwebp'),
    javaHome,
    env: { ...env, ANDROID_HOME: sdkRoot, ANDROID_SDK_ROOT: sdkRoot, ...(javaHome ? { JAVA_HOME: javaHome } : {}) },
  };
};

export const need = <K extends keyof Tools>(tools: Tools, name: K): NonNullable<Tools[K]> => {
  const value = tools[name];
  if (!value) throw new Error(`${String(name)} is not installed. Run \`pnpm factory doctor\` for the fix.`);
  return value as NonNullable<Tools[K]>;
};

/** Python with UnityPy and Pillow, through uv, without touching the system Python. */
const PYTHON_PACKAGES = ['UnityPy==1.25.4', 'Pillow==13.0.0', 'numpy==2.5.5', 'scipy==1.18.1'];

export const pythonArgs = (script: string, args: string[]) => ['run', '--python', '3.12', ...PYTHON_PACKAGES.flatMap((name) => ['--with', name]), 'python', script, ...args];
