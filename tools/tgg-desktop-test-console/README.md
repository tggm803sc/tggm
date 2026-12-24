# TGG Studio Testing Console
Local, read-only QA companion for The-Studio; this does not replace TGG-Desktop-Codex.exe. Existing playtest, main checkout and live saves are not used.

From an isolated checkout, run `node tools/tgg-desktop-test-console/server.mjs` and open the printed 127.0.0.1 URL on The-Studio. No external URL, preview argument, terminal, evidence routes, release controls or test-run buttons. The default ephemeral receipt directory starts empty and correctly shows unreported results. Set TGG_CONSOLE_STATE_DIR to a private dedicated QA receipt directory to follow participating test runners, never a personal directory, game root, music, saves, or production workspace.

Game-First shows gameplay and performance receipts, not a live view. QA Command Center displays the production board and five Chester landmarks. Autonomous Testing shows the cooperative GPU reservation and fresh exact-build Superstar observations. Use Left/Right (or Home/End) to switch workspaces when a tab has keyboard focus. The production board shows PR #1133, #1150, the five Chester landmarks, and supporting QA lanes. These labels are not GitHub release status. Each task may provide a fixed-name JSON receipt with state, exact 40-hex build, and at (milliseconds since epoch); the server ignores all other fields. It does not infer actual game results or physical hardware certification.

A cooperating test launcher must claim `createGpuLane` from `status.mjs` before using GPU and release the exact owner/generation only after its owned process exits. Incomplete or unknown locks fail closed; do not steal them. Unclaimed never means the physical GPU is idle. Existing non-participating testers and daemons are not affected.

Superstar appears observed only when a trusted disposable runner supplies fresh, actual native F8 observation for the exact build and lock generation. The local `superstar-status.json` record includes source `disposable-native-f8`, generation (private lease token, never shown), build, at, active, and a stage from the fixed enum. No producer is implicitly launched by this dashboard. Without a genuine fresh observation, it says unavailable or stale, not live. This does not provide game video or driving controls.

Tests: `node --test tools/tgg-desktop-test-console/console.test.mjs`. After the exclusive browser lane is granted, run `node --test tools/tgg-desktop-test-console/browser.test.mjs`; it checks responsive console UI, not gameplay. The TGG Browser Engine in `world/tools/tgg-browser` resolves the installed Playwright and Chromium; `TGG_CHROMIUM` takes priority over the legacy `TGG_CHROME` override and an explicit missing executable fails closed. Browser receipts report actual selected paths and version. This console never installs software or runs release operations.

## Explicit disposable-preview mode (unified interactive workspace)

The original entry point remains read-only by default. After existing Studio jobs finish and the owner confirms the exact dedicated preview and participating QA receipt directory, launch the same console with:

```powershell
node tools/tgg-desktop-test-console/server.mjs --preview http://127.0.0.1:41880/world.html --state-dir "D:\TGG\QA\<verified-shared-receipts>"
```

Replace the example directory with the actual private QA receipt directory on The-Studio (outside the checkout). Do not create another copy to bypass an occupied reservation. Interactive mode uses the **same** generation-checked cooperative GPU lane as the read-only board, and shows genuine external status receipts without treating them as local test passes. It requires a verified checkout SHA. See [interactive/README.md](interactive/README.md) for capabilities, controls, current native F8 limitations, and acceptance gates.
