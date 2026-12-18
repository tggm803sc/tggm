# TGG Playtest device matrix

Run from `world/` with the repository's npm dependencies and Playwright Chromium installed. Start a local build only (for example `npm exec vite -- --host 127.0.0.1 --port 4173`), then run:

```sh
npm run playtest:matrix -- --base http://127.0.0.1:4173/world.html
```

For a QA build compiled with `VITE_TGG_FAMILY_HOUSE_QA=1`, add `--save-scope family-house`. This flag is not needed for a standard local build. If using an already installed Chromium executable, point `TGG_CHROME` to it. The runner intentionally uses headless Chromium with software rendering; this avoids relying on a specific GPU in CI. All four profiles use Mobile Low rendering; their viewport and input modes differ. A TV viewport is not a test of Samsung TV's browser, and simulated Xbox and touch are not physical device checks.

The default smoke checks desktop 1280×720, TV 1920×1080, portrait touch 390×844 on Mobile Low and simulated standard-mapped Xbox at 1280×720. It tests native title-screen Continue with a disposable save, house movement and the phone grid's open/close cycle, and street acceleration with clear windshield and usable instruments. The controller profile uses the real browser Gamepad polling path after the native Continue click. No New Game prompt is confirmed and the runner never opens your normal browser profile.

For a wider scene pass, add `--all` (duration scales with the scene count), optionally with one or more `--profile tv-1080p|desktop-720p|mobile|xbox` flags:
```sh
npm run playtest:matrix -- --all --profile mobile --out .proof/mobile-scenes
```

The scene bank combines the checkpoint and venue inventories, Chester's special interiors/park and the purchasable property locations. It starts at the normal title screen, then uses the existing in-game QA scene-entry hook to load the extra rows; the fixture owns the dynamic storefronts so these builds cannot fall back to the airport. On those rows the runner checks scene entry, live HUD geometry and the actual phone interaction. This is a broad smoke pass, not coverage of each screenplay beat, every room, every mission outcome or travel/door progression. Keep running the existing story and gameplay acceptance routes for that.

`scorecard.json` and `scorecard.md` list pass, fail and untested by profile and scene, plus measured browser frame cadence where enough frames were observed. Screenshots are saved for the house, road and scene-bank check failures. Only local World pages are accepted; the script blocks off-origin network requests, secondary document navigations, WebSockets and service workers. Reports stay local; there is no upload, deployment or live save access. A failing selected check exits 1, a browser/setup failure exits 2, and unselected rows are explicitly untested.

```sh
node --test test/playtest-matrix.test.js
```
