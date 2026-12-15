# Playable factory

Takes an Android game from its Play Store id to a playable ad in this repo. An agent plays the game
on an emulator while it is recorded, the game's own art is pulled out of the app, a person picks the
storyboard to build (the whole arc in 20–30 seconds, ending on the win), a code agent builds the ad under `games/<slug>/`, and a person approves it from a
side-by-side report.

Use it only for games whose owner has approved rebuilding their ad.

The design is in [`docs/superpowers/specs/2026-12-15-playable-factory-design.md`](../docs/superpowers/specs/2026-12-15-playable-factory-design.md).

## Setup (once)

```bash
pnpm install
pnpm factory doctor   # what is there, what is missing, how to fix it
pnpm factory setup    # emulator image (a few GB), the "factory" emulator, Python with UnityPy
```

Needed on the Mac: the Android SDK (Android Studio, or `brew install --cask android-commandlinetools`),
a JDK, `cargo install apkeep`, `brew install uv ffmpeg`, Google Chrome (for verify), and a logged-in
`claude` CLI.

Optional, in `factory/.env.local` (gitignored; never commit it, never paste it anywhere):

| Variable | What for |
| --- | --- |
| `FACTORY_GOOGLE_EMAIL`, `FACTORY_GOOGLE_AAS_TOKEN` (or `FACTORY_GOOGLE_AUTH_TOKEN`) | Download from Google Play. Use a **dedicated** account, never a personal one: third-party downloading can get it banned. Without it the factory uses APKPure. |
| `ANTHROPIC_API_KEY` | Claude through the API instead of the `claude` CLI. |
| `OPENAI_API_KEY`, `GEMINI_API_KEY` | GPT-6.3 Astra / Gemini 4 for asset and video work. `cursor-agent login` works too. Without them Claude does these roles. |
| `FACTORY_DEVICE` | Play on an Android phone over USB instead of the emulator: its serial from `adb devices`. |
| `FACTORY_AGENT_FULL_ACCESS=1` | Let the code agent run any command without asking, except a deny list (git push/reset/checkout/clean, `rm -rf`, sudo, curl/wget/ssh, publishing, web access). Default: an allow list of the build commands it needs. |
| `FACTORY_HEADLESS=0` | Show the emulator window while the agent plays. |

The model ids live in `factory.config.json`, per role, first available backend wins. Check them
against what your accounts actually offer.

## A run

```bash
pnpm factory run com.nexonm.dominations.adk --slug dominations-raid
```

The stages, each writing to `factory/runs/<package>/<run-id>/<stage>/`:

1. **fetch**: downloads the APK, splits and OBB files.
2. **play**: boots the emulator, installs the game, records the screen, and lets the agent play: get
   in, finish the tutorial, reach the core loop, play a few rounds. It never taps a real purchase.
3. **harvest**: pulls what the game downloaded after install (most games keep their art there).
4. **extract**: Unity games: textures, sprites, audio, fonts and text out of the asset bundles.
   Other engines go to the screen backup (art rebuilt from the recording).
5. **catalog**: drops noise, groups animation frames, and labels the art from contact sheets.
6. **understand**: works out the game logic from the recording and proposes 3–5 storyboards, each the
   whole arc (first action to the victory screen) compressed into one 20–30 second ad from beats taken
   anywhere in the recording, and **waits** (checkpoint 1):

   ```bash
   open factory/runs/<package>/<run-id>/understand/moments.md
   pnpm factory pick <run-id> 2
   ```

   Then it writes `understand/spec.md` for the chosen storyboard, with a beat-by-beat ad timeline.
7. **generate**: a code agent builds `games/<slug>/` on the repo runtime, using extracted art first,
   then rebuilt, then generated, and records where every asset came from.
8. **verify**: type check, the game's tests, the single-file export, the size limit, a headless
   playthrough at six screen sizes, then `verify/report.html` with the ad next to the real game.
   It **waits** (checkpoint 2):

   ```bash
   open factory/runs/<package>/<run-id>/verify/report.html
   pnpm factory approve <run-id>     # accept
   # or fix games/<slug>/ by hand and check again:
   pnpm factory resume <run-id>
   ```

`pnpm factory watch <run-id>` follows the code agent live: every file it reads or writes, every
command it runs, failed commands, and what it says it is doing. The same lines go to
`generate/agent.log` (the raw event stream is `generate/agent.jsonl`), and the exact prompt it was
given is `generate/prompt.md`.

`pnpm factory status <run-id>` shows every stage. Any failure stops the run with the reason; fix it
and `pnpm factory resume <run-id>` continues from that stage. A run id can be shortened to its unique
end.

## From a downloaded APK and a video (no Google Play, no device)

```bash
pnpm factory run com.nexonm.dominations.adk --apk ~/Downloads/game.xapk --video ~/Downloads/raid.mp4
```

`--apk` takes an `.apk`, a split bundle (`.xapk`, `.apkm`, `.apks`) or a folder with the APKs and OBB
files. `--video` is any gameplay recording (a phone screen recording, a trailer, a YouTube capture):
it replaces the play agent, so no emulator or phone is used. The art comes from the APK alone, which
holds the interface, icons, effects and fonts. What a game downloads after its first launch (often the
units, buildings and maps) is missing, and the code agent rebuilds those parts from the video.

## Playing on a phone

Some Unity games draw only a black screen on the Android emulator on Apple Silicon (the emulator's
OpenGL layer rejects their framebuffer setup; DomiNations is one). The agent notices a flat screen
after 90 seconds and stops with that advice. Use a real phone for those games:

1. On the phone: Settings → About → tap "Build number" 7 times, then Developer options → USB debugging.
2. Plug it in, accept the prompt, and check `adb devices` lists it.
3. Put `FACTORY_DEVICE=<serial>` in `factory/.env.local` and `pnpm factory resume <run-id>`.

Use a spare phone signed in with no personal accounts: the agent taps through the game on it. Keep it
unlocked with the screen on. Without root, harvest copies only the game's shared folder
(`/sdcard/Android/data/<package>`), which is where most games keep downloaded art; the checkpoint
snapshots only exist on the emulator.

## When the agent cannot play the game

Some games block emulators, need a login the agent should not do, or are too hard to get through.
Play the game yourself (on the emulator or a phone), put the screen recordings (`.mp4`) in
`factory/runs/<package>/<run-id>/play/recordings/`, and continue:

```bash
pnpm factory resume <run-id> --skip-play
```

## Limits

- The emulator needs about 15 GB free to start, and its data grows with the game's downloads.
  `pnpm factory doctor` checks the free space.
- Android only. Extraction is Unity only; encrypted bundles, 3D models and Spine animation are not
  extracted, so those parts come from the screen backup.
- APKPure is a third-party mirror that has served modified apps. Its downloads run only inside the
  throwaway emulator, and the run says it used it. Configure Google Play for anything real.
- Extracted art belongs to the game owner: use it only for that owner's ads.
- The code agent edits this repo (`games/<slug>/`, the entry page and `vite.config.ts`); review the
  diff before committing.

## Tests

```bash
npx tsc -p factory
npx vitest run factory
```
