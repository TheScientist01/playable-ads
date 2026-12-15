import { existsSync, statfsSync } from 'node:fs';
import { homedir } from 'node:os';

import type { Env, FactoryConfig, Role } from '../config.ts';
import { pickChoice, type Availability } from '../models/select.ts';
import { googleCredentials } from '../stages/fetch.ts';
import { avdDir, createAvd, DATA_GB, imageDir, imageInstalled } from './emulator.ts';
import { execText, exec as defaultExec, type Exec } from './exec.ts';
import { need, pythonArgs, type Tools } from './sdk.ts';

export type Check = { name: string; ok: boolean; detail: string; fix?: string; optional?: boolean };

const freeGb = (path: string) => {
  const stats = statfsSync(path);
  return (stats.bavail * stats.bsize) / 1024 ** 3;
};

export const checks = (tools: Tools, config: FactoryConfig, availability: Availability, env: Env): Check[] => {
  const tool = (name: string, path: string | null, fix: string, optional = false): Check => ({ name, ok: Boolean(path), detail: path ?? 'not found', fix, optional });
  const roles: Check[] = (['play', 'asset', 'video', 'code'] as Role[]).map((role) => {
    try {
      const choice = pickChoice(role, config.models[role], availability);
      return { name: `Model for ${role}`, ok: true, detail: `${choice.backend}:${choice.model}` };
    } catch (error) {
      return { name: `Model for ${role}`, ok: false, detail: String(error instanceof Error ? error.message : error), fix: 'Log in to `claude`, or add an API key to factory/.env.local.' };
    }
  });
  return [
    { name: 'Android SDK', ok: existsSync(tools.sdkRoot), detail: tools.sdkRoot, fix: 'Install Android Studio, or set ANDROID_HOME.' },
    tool('adb', tools.adb, 'Install the SDK platform-tools: `pnpm factory setup`.'),
    tool('emulator', tools.emulator, 'Install the SDK emulator: `pnpm factory setup`.'),
    tool('sdkmanager / avdmanager', tools.sdkmanager && tools.avdmanager, '`brew install --cask android-commandlinetools`.'),
    tool('Java (for the SDK tools)', tools.javaHome, 'Install a JDK, e.g. `brew install --cask temurin`.'),
    {
      name: `Emulator image ${config.emulator.image}`,
      ok: imageInstalled(tools, config.emulator.image),
      detail: imageDir(tools, config.emulator.image),
      fix: '`pnpm factory setup`.',
    },
    { name: `Emulator "${config.emulator.avd}"`, ok: existsSync(avdDir(config.emulator.avd)), detail: avdDir(config.emulator.avd), fix: '`pnpm factory setup`.' },
    {
      name: 'Free disk space',
      ok: freeGb(homedir()) >= DATA_GB * 1.2 + 6,
      detail: `${freeGb(homedir()).toFixed(0)} GB free; the emulator needs ${(DATA_GB * 1.2).toFixed(0)} GB to start, plus room for downloads and recordings`,
      fix: 'Free some disk space.',
    },
    tool('apkeep', tools.apkeep, '`cargo install apkeep`.'),
    tool('uv (Python for UnityPy)', tools.uv, '`brew install uv`.'),
    tool('ffmpeg', tools.ffmpeg, '`brew install ffmpeg`.'),
    tool('cwebp (WebP assets)', tools.cwebp, '`brew install webp`.'),
    ...roles,
    {
      name: 'Device',
      ok: true,
      detail: env.FACTORY_DEVICE ? `the phone ${env.FACTORY_DEVICE} (FACTORY_DEVICE)` : `the "${config.emulator.avd}" emulator; set FACTORY_DEVICE to use a phone`,
      optional: true,
    },
    {
      name: 'Google Play account',
      ok: Boolean(googleCredentials(env)),
      detail: googleCredentials(env) ? 'configured' : 'not configured: APKPure is used instead',
      fix: 'Put FACTORY_GOOGLE_EMAIL and FACTORY_GOOGLE_AAS_TOKEN of a dedicated (never personal) account in factory/.env.local.',
      optional: true,
    },
    {
      name: 'GPT-6.3 Astra / Gemini 4 for assets and video',
      ok: availability.cursorCli || Boolean(env.OPENAI_API_KEY || env.GEMINI_API_KEY || env.GOOGLE_API_KEY),
      detail: availability.cursorCli ? 'through cursor-agent' : env.OPENAI_API_KEY || env.GEMINI_API_KEY ? 'through an API key' : 'not available: Claude is used for these roles',
      fix: 'Run `cursor-agent login`, or add OPENAI_API_KEY / GEMINI_API_KEY to factory/.env.local.',
      optional: true,
    },
  ];
};

export const formatChecks = (list: Check[]) =>
  list
    .map((check) => `${check.ok ? '✓' : check.optional ? '○' : '✗'} ${check.name}: ${check.detail}${!check.ok && check.fix ? `\n    fix: ${check.fix}` : ''}`)
    .join('\n');

/** Installs what can be installed without a person: the emulator image, the AVD, and the Python packages. */
export const setup = async (tools: Tools, config: FactoryConfig, log: (message: string) => void, run: Exec = defaultExec) => {
  if (!imageInstalled(tools, config.emulator.image)) {
    log(`Installing ${config.emulator.image} (a few GB)…`);
    await execText(run, need(tools, 'sdkmanager'), [`--sdk_root=${tools.sdkRoot}`, config.emulator.image, 'platform-tools', 'emulator'], {
      input: 'y\n'.repeat(20),
      env: tools.env,
      timeoutMs: 60 * 60_000,
    });
  }
  log(`Creating the "${config.emulator.avd}" emulator…`);
  await createAvd(tools, config, run);
  log('Preparing Python with UnityPy, Pillow, numpy and scipy…');
  await execText(run, need(tools, 'uv'), pythonArgs('-c', ['import UnityPy, PIL, numpy, scipy']), { timeoutMs: 10 * 60_000 });
};
