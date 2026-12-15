# Family-home indoor pacing

The existing Extended Beta emulated-touch run now observes the same Moving Day walk from the bedroom through the hall to the living room. It records independent foreground callback gaps for five normal-input waypoints. The route does not teleport, change graphics settings, interact with an existing save, or start a second game build. Keyboard and garage-resume logic are unchanged.

In the touch evidence JSON, `indoorPacing.segments` attributes the median, p95 (only when at least 20 intervals exist), largest gap, and counts over 50/100 ms to each waypoint. Use interval counts and observation time to judge comparability. These are Chromium/SwiftShader scheduling measurements; they include workload from the automated input driver and don't measure GPU time or physical Android FPS. No timing threshold is a CI release gate.

To compare existing work such as family-home sky occlusion (#482) against its baseline, run the same acceptance harness against each compiled build in an isolated browser and append the exact source ID to the receipt:

```sh
TGG_INPUT=touch TGG_INDOOR_PERF_ONLY=1 TGG_BUILD_REF=<exact-build-sha> \
  TGG_EVIDENCE_DIR=<fresh-private-evidence-directory> \
  node scripts/acceptance-continuous.mjs http://127.0.0.1:4173/world.html
```

Match Chromium version, viewport, effective quality profile, cache state and runner class. Take multiple runs in alternating baseline/candidate order; do not draw conclusions from a single dense or sparse window. Compare equivalent windows. Short mode stops when the player reaches the living room; a stall, missing waypoint or empty sample fails short mode. Existing full-route CI still runs all the gameplay checks. Do not call an improvement verified on Android without a matched run on the real phone.
