# TGG Auto Builder — Phase 2 Evidence

**Date:** 2026-11-22  
**Baseline commits:** `244c07d` (live 4D fixes and builder cleanup), `563e10f` (Auto Builder module)  
**Environment:** Cloud Chromium, Node `v26.13.1`, execution server `0.0.0.0:8788`, Vite preview `0.0.0.0:3000`  
**Result:** All 13 project types completed 17/17 stages. Queue recovery, project isolation and browser checks passed. Physical Android/VR/AR hardware was **not** tested.

## 13 project types — end-to-end

Each project was created through the real server, tested, built, opened in a browser preview, visually inspected, recorded as a browser check, repaired, reviewed, packaged, reported and given a local git recovery commit. Export archives were downloaded and inspected.

| # | Type | Queue | Tests | Build | Browser | Export | Commit |
|---:|---|---|---|---|---|---|---|
| 01 | `game-3d` | complete 17/17 | pass | pass | WebGL active | 396 kB, 21 entries | `dc0f916` |
| 02 | `game-2d` | complete 17/17 | pass | pass | 2D runtime | 8 kB, 17 entries | `22a70c8` |
| 03 | `experience-4d` | complete 17/17 | pass | pass | WebGL active | 396 kB, 21 entries | `d2b7bae` |
| 04 | `website` | complete 17/17 | pass | pass | 2D runtime | 9 kB, 18 entries | `b157bbd` |
| 05 | `mobile` | complete 17/17 | pass | pass | 2D runtime | 9 kB, 18 entries | `cd14b3f` |
| 06 | `desktop` | complete 17/17 | pass | pass | 2D runtime | 9 kB, 18 entries | `9e924a2` |
| 07 | `backend` | complete 17/17 | pass | pass | 2D runtime | 4 kB, 12 entries | `1062983` |
| 08 | `business` | complete 17/17 | pass | pass | 2D runtime | 9 kB, 18 entries | `7806e47` |
| 09 | `branding` | complete 17/17 | pass | pass | 2D runtime | 5 kB, 17 entries | `e78d98f` |
| 10 | `media` | complete 17/17 | pass | pass | 2D runtime | 8 kB, 17 entries | `c8d3776` |
| 11 | `assets-3d` | complete 17/17 | pass | pass | WebGL active | 396 kB, 21 entries | `98c7e30` |
| 12 | `virtual-world` | complete 17/17 | pass | pass | WebGL active | 396 kB, 21 entries | `ee277fd` |
| 13 | `interactive` | complete 17/17 | pass | pass | WebGL active | 396 kB, 21 entries | `7c72924` |

### Per-type observations

- **3D game:** real Three.js scene, visible city, player and vehicles; `1280×900` canvas; WebGL active; scene clock advanced.
- **2D game:** playable Canvas, `960×540`; start overlay hid; score/lives/status present; real keyboard input moved the run.
- **4D experience:** WebGL active; time, weather and events advanced; deeper input and quality checks below.
- **Website:** hero and build board rendered; adding an item changed `3 → 4`, progress updated and the project-specific storage key was written.
- **Mobile PWA:** at `390×844`, no horizontal overflow; adding a card worked; touch-sized layout used.
- **Desktop:** task workspace rendered; adding a task persisted to its own storage key.
- **Backend API:** documentation page rendered. The generated Node server was launched separately and exercised: health, list, create, validation `422`, patch and delete all passed.
- **Business portal:** at `390×844`, no horizontal overflow; adding a request worked.
- **Branding:** real SVG mark, 5 palette swatches, contrast value `9.66:1 on ink`.
- **Media:** 64-step sequencer rendered; Play toggled to **PAUSE**; step clock advanced; waveform canvas present.
- **3D assets:** real WebGL scene, materials, objects and camera present.
- **Virtual world:** WebGL scene; time/weather simulation present.
- **Interactive:** WebGL scene; signal interaction and touch controls present.

Screenshots were captured in `artifacts/phase2/` during the pass (`01-game-3d.png` … `13-interactive.png`, mobile/business phone shots, WebGL fallback, Android viewports). `artifacts/` is intentionally untracked.

## AUTO NEXT, interruption and recovery

Test project: `persistent-queue-resume-check-resp-25f773`.

- Created and stopped at **4/17** stages.
- Opened in the cockpit, captured the queue, closed the page, opened a new page and reloaded the same project.
- Queue status and all task statuses were identical after reopen.
- Completed tasks (`brief`, `analyze`, `spatial-requirements`, `inspect`) retained **attempts: 1** before and after reopen.
- `AUTO NEXT` executed the dependency-ready browser task; with the browser check deliberately blocked it showed **BLOCKED** and did not rerun completed work.
- After a real browser check, the queue resumed and completed **17/17**, commit `2b79dd2`.
- Injected test failure: tests failed, queue became **BLOCKED**, and downstream `repair`, `review`, `package`, `report` and `commit` were invalidated/requeued rather than left looking current.
- `AUTO FIX`: tests and build passed, downstream stages reran, final queue complete (**17/17**, commit `f1a7bd3`, clean).
- Task history retained **57 events**, including task starts/results and injected-failure evidence.
- The final generated report records `ready · 2D runtime · 0 fps` for this 2D project.

## Android readiness — browser emulation only

Tested cockpit at:

| Viewport | Horizontal overflow | Min measured button height |
|---|---|---|
| 360×640 portrait | none | 40 px (44 px segmented/auto, 48 px primary) |
| 412×915 portrait | none | 40 px (44 px segmented/auto, 48 px primary) |
| 915×412 landscape | none | 40 px |
| 800×1280 tablet | none | 40 px |
| 1280×900 desktop | none | 40 px |

- Touch-target CSS was tightened after the first audit: segmented mode/dimension controls and AUTO buttons are now 44 px, primary create/existing actions 48 px, preview icon controls 40 px.
- Brief field focus scrolls into view; form and controls scroll vertically; no horizontal overflow.
- A virtual mobile keyboard could not be invoked in this cloud browser. Physical keyboard-open layout remains unverified.
- Typing into the brief field worked in browser emulation.

**WebGL fallback**

- Forced WebGL context creation to return `null` for a generated 4D preview.
- Result: `window.__TGG_FALLBACK__ === 'webgl'`, heading **“WebGL unavailable”**, explanatory copy, retry button, scene and touch controls hidden, **no page errors**.
- Cockpit device line reports `WebGL blocked`; a 3D project browser check is blocked rather than falsely passed.
- 2D projects pass their browser check with `webgl: false`; only immersive 3D/4D projects require WebGL.

**Measured in cloud Chromium/software rendering**

- 4D at `1280×900`: **~3 FPS**, JS heap ~8.25 MB.
- 4D at `390×844`: **~9 FPS**, JS heap ~8.46 MB.
- These are not Android hardware results and must not be used as mobile performance sign-off.

## 3D/4D behavior

Tested against generated project `time-responsive-4d-city-night-stre-097c69`:

- Sound-enabled start showed **SOUND ON**; no audio-state crash.
- Real keyboard held `ArrowLeft`: position moved from `x: 0` toward signal A (`x ≈ -7.5`), prompt appeared.
- Real `KeyE`: **Signal 1/3 changed**, objective updated.
- Quality keyboard controls: `Digit1` → **mobile**, `Digit3` → **high**.
- Clock **10.10 → 13.35**; weather **clear → clouds** over a live 20-second run.
- Over a longer run, weather reached **storm → rain** and event **Golden hour → Night market**.
- Collision, day/night lighting, event modifiers and all quality profiles have generated unit tests. The scene loop now catches frame exceptions and schedules the next frame in `finally`, and the loop uses bounded fixed-step catch-up so slow frames do not stall the clock.
- Character, vehicle and environment behavior are present and visible; vehicle traffic is driven by the event/simulation state rather than a separate physics engine.

**Asset import/export: BLOCKED.** The current generated immersive template has no glTF/GLB asset loader, asset browser or import/export UI. The project package export includes source and `vendor/three.module.js`, but that is a source archive, not a round-trip 3D asset format. This remains an explicit Phase 2 gap.

## Project independence

- Edited only `responsive-product-website-clear-h-ce8bbf/src/model.js`.
- Rebuilt that project directly with Vite: **exit 0**.
- Its file hash changed from `2f4162…` to `833274…`.
- `touch-first-mobile-pwa-cards-local-3f508c/src/model.js` stayed at `a81c08…` throughout.
- Created a local commit in the edited workspace: `3648afb`, clean.
- Each web-family project uses a distinct `tgg-project-<slug>` storage key; website, mobile, desktop and business states did not share values.
- Each workspace has its own `builder.json`, queue, report and git history.

The edited website was later regenerated during report normalization; the independence test evidence above records the original edit/rebuild result.

## Final quality gate

- `npm test`: **788/788 passed** (includes new 2D/3D WebGL gate test).
- `npm run build`: **exit 0**; builder assets `37.14 kB` JS and `25.75 kB` CSS.
- All 13 generated projects: tests pass, build pass, browser check passed, 17/17 stages, clean local commit.
- Browser walkthroughs completed for every project type; console/app errors were checked.
- Known network note: the preview host returns **403** for the generated PWA `manifest.webmanifest` fetch even though a direct HTTP request returns 200 with the correct content type. This is a preview-host behavior, not a generated API failure. The API preview itself reports “API server not attached” until its Node runtime is started; the real runtime passed separately.
- No deployment, publishing, push, external provider call or API key was used.

## Physical Android checklist

Run this in FreeBuff on the phone; these are **not yet verified on hardware**.

1. Open the Auto Builder cockpit and reload once. Confirm the header, device line and **server online** state.
2. Rotate portrait → landscape → portrait. Confirm no sideways scrolling and the create button stays reachable.
3. Tap every build mode, dimension option and device selector. Confirm each target is at least finger-sized and state changes visibly.
4. Focus the brief, let the keyboard open, type, scroll the form and submit. Confirm the keyboard does not cover the submit button.
5. Create a 2D web project. Open the preview, add an item, reload the page and confirm local persistence.
6. Create a 4D project. Tap **ENTER WORLD**, use the joystick and the on-screen **E** button, and confirm the clock/weather change.
7. Switch quality with the **GFX** button and observe frame rate/stability. Do not judge it from this cloud report.
8. Disable hardware acceleration or use a browser with WebGL unavailable. Confirm the **WebGL unavailable** fallback appears and no fake scene is shown.
9. Close FreeBuff completely, reopen it and load a partially completed project. Confirm the queue stage, attempts and evidence are restored.
10. Run AUTO NEXT and confirm it executes the next ready stage without repeating completed stages.
11. Confirm report download and package export still work on the phone.
12. Record the phone model, Android version, browser, WebGL renderer, FPS, memory if visible, keyboard result and any failure.

## Remaining blockers

1. **Physical Android device testing** — not performed.
2. **VR/AR headset testing** — not performed; no headset or motion hardware.
3. **Real hardware performance** — cloud software-rendered FPS is not an Android benchmark.
4. **3D asset import/export** — not implemented; source/package export only.
5. **Portable static hosting of generated projects** — previews are served by the builder execution server, not as independent deployed sites.
