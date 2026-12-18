---
name: tgg-living-city-acceptance
description: Play and verify TGG World — Living City in a real browser (career creation, mission rewards, driving, mobile touch) with deterministic hooks.
---

# Living City acceptance

```bash
node tools/tgg-browser/run.mjs --only career,mission,vehicle,mobile --label lc-acceptance
```

## Flow facts (verified)

- Save key: `tgg-world:saves:v1`; cash/XP live on `__TGG_WORLD__.save.profile`.
- Creation: `Start a New Life` → `Character name` → Continue → pick a
  `.w-card-choice` → Continue (background) → card → Continue (career) →
  `Start career` (profile).
- The first game start opens the gate conversation (13 lines, one choice at
  line 4). It must be clicked through: `.w-dialogue-choices button` when present,
  otherwise `.w-dialogue .w-btn.primary`.
- Mission 1.1 objectives are completed through the app's own state machine:
  `session.debugDispatch('__probe__')` returns the expected event in
  `Expected “…”`; dispatch that event and repeat. Never invent events.
- Vehicle: `session.debugEnterVehicle('driver')`, advance with
  `session.debugTick(1/60)` until `debugDriveState().canDrive`, then hold real
  keys (`w`, `s`, `c`) and tick to measure movement.
- Do **not** use `debugStartMission()` for driving: it sets `dialogueOpen`
  without UI and blocks the loop.
- Mobile: `.w-touch-controls` with `.w-touch-btn` ACT/BRAKE/CAM; CAM is hidden
  on foot.
