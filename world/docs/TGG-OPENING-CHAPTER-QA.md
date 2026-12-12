# TGG World opening chapter browser QA

From the official checkout, build the game, serve the compiled build with Vite preview, then use the normal-input acceptance script:

    npm run build
    npm run preview -- --host 127.0.0.1 --port 4173
    TGG_OPENING_CHAPTER=1 TGG_INPUT=touch TGG_BUILD_REF=$(git rev-parse HEAD) TGG_EVIDENCE_DIR=artifacts/opening-chapter node scripts/acceptance-continuous.mjs http://127.0.0.1:4173/world.html

Run these from world/. Opening touch mode defaults to 390×844; the standard story and Richburg return modes remain independent. Use a fresh browser context. Do not stage a character, use debug movement, or use the manual arrival prompt when claiming an opening-chapter pass.

The opening chapter gate requires a fresh career with its car in the family garage, ten Moving Day objectives, normal driving through the automatic I‑77/721 East crossing, a parked car, lease and keys, boxes, a placed and used lounge chair whose $120 is charged only once, the recording setup, and Save Career → actual browser reload → Continue at the same apartment position. The recording console self-test must report pass. Its synthetic mic checks recording plumbing; it is not a paid gig, a real microphone test, or iPad acceptance. A first paid producer receipt and full return trip need separate coverage.

The report identifies the supplied build revision, browser input, viewport, first load and transfer observations, actual software-renderer frame timings and draw counts at scene checkpoints, screenshots and ordered results. Read p95 for stalls rather than interpreting median FPS as an Android result. No target frame rate or hardware acceptance should be inferred from Chromium SwiftShader. Compare like for like across builds; at an actual device gate record hardware model, Android/browser versions, setting, and p50/p95 timings separately.

## Integrated first paid gig gate

Once the first-career runtime is on the candidate, add TGG_FIRST_CAREER=1 to the same command. This continues after the successful recording self-test: route to The Vault from the in-game phone, leave the apartment through the lobby, drive to Meridian and along 8th Street, park and enter The Vault, pitch during normal opening hours, and verify the cash and producer-vault-pitch receipt survive reload. A closed-Vault wait uses simulation time, not a forced clock or stage. If the normal route stalls or the club does not open by the deadline, the run fails and captures the last state. This flag intentionally fails on builds without the new first-career UI; the standalone chapter job does not set it. Neither mode uses installation or device automation.

## Comparing a candidate with the public build

Keep the local or CI candidate and the public Pages run in separate evidence folders, labeled with each tested build revision. A candidate's screenshots and browser checks do not show what Pages serves. After deployment, verify the public build stamp for the same revision before opening the fresh save; if it is older, record the result as a deployment mismatch rather than a gameplay failure.

Keep an existing-save Continue check separate from the fresh-career start. An existing save can prove resume and retained progress, but it cannot prove the starter was parked in the garage on a new career.
