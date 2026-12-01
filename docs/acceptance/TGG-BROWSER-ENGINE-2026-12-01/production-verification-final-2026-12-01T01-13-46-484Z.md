# TGG World — Living City · production verification

- Target: https://tgg-world-living-city-zymq5w.freebuff.site
- Run: `production-verification-final-2026-12-01T01-13-46-484Z`
- Generated: 2026-12-01T01:16:49.172Z
- Environment: chromium=/workspace/homes/7b6f3350b192c26765c6c45c/.cache/ms-playwright/chromium-1194/chrome-linux/chrome · node=v24.22.1 · suite=living-city · adapters=browser-use:absent,stagehand:absent

## Result: PASS — 7/7 tasks, 27/27 steps

| Task | Viewport | Status | Steps | Console errors | Failed requests |
|---|---|---|---|---|---|
| routes-13 | desktop | PASSED | 15/15 | 0 | 5 |
| assets-89 | desktop | PASSED | 1/1 | 0 | 0 |
| career-profile | desktop | PASSED | 2/2 | 0 | 1 |
| mission-rewards | desktop | PASSED | 2/2 | 0 | 1 |
| vehicle-controls | desktop | PASSED | 4/4 | 0 | 0 |
| mobile-touch | iPhone13 | PASSED | 2/2 | 0 | 0 |
| builder-api | desktop | PASSED | 1/1 | 0 | 0 |

### routes-13 — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | goto (/) | passed | / → HTTP 200 |
| 2 | goto (/hub) | passed | /hub → HTTP 200 |
| 3 | goto (/world) | passed | /world → HTTP 200 |
| 4 | goto (/play) | passed | /play → HTTP 200 |
| 5 | goto (/builder) | passed | /builder → HTTP 200 |
| 6 | goto (/studio) | passed | /studio → HTTP 200 |
| 7 | goto (/forge) | passed | /forge → HTTP 200 |
| 8 | goto (/vault) | passed | /vault → HTTP 200 |
| 9 | goto (/garage) | passed | /garage → HTTP 200 |
| 10 | goto (/career) | passed | /career → HTTP 200 |
| 11 | goto (/settings) | passed | /settings → HTTP 200 |
| 12 | goto (/arg) | passed | /arg → HTTP 200 |
| 13 | goto (/watch) | passed | /watch → HTTP 200 |
| 14 | check (network audit) | passed | 133 requests · 0 real failures · 5 navigation-cancelled (ERR_ABORTED, analytics beacons) |
| 15 | screenshot (home screenshot) | passed | /workspace/chats/7b6f3350b192c26765c6c45c/artifacts/browser-runs/production-verification-final-2026-12-01T01-13-46-484Z/routes-13-routes-home.png |

Failed requests:
- POST https://tgg-world-living-city-zymq5w.freebuff.site/cdn-cgi/rum? — net::ERR_ABORTED
- POST https://tgg-world-living-city-zymq5w.freebuff.site/cdn-cgi/rum? — net::ERR_ABORTED
- GET https://tgg-world-living-city-zymq5w.freebuff.site/builder-api/health — net::ERR_ABORTED
- POST https://tgg-world-living-city-zymq5w.freebuff.site/cdn-cgi/rum? — net::ERR_ABORTED
- POST https://tgg-world-living-city-zymq5w.freebuff.site/cdn-cgi/rum? — net::ERR_ABORTED

### assets-89 — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | goto | passed | / → HTTP 200 |

### career-profile — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | check (create career) | passed | QA Runner · $850 · 2 canvases · save 7610 bytes |
| 2 | check (reload persistence) | passed | career survived a full reload |

Failed requests:
- POST https://tgg-world-living-city-zymq5w.freebuff.site/cdn-cgi/rum? — net::ERR_ABORTED

### mission-rewards — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | check (play mission to completion) | passed | 6/6 objectives · $850 → $2050 · xp 0 → 250 · 6 events |
| 2 | check (rewards survive reload) | passed | mission reward is in the persisted save after reload |

Failed requests:
- POST https://tgg-world-living-city-zymq5w.freebuff.site/cdn-cgi/rum? — net::ERR_ABORTED

### vehicle-controls — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | check (enter the city unpaused) | passed | gate conversation closed after 12 click(s) · 2 canvases · mode foot |
| 2 | check (seat the driver) | passed | Meridian Cargo Van · 166 meshes · seated true |
| 3 | check (keyboard drive) | passed | W held · 9.05 m travelled · speed 0.14 m/s |
| 4 | check (brake and camera) | passed | speed 0 → -7 · camera cycled in vehicle mode |

### mobile-touch — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | check (touch layer) | passed | 390px · buttons CHASE/BRAKE/ACT · joystick true |
| 2 | check (tap controls) | passed | tapped ACT and BRAKE · mode foot · interact held null → false |

### builder-api — PASSED


| # | Action | Status | Detail |
|---|---|---|---|
| 1 | goto | passed | /builder → HTTP 200 |
