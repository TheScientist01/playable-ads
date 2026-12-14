# Playable factory: from a Play Store id to a playable ad

## Why

Marketing teams that come to us for playable ads usually cannot get art from the game team in time.
With the game owner's approval, we rebuild the ad from the shipped game instead. Doing that by hand
(screenshots, recordings, redrawing) took days for DomiNations. The factory automates it.

## What the first version does

One command, `pnpm factory run <play-store-id>`, takes an Android game from Google Play to a
playable ad in this repo, with a person deciding twice:

1. **Checkpoint 1:** pick the 15–30 second moment to build, from 3–5 the agent proposes.
2. **Checkpoint 2:** approve the finished ad, from a report with side-by-side frames.

Scope:

- Android games. Asset extraction is for **Unity** games; every other engine (and anything Unity
  extraction misses) uses the **screen backup**: assets rebuilt from recorded frames.
- Runs on one Apple Silicon Mac with the Android SDK.
- The output is an ordinary game under `games/<slug>/` on the existing runtime, exported by the
  existing single-file export.

Not in the first version: iOS, web games, 3D models, skeletal (Spine) animation, encrypted asset
bundles, capturing from the graphics card, running in the cloud.

## Shape

The factory lives in `factory/`. The orchestrator is TypeScript run directly by Node 24; extraction
is one Python script run with `uv` (UnityPy is Python). Each run has a folder:

```
factory/runs/<package>/<run-id>/
  run.json                 stage states, timings, errors
  fetch/   apks/ manifest.json
  play/    recordings/*.mp4 actions.jsonl screens/ manifest.json
  harvest/ files/ manifest.json
  extract/ raw/{textures,sprites,audio,fonts,text}/ manifest.json
  catalog/ catalog.json sheets/*.jpg manifest.json
  understand/ frames/ moments.json spec.md manifest.json
  generate/ manifest.json   (the game itself goes to games/<slug>/)
  verify/  shots/ report.html manifest.json
```

A stage reads only earlier stages' manifests and writes its own. `run.json` records each stage as
`pending | running | done | failed | waiting` (waiting = a checkpoint). `pnpm factory resume <run>`
continues from the first stage that is not done, so a failure never means starting over.
`factory/runs/` is gitignored.

## Stages

### 1. Fetch

`apkeep` downloads the base APK, split APKs and OBB files.

- Source `google-play` (default) uses a dedicated Google account from `factory/.env.local`
  (`FACTORY_GOOGLE_EMAIL`, `FACTORY_GOOGLE_AAS_TOKEN`). Never a personal account: third-party
  downloading can get the account banned.
- Source `apk-pure` needs no account and is used when no credentials are set; the report says so.
- `--apk <dir>` skips downloading and uses files someone provides.

### 2. Play

The agent plays the game on an emulator and records it.

- Emulator: an arm64 `google_apis` image (root via `adb root`), fixed phone profile, created once
  by `pnpm factory setup`. After install, a snapshot is saved so a stuck run resets in seconds.
  If only a Play Store image exists, the run continues without root and harvest falls back to
  what the shell user can read.
- Loop: screenshot → the play model gets the screenshot, the current goal, the last actions and its
  notes → returns one JSON action: `tap`, `swipe`, `long_press`, `wait`, `back`, `text`, `done`,
  `stuck`. The action is validated (inside the screen, known type) before adb sends it.
- Goals, in order: get past splash, consent and age screens choosing guest play; finish the
  tutorial; reach the core loop; play 3–5 rounds of it.
- Stuck: the same screen (perceptual hash) several times in a row → back → a different action →
  restore the snapshot and relaunch. Hard budget: steps and minutes from config.
- Recording: `screenrecord` in 3-minute segments, back to back; every action is timestamped against
  the recording clock.
- Safety: guest only, no sign-in, no payment method on the account, purchase dialogs closed, no chat.
- If the agent fails, the stage fails with its recordings kept. A person can drop their own screen
  recording into `play/recordings/` and run `pnpm factory resume <run> --skip-play`, which marks
  play as done by hand and continues with harvest, so a failed agent never dead-ends the run.

### 3. Harvest

Copy what the game downloaded while being played: `/data/data/<pkg>` (root only) and
`/sdcard/Android/data/<pkg>` (Unity's usual `persistentDataPath`). Skips files over a size cap.

### 4. Extract

- Engine from the APK's native libraries: `libunity.so` → Unity, `libcocos*` → Cocos,
  `libUE4.so`/`libUnreal.so` → Unreal, else unknown.
- Unity: UnityPy over APKs, OBBs and harvested files. Exports textures and sprites (sprite sheets cut
  into frames) as PNG, audio as WAV/OGG, fonts, and text assets. Each asset keeps its original name,
  type, size and source file.
- Other engines: the stage completes with `engine` set and no assets; generate uses the screen backup.

### 5. Catalog

- Drop duplicates (content hash) and noise (tiny, blank, single-colour images, near-identical frames).
- Group frame sequences by name (`archer_walk_01..08`) into animations.
- Label assets in batches on contact sheets with the asset model: a role (`unit`, `building`, `ui`,
  `icon`, `effect`, `background`, `character`, `font`, `sound`, `other`), a short description and
  tags. Original names are part of the prompt.
- Output `catalog.json` and the contact sheets.

### 6. Understand

- `ffmpeg` samples frames (scene changes plus a steady rate) with timestamps and the actions around
  them, packed into contact sheets.
- The video model proposes 3–5 moments: title, why it would work as an ad, time range, the assets it
  needs. **Checkpoint 1** writes `moments.json` and waits; `pnpm factory pick <run> <n>` continues.
- The model then writes `spec.md` for the chosen moment: core loop, entities, timing, HUD layout,
  exact on-screen text, effects, sounds, end card, and which catalog assets map to what.

### 7. Generate

The code agent (`claude -p` by default) works inside this repo with a prompt built from `spec.md`,
the catalog, the runtime's API and the DomiNations game as the reference structure. It copies chosen
assets into `games/<slug>/assets/`, writes the game, its tests and its entry HTML, and registers it
in the build. For assets the catalog lacks, it crops them from recorded frames (screen backup) and
lists them in the manifest as rebuilt.

### 8. Verify

Runs the gates every game here already passes: `tsc`, `vitest`, the single-file export under the
size limit (5 MB), and a headless playthrough at five landscape sizes and one portrait size. It then
captures frames of the new ad and puts them next to frames from the recording in `report.html`,
with the asset provenance (extracted vs rebuilt) and the costs. **Checkpoint 2** waits on
`pnpm factory approve <run>`.

## Models

One interface, `complete({ system, prompt, images, json })`. Backends:

- `claude-cli`: `claude -p` with image content over stream-json. Works today, no key needed.
- `cursor-cli`: `cursor-agent -p --model <id>` for GPT-6.3 Astra and Gemini 4 (needs `agent login`).
- `anthropic`, `openai`, `gemini`: HTTP APIs when their keys are in `factory/.env.local`.

`factory/factory.config.json` maps each role (`play`, `asset`, `video`, `code`) to a backend and
model. Defaults: Claude Opus 5.5 for `code` and `play`; GPT-6.3 Astra for `asset` and `video` when
the Cursor CLI is logged in, otherwise Claude. Every call's model, duration and reported cost is
logged to the stage manifest.

## Errors

- External tools missing (adb, emulator, apkeep, uv): `pnpm factory doctor` lists them with the fix;
  stages check their own tools first and fail with that message.
- A model returns unusable JSON: retry once with the parse error, then fail the stage.
- Any stage failure records the error in `run.json`; `resume` retries that stage.

## Testing

- Unit tests (vitest) for everything that is logic: run state and resume, action validation, stuck
  detection, engine detection, sprite sequence grouping, catalog filtering, frame sampling plans,
  prompt and JSON parsing, model backend selection.
- Stage tests with fakes: a fake adb and a fake model let the play loop run end to end in tests.
- Extraction is tested against a small Unity asset bundle fixture generated in the test.
- A live smoke run on a real game is manual and documented in `factory/README.md`.

## Setup

`pnpm factory setup` installs what it can: Android command-line tools and the `google_apis` arm64
image, the emulator profile, `apkeep` (cargo), and the Python environment for extraction (uv).
Credentials go in `factory/.env.local`, which is gitignored and never logged.
