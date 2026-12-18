# TGG Universe mode launcher

Open **Game Modes** on the World menu or **TGG Universe Modes** on the
Smartphone Hub. Both surfaces use the same labels and availability checks.

| Mode | What opens |
|---|---|
| TGG World | Ordinary Continue on the current career (or the existing New Life screen with no save). In the phone this just closes the launcher. |
| TGG Studio 808 | GPS to the canonical Studio 808 door. If already inside, GPS to the existing control-room interaction. |
| TGG Motors / Goldline Motorsport | GPS to Motors Yard's native repairs and rims interaction. The **Goldline / Exit 78** button opens the existing closed-course trial and rival board. It does not enter a race or place a stake for you. |
| TGG Pro Pickup Basketball | GPS to the actual West End pickup court. The existing court interaction offers its real 1v1 and 3v3 games. |
| TGG Active Fit | Available only when the build registers the native workout handler. It uses the active career, not a second profile. |
| The Lost Heir Bonus Episode | Available only when the build registers the playable episode. This adapter may run without a career and owns its separate checkpoint. |

Normal venue doors and roads still apply. Picking a mode never teleports
Jordan, changes career, or overrides a running mission. A mode point picked
inside another venue routes to its exit until Jordan actually walks out.
A destination outside the current district uses the existing regional guide
and becomes a local pin on arrival; this is transient GPS, not a save slot.

When connected to the cosmetic-export handler, the same panel offers
**Export Universe Cosmetic Profile**. The launcher never requests camera
permissions or reads recordings.

## Acceptance

From `world/`, run:

`node --test test/universe-modes.test.js test/world-phone-hub.test.js test/motors-yard.test.js test/streetball.test.js test/exit78-race.test.js`

For Chromium, build with `VITE_TGG_FAMILY_HOUSE_QA=1 npm run build`, serve
that copy on loopback, and run:

`node scripts/accept-universe-mode-launcher.mjs 'http://127.0.0.1:4173/world.html?qa=family-house' ./universe-launcher-proof.json`

The browser test uses a disposable career checkpoint only. It checks the
actual menu and phone controls, three live GPS routes, the existing Goldline
panel, no position jump, and a separate fake regular-save sentinel. Set
`TGG_TEST_ALL_ADAPTERS=1` only when both optional modes are connected.
