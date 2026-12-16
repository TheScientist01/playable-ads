# Playable Studio

The factory behind a web page. A user names the game, uploads its APK and a short gameplay video, pastes
their own model keys, picks one of the proposed storyboards, and downloads a single-file HTML playable.
The source never leaves the server: users see progress, storyboards, the finished ad and its screenshots,
never the code agent's log, the prompts or the generated source.

It runs the factory's "APK + video" path (`pnpm factory run … --apk … --video …`), so no emulator or phone
is involved. See [`factory/README.md`](../factory/README.md) for what each stage does.

## Run it locally

```bash
pnpm install
pnpm studio                      # http://localhost:8080
```

Needs what the factory's video path needs: `uv`, `ffmpeg`, `cwebp`, `unzip`, Google Chrome (or
`FACTORY_CHROME=bundled` after `npx playwright-core install chromium`) and the `claude` CLI on `PATH`.

## Run it in a container

```bash
docker build -t playable-studio .
docker run -p 8080:8080 -v studio-data:/data -e STUDIO_ACCESS_CODE=choose-one playable-studio
```

The image has everything installed (Python with UnityPy, ffmpeg, cwebp, Chromium, the claude CLI) and no keys.
Mount a volume on `/data`. Give it at least 4 GB of memory and 20 GB of disk; extraction and the code agent
are the heavy parts.

Any host that runs a Dockerfile with a persistent volume works (Railway, Fly.io, Render, a VM). Runs take
tens of minutes, so serverless functions (Vercel, Lambda) do not.

## Settings

| Variable | Default | What for |
| --- | --- | --- |
| `STUDIO_ACCESS_CODE` | none | Required on every API call when set. **Set it on any public host.** |
| `PORT` | `8080` | |
| `STUDIO_DATA` | `studio/data` (`/data` in the image) | Runs, uploads and workspaces. |
| `STUDIO_CONCURRENCY` | `1` | Runs building at once. Each is a code agent plus a browser. |
| `STUDIO_MAX_QUEUE` | `10` | Further runs are turned away until the queue shrinks. |
| `STUDIO_MAX_APK_MB` / `STUDIO_MAX_VIDEO_MB` | `4096` / `1024` | Upload limits. |
| `STUDIO_RETENTION_HOURS` | `72` | Runs, uploads and playables are deleted after this. Users can delete theirs sooner. |

## Keys

- Users bring their own: Anthropic is required (Claude writes the game); OpenAI or Gemini is optional and,
  when given, watches the video and labels the art first. The studio checks each key with the provider's
  free model listing before a run starts.
- A key travels with the request that needs it (start, storyboard pick, retry), lives in memory for that job
  and in the environment of that job's factory process, and is never written to disk. It is scrubbed from the
  private run log even if a tool echoes it.
- A run's process gets the user's keys and a short list of harmless variables (`PATH`, `LANG`, uv and
  Playwright paths). Any key or credential set on the server itself never reaches it, and its `HOME` is a
  fresh folder, so a `claude` or `cursor-agent` login on the machine is never used.
- The browser keeps keys for the tab, or in local storage when the user ticks "remember". The generated ad is
  served with `Content-Security-Policy: sandbox`, so it runs in an opaque origin and cannot read them.

## How a run is isolated

Each run gets `STUDIO_DATA/runs/<id>/`:

- `uploads/`: the APK and video as uploaded;
- `workspace/`: a fresh copy of the runtime, `games/dominations/` (the reference the code agent follows), the
  export script and the factory, with this checkout's `node_modules` linked in. No other game, no other run,
  no `.env` file. Its `factory.config.json` lists only backends the user's keys pay for;
- `home/`, `tmp/`: the factory's `HOME` and `TMPDIR`;
- `factory.log`: the factory's output, for the operator only.

The run id is a random UUID and the only way to reach a run, so the page address is the user's key to it.
The ad and screenshots are served without the access code (an `<iframe>` cannot send one) but only under
that id.

## Using it responsibly

The form asks the user to confirm they own the game or have its owner's permission, as the factory requires.
Extracted art belongs to the game's owner.

## Tests

```bash
npx tsc -p studio
npx vitest run studio
```

The server test drives a whole run (upload, storyboards, pick, playable) against a stand-in for the factory
(`test/fake-factory.mjs`) and checks that keys reach the run and nothing else does.
