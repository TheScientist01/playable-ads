# Playable games

One Vercel project serves three full-screen games. Share the game URL directly:

- `https://<your-domain>/ludus`
- `https://<your-domain>/cooking-diary`
- `https://<your-domain>/toca-boca`

`/` redirects to `/ludus`. Each page starts its own game without a menu. The games
share a small canvas runtime, but each page loads only its own art and game logic.
Sound starts after a user gesture. The end card opens the game's store page.

## Deploy once

From this directory, run `pnpm dlx vercel --prod` and follow the prompts to create
one project. Alternatively, push this repository to a private Git remote and import
it into Vercel. Keep the repository root as the project root. Attach a custom domain
to that project if desired.

`vercel.json` selects Vite, `pnpm run build`, the `dist/` output directory and
extensionless URLs. No environment variables, private registry or backend are
required. Do not add a catch-all SPA rewrite: each route has its own HTML file.

## Develop

Use Node.js 22.12+ and pnpm 10.22.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Run `pnpm test` for game and runtime tests. Run `pnpm build` to typecheck and
bundle the site, then `pnpm preview` to serve the production build locally.

`games/<slug>/main.ts` contains the entry point and store URLs. Each game owns
its `assets/`, `game/`, `translations.ts` and `test/`. Shared rendering, input,
audio and store handling live in `runtime/`. This is an independent copy:
changes in the original SiteBuilder blocks do not sync automatically.
