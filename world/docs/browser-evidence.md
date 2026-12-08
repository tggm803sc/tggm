# Browser evidence and release acceptance

## What current checks establish

- TGG World App Check runs unit tests, builds the runtime, smokes the production bundle and runs mission/mobile browser suites. Its mobile evidence artifact retains the report, screenshots and live frame-interval sample.
- TGG World Extended Beta runs `scripts/acceptance-continuous.mjs` against the production build, using normal controls and read-only QA hooks. It uploads evidence even when the run fails.
- Extended Beta's manual `record_walkthrough` input additionally runs `scripts/record-walkthrough-2027.mjs`. The recording uses direct scene/cinematic hooks; it is a capture, not a second normal-control acceptance test. Screenshot or video creation is not proof of visual correctness.
- The recorder uses the existing browser resolver (Playwright Chromium or an installed browser). `TGG_CHROMIUM` is the shared override; legacy `TGG_CHROME` is still supported by the recorder. Set `TGG_EVIDENCE_DIR` to avoid writing to the repository screenshot directory.

## Mobile evidence

`mobile-frame-evidence.json` records the actual browser viewport, elapsed time, count, raw animation-frame intervals, p50/p95/p99/max and the runtime's own performance snapshot. It samples live callbacks, not synthetic debug ticks, after the mobile touch-driving check. This is **emulated browser evidence**, not physical Android frame rate or GPU certification. There is no performance threshold until repeated comparable runs establish a baseline; missing samples fail the evidence step rather than silently producing an empty report. Compare the same runner, viewport, browser and scene; physical Android results belong in a separately labelled report.

## Visual baseline ownership

Proposed release rule (not an automated gate yet): a maintainer reviews screenshots or clips from the exact candidate commit, records intentional changes and approves a baseline update in the corresponding PR. Never overwrite a baseline merely because CI fails. Keep visual review distinct from state/DOM assertions, and keep debug-driven capture distinct from normal-control gameplay.

## Local use

From `world/`, install dependencies and a browser, build, and start the production preview in a separate terminal:

```sh
npm ci
npx playwright install chromium
npm run build
npx vite preview --host 127.0.0.1 --port 4173
```

Then run:

```sh
node scripts/acceptance-continuous.mjs http://127.0.0.1:4173/world.html
node scripts/record-walkthrough-2027.mjs http://127.0.0.1:4173/world.html
node tools/tgg-browser/run.mjs --base http://127.0.0.1:4173 --only mission,mobile --evidence ./artifacts/mobile-browser
```

## Remaining work

- Establish comparable performance baselines and inspect actual runtime draw-call fields.
- Add guidance distance / gate-versus-anchor regression contracts after reconciling the active environment branch.
- Add measured mattress and skeleton placement checks and review opening cinematic footage.
- Verify older save migration fixtures and record exact build size budgets.
- Do not delete experimental branches without confirming that their work is integrated.
