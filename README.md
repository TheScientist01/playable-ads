# Playable games

One Vercel project serves these full-screen games. Share the game URL directly:

- `https://<your-domain>/ludus`
- `https://<your-domain>/cooking-diary`
- `https://<your-domain>/toca-boca`
- `https://<your-domain>/dominations`
- `https://<your-domain>/dominations-v2`
- `https://<your-domain>/dominations-village`
- `https://<your-domain>/dominations-village-v2`

`/` redirects to `/ludus`. Each page starts its own game without a menu. The games
share a small canvas runtime, but each page loads only its own art and game logic.
Sound starts after a user gesture. Each game has a store link on its end card.

## DomiNations prototype

A landscape version of the game's raid screen, laid out like the game itself.
On a phone held upright, a "Rotate your phone to play" card covers the screen
and the battle stays paused until the phone is turned. Inside an MRAID ad
container it also asks the container to lock landscape. Tap the meadow to
send a squad of infantry, archers or riders, which marches out in file, or hold
a finger down to keep troops coming. Break an archer tower and push through the
breach, where a hidden trap waits ("Spike Trap!", "Caltrops!", leaving a pit),
to destroy the Town Center. The walls hold:
troops either hack through a section or walk round to a gap, and archers shoot
over them. Damaged buildings burn; a destroyed one vanishes in a white-hot bloom and
leaves a patch of rubble. Loot flies into the counters. Each star earned (50%,
75% and 100% damage, Town Center, Quick Victory) pops out of the blast as its
medal over a dark banner naming it, then flies up to the row of five stars
above the Destruction readout; the Town Center banner adds the defender's Peace Treaty
line, and a banner marks the fall of every gold building. Once the Town Center
falls, End Battle turns into Return Home. The HUD follows the game's battle
screen: loot counters, button and timer top left, the five stars top centre,
the defender and the loot and medals at stake top right, and the card tray along
the bottom with its instruction line. A viewer
who never taps still sees squads march in on their own. A win or timeout opens the result
card with a Backpack reward of 250 Crowns. The reward is display only: it does
not sign in, grant or persist an item, or contact a service. After the card
appears, a tap opens the store. Replay resets the demo.

The troops, cards and icons in `games/dominations/assets/` are stand-ins
made from the game's public store screenshots, and the battlefield is a
generated look-alike. The result screen follows the game's own Victory screen;
its stars and medal (`victory-icons.webp`) were generated with an image model,
using gameplay footage as the reference. Replace it with the partner's official assets,
or get their approval, before the ad is used outside Xsolla. The soundtrack is
an original march synthesised for this demo. The fire is CGHEVEN's
"Large Campfire Loop No Smoke" flipbook, which is CC0 (public domain).

`pnpm export:dominations` builds `dist/dominations-playable.html` with its
script and artwork inline. `pnpm build` also creates this file.
Open it directly to test offline. This is not a certified ad-network package.
Live rewards require a confirmed campaign item, authenticated claim flow and
server-side eligibility checks and grant. Never trust the ad as proof of completion.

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
