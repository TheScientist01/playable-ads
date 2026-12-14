# Playable factory implementation plan

**Goal:** build `pnpm factory`, which takes an Android game from a Play Store id to a playable ad in
this repo with two human checkpoints, as specified in
`docs/superpowers/specs/2026-12-15-playable-factory-design.md`.

**Architecture:** a TypeScript orchestrator in `factory/`, run directly by Node 24 (type stripping, no
build), with one stage module per pipeline stage, each reading earlier manifests and writing its own
under `factory/runs/<package>/<run-id>/`. Device, model and tool access sit behind small interfaces
so stages are tested with fakes. Python (via `uv`) only for UnityPy extraction and contact sheets.

**Tech stack:** Node 24, TypeScript 5.9 (erasable syntax only), vitest 4, `playwright-core` with the
system Chrome, Android SDK (adb, emulator), apkeep, ffmpeg, uv + UnityPy + Pillow, `claude` CLI.

## Global constraints

- Node runs the sources directly: relative imports end in `.ts`, `import type` for types, no enums,
  no parameter properties, no namespaces (`erasableSyntaxOnly`).
- No new runtime dependencies for the games. Dev dependencies added: `@types/node`, `playwright-core`.
- Credentials only from `factory/.env.local` or the environment; never written to manifests or logs.
- `factory/runs/` is gitignored.
- Style of the repo: single quotes, two-space indent, lines up to about 140, kebab-case files.

## File map

| File | Responsibility |
|---|---|
| `factory/cli.ts` | Command parsing: `doctor`, `setup`, `run`, `resume`, `pick`, `approve`, `status` |
| `factory/config.ts` | `factory.config.json` + `.env.local` loading |
| `factory/run/paths.ts` | Run folder layout |
| `factory/run/state.ts` | `run.json`: stage order, statuses, next stage, manifests |
| `factory/run/pipeline.ts` | Runs stages in order, stops at checkpoints and failures |
| `factory/tools/exec.ts` | `run(cmd, args, opts)` with timeout and captured output |
| `factory/tools/sdk.ts` | Locates adb, emulator, sdkmanager, avdmanager, apkeep, uv, ffmpeg |
| `factory/tools/adb.ts` | `Device` interface and the adb implementation |
| `factory/tools/emulator.ts` | Create, boot, snapshot and stop the factory emulator |
| `factory/tools/image.ts` | ffmpeg helpers: screenshot resize, average hash |
| `factory/tools/doctor.ts` | Tool checks with fixes; `setup` installs |
| `factory/models/*.ts` | `Model` interface, JSON extraction, backends, role selection |
| `factory/stages/fetch.ts` | apkeep download or provided APKs |
| `factory/stages/play/*.ts` | Agent loop, action validation, stuck detection, recorder, prompts |
| `factory/stages/harvest.ts` | Pulls downloaded game data |
| `factory/stages/extract/*.ts`, `factory/py/extract_unity.py` | Engine detection and Unity export |
| `factory/stages/catalog/*.ts`, `factory/py/sheets.py` | Filtering, sequences, contact sheets, labels |
| `factory/stages/understand/*.ts` | Frame sampling, moments (checkpoint 1), spec |
| `factory/stages/generate.ts` | Code agent run that writes `games/<slug>/` |
| `factory/stages/verify/*.ts` | Gates, headless playthrough, report (checkpoint 2) |
| `factory/test/*.test.ts` | Unit and fake-backed stage tests |

## Tasks

Each task: write the tests first, see them fail, implement, see them pass, run `npx tsc -p factory`,
commit.

1. **Run state and CLI.** `paths.ts`, `state.ts`, `pipeline.ts`, `config.ts`, `exec.ts`, `cli.ts`,
   `factory/tsconfig.json`, `pnpm factory` script, gitignore. Tests: new run has all stages pending;
   `nextStage` skips done; a failed stage is retried by resume; a waiting stage stops the pipeline;
   `--skip-play` marks play done; manifests round-trip.
2. **Models.** `Model.complete({ system, prompt, images, json })`, `parseJson` (fenced or bare JSON,
   one retry with the parse error), backends `claude-cli` (stream-json with base64 images), `cursor-cli`,
   `anthropic`, `openai`, `gemini` (fetch), `selectModel(role)` from config and available credentials.
   Tests use a fake process runner and a fake fetch.
3. **Doctor and setup.** Tool discovery under `~/Library/Android/sdk`, PATH, `~/.cargo/bin`; checks;
   setup installs the `google_apis` arm64 image and creates the `factory` AVD.
4. **Fetch.** apkeep for `google-play` (with credentials) or `apk-pure`; `--apk <dir>`; manifest lists
   APK/OBB files with sizes. Tests: argument building per source, provided-dir path.
5. **Play.** `Device` (screenshot, tap, swipe, back, text, install, launch, stop, shell, pull, record);
   action schema validation and scaling from model image space to device pixels; stuck detector over
   average hashes; recorder in 170-second segments; the agent loop with goals and budget. Tests: a
   fake device and fake model drive the loop through goals, a repeated screen triggers recovery, and
   an invalid action is rejected without reaching the device.
6. **Harvest.** Lists and pulls `/sdcard/Android/data/<pkg>` and, with root, `/data/data/<pkg>`,
   with a size cap. Test with the fake device.
7. **Extract.** Engine detection from APK entries (zip central directory read in Node); Unity export
   script; manifest of assets. Tests: engine detection on generated zips; manifest parsing.
8. **Catalog.** Filtering (duplicates, tiny, blank), sequence grouping, contact sheets, batch labels.
   Tests for filtering, grouping and label merging.
9. **Understand.** Frame sampling plan, sheets with timestamps and nearby actions, moments with
   checkpoint 1, spec for the picked moment. Tests for the sampling plan and checkpoint flow.
10. **Generate.** Prompt from spec, catalog and repo conventions; `claude -p` in the repo with an
    allow-list of tools; registers the HTML entry and Vite input. Tests for prompt content and the
    registration edits.
11. **Verify.** tsc, vitest for the game, export under 5 MB, headless playthrough with `playwright-core`
    at five landscape sizes and portrait, frames next to recording frames in `report.html`,
    checkpoint 2. Tests for the report builder and gate aggregation.
12. **README and live smoke.** `factory/README.md`; run doctor, setup and a live run as far as the
    environment allows; record what happened.
