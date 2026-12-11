# TGG World — startup smoke · entry, boot, phone viewport, Moving Day journey, rig recovery

- Target: http://127.0.0.1:4177
- Run: `startup-final-2026-12-11T17-36-35-109Z`
- Generated: 2026-12-11T17:38:51.019Z
- Environment: chromium=C:\Users\mjaco\AppData\Local\ms-playwright\chromium-1194\chrome-win\chrome.exe · node=v24.22.0 · suite=startup · adapters=browser-use:absent,stagehand:absent

## Result: PASS — 5/5 tasks, 15/15 steps

| Task | Viewport | Status | Steps | Console errors | Failed requests |
|---|---|---|---|---|---|
| entry-page | desktop | PASSED | 3/3 | 0 | 0 |
| world-boot-desktop | desktop | PASSED | 3/3 | 0 | 0 |
| world-boot-pixel7 | pixel7 | PASSED | 1/1 | 0 | 0 |
| going-to-charlotte | desktop | PASSED | 6/6 | 0 | 0 |
| production-rig-recovery | desktop | PASSED | 2/2 | 0 | 0 |

### entry-page — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | goto (world.html serves and boots) | passed | /world.html → HTTP 200 · TGG World · load 271 ms · first paint 220 ms |
| 2 | check (the animation loop runs on the entry page) | passed | 20 frames in 1213 ms · 16.5 fps |
| 3 | screenshot (entry screenshot) | passed | C:\Users\mjaco\.config\freebuff-desktop\local-projects\58c80cc1-28f4-455e-bee7-42c3e4195ba3\.tw-338\world\artifacts\browser-runs\startup-final-2026-12-11T17-36-35-109Z\entry-page-entry.png |

### world-boot-desktop — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | check (create a career and boot the world) | passed | booted in 22121 ms · scene-family-home · 2 canvas |
| 2 | check (frame pacing settles) | passed | device 1 fps · p50 964.4 ms · p95 3511.9 ms · cadence 20 fps · 432 draws · 316982 triangles · pc |
| 3 | check (the player walks) | passed | W moved the player 5.25 m · speed 3.5 m/s |

### world-boot-pixel7 — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | check (boot on a phone viewport) | passed | 412x839 · device 4.6 fps · p50 217.4 ms · mobile · 0.7649999999999999 px ratio · 285 draws · overflow 0px |

### going-to-charlotte — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | check (wake up, dress, pack, talk, eat) | passed | 6 objectives by walking and pressing E: wake, dress, pack, gear, family, breakfast |
| 2 | check (check the phone) | passed | phone checked · 8 objectives done |
| 3 | check (leave the house through the front door) | passed | left home · stage chester · scene scene-neighborhood |
| 4 | check (load the car and drive out of Chester) | passed | car loaded · crossed onto I-77 at 18 m/s |
| 5 | check (drive I-77 and arrive at 721 East) | passed | drove 2026 ticks along I-77 · closest 9 m · arrived at 721 East · step first-apartment |
| 6 | check (sign for 2B and set up the studio) | passed | 2B leased · keys · moved in: boxes, bed, kitchen, studio · studio live · $725 |

### production-rig-recovery — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | check (the build recovers from a rig with no Head bone) | passed | recovered · fault reported · 53 other bones · head was present: true |
| 2 | check (the world keeps running after the fault) | passed | still rendering · 9 frames · 20 fps · paused false |
