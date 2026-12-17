# Provided assets: DomiNations

Official DomiNations UI art from the marketing team. It is the game's own art, so a playable for
DomiNations (`com.nexonm.dominations.adk`) uses a piece from here in place of a copy cut from the
app package or rebuilt from a recording. These files are WebP, converted from the marketing team's
PNGs at quality 92 with full alpha. The PNG originals are kept outside the repo.

A game does not load these files from here: its `art/build.py` reads them and bakes them into the
game's own `assets/` (its sprite sheet, `logo.webp` and `control.webp`).

## In use

| File | What it is | Where it is used |
| --- | --- | --- |
| `FtueHand.webp` | The game's tutorial hand, pointing up and to the left | Every tap hint in dominations-village and dominations-empire, passed to `drawTapHint` as hand art (`ftueHand` in `game/render/art.ts`) |
| `ftue_arrow.webp` | The game's yellow tutorial arrow, pointing up | The arrows over what to tap: the forest and the build tray in dominations-village, the tower plots in dominations-empire |
| `DN_Logo1024x1863.webp` | The clean DomiNations logo (the app package's copy carries seasonal decorations) | `logo.webp` in both games: the corner logo and the end-card logo |
| `button_toggle_off_blue.webp` | The game's blue square button, complete | `control.webp` in both games, under the mute and replay buttons |
| `alliancebanner.webp` | A red war banner hanging from a rod | Behind the BARBARIANS ATTACK! call in dominations-empire |

## Not used yet

| File | What it is | Where it could fit |
| --- | --- | --- |
| `ButtonGreen.webp`, `ButtonGreenDOWN.webp` | The green button, up and pressed | The same art the games already cut from the app package's HUD atlas. `ButtonGreenDOWN` could show a pressed CTA |
| `confirm.webp`, `confirmDOWN.webp` | The round green check button, up and pressed | The same art as the games' `confirm` piece. `confirmDOWN` could show the pressed peon pick |
| `ButtonClose157px.webp`, `ButtonClose157pxDOWN.webp` | The red close button | A dialog or an interstitial with a close button |
| `button_toggle_on_blue.webp` | The blue square button, lit | A toggled-on state, such as sound on |
| `fastforwardbutton.webp`, `fastforwardbutton_DOWN.webp` | The fast-forward button | Speeding up a battle or a build |
| `EventInfoButtonUP.webp`, `EventInfoButtonDOWN.webp` | A plain gold square button | An info or event button |
| `AchievementParchment.webp` | A wide parchment strip | A prompt or achievement banner |
| `parchment.webp` | A large parchment sheet | A letter, a quest or a story card |
| `dialogFrame.webp` | A parchment dialog panel | A popup or an end card panel |
| `DialogFrameTop.webp`, `DialogFrameTopTile.webp`, `hudFrameRight.webp` | The carved stone dialog header: its end piece, its tile and its right corner | The title bar of a dialog |
| `DialogTabActive.webp` | A parchment tab | A tabbed panel |
