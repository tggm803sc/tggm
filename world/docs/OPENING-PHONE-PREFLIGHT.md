# TGG World phone preview preflight

Run this focused check when editing the first-gig Phone interface. It reuses the opening-career fixture, the production World entry point, and emulated touch at 390 × 844. It starts a new Music Producer, stages the known 2B checkpoint, opens Records, taps the actual Jobs tab, verifies the first-gig card, and checks that routing to The Vault activates the Meridian leg in Map without granting a payout. The default opening-career script still checks the real connector, venue, payout, and Continue. Neither staged check certifies the fresh-save journey.

```sh
cd world
npm ci
npm run build
npx playwright install chromium
npm run preview -- --host 127.0.0.1
```

From another terminal in `world`:

```sh
node scripts/check-opening-career.mjs --phone-only http://127.0.0.1:3000/world.html
```

To reuse an existing production preview, skip the build and pass its accessible `world.html` URL. No service token is required. The console prints a start and result for each stage. The receipt and screenshots default to `world/artifacts/opening-phone-preflight/`; set `TGG_EVIDENCE_DIR` to choose another location. The separate GitHub workflow publishes them as **tgg-phone-preview-preflight**, including on test failure. A startup error without a browser receipt is distinguishable from a UI-stage failure in the workflow's named steps.

## Why the full route can look stuck

The [successful 129-step emulated-touch run](https://github.com/tggm803sc/tggm/actions/runs/48945485901) took 12m34s from fresh entry to reload on software Chromium. It stood at the Vault pitch approach for 4m53s (about 39% of that route) until The Vault's real opening hours permitted the interaction. The actual 8th Street drive was another 68s. This preflight skips those unrelated stages by design. It must not replace or relax the normal-controls fresh-save, real payout, and Continue acceptance requirements. Physical Android timing is not measured.

## Receipt for a future Preview surface

`preflight-receipt.json` is a bounded test report, not a release authorization. It provides:

- `version`: 1. `mode`: `staged-opening-phone`. `releaseGate`: false.
- `revision`: checked-out 40-hex build stamp or null for unstamped local previews. CI asserts the stamp matches its actual build revision.
- `status`: `running` | `passed` | `failed`; `elapsedMs`: integer execution time through receipt write.
- `stages[]`: `step`, `status`, `elapsedMs`, `timeoutMs`, authored `expected` state, and optional `observed` state with allowlisted scene/tab names and booleans. Each stage emits a JSON receipt line at start and completion.
- On failure, `reason` is `timeout`, `assertion`, `ambiguous-control`, or `browser-error`. `screenshot`, when present, is an artifact-relative PNG filename, never an unvalidated URL.
- `pageErrorCount`: integer only. Do not publish raw logs, stack traces, arbitrary DOM text, or save data through Preview. Resolve screenshots only from an authorized CI artifact.

Browser action time and overall stage deadlines are bounded; GitHub runner queue and build setup are separate. A failure is an actionable debugging result, not a successful release check.
