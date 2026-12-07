
## Phase 21 — the full player-facing interface (team 1)

Branch `feat/world-ui-complete-2027`, on top of `main`'s continuous story
(#274). Gameplay, controls and the save contract are untouched: every screen
here is presentation over the same session, the same save writer and the same
handlers.

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| UI-01 | World Map: three honestly different layers (Midtown from real `VENUES`/`DISTRICT_LANDMARKS` coordinates, the I-77 corridor from `ROUTE`/`travelOptions`, the Atlas from `LOCATIONS`), contextual rail, GPS and step-inside through the session | `src/world/ui/world-map.js` + `.css` (new) | screenshots; not yet keyboard-driven end to end | implemented, visually verified |
| UI-02 | Inventory & properties ledger: garage from the live garage, lease state from `apartmentSummary`, gear from `producerSummary`, masters from `releases`, business from `careerRoster`/`readRelationships` | `src/world/ui/inventory.js` + `.css` (new) | screenshots | implemented, visually verified |
| UI-03 | Career board: seven tracks with the real rank ladder, banked XP and gated ranks; switching goes through `switchCareer` | `src/world/ui/career-select.js` + `.css` (new) | screenshots | implemented, visually verified |
| UI-04 | Settings & accessibility: display profile, UI scale, look sensitivity, sound, subtitles, reduced motion, camera shake, traffic laws, large text, weather FX; each change persists through the ordinary save writer | `src/world/ui/settings-2027.js` + `.css` (new) | screenshots; keys cross-checked against `createCareerSave` | implemented, visually verified |
| UI-05 | Phone OS: a launcher home screen with grouped app tiles and a dock, app headers that return home, every existing app kept | `src/world/game/phone-ui.js`, `src/world/ui/phone-2027.css` | screenshots (desktop + 390px) | implemented, visually verified |
| UI-06 | Life & World rebuilt as a console surface; all seven sections, all actions preserved, CSS moved out of the JS string into `life-2027.css` | `src/world/ui/life-hub.js`, `src/world/ui/life-2027.css` | screenshots | implemented, visually verified |
| UI-07 | Cinematic dialogue: letterbox, speaker ident, beat counter, wide branch choices | `src/world/ui/dialogue-2027.css`, `hud.js` | screenshots | implemented, visually verified |
| UI-08 | Mission results as a full-screen card with a cleared stamp, run log and payout column | `src/world/ui/mission-2027.css`, `hud.js` | screenshots | implemented, visually verified |
| UI-09 | Cinematic title screen for loading, milestone stages from the real boot sequence, no invented percentage | `world.html`, `ui/loading-screen.js` | screenshots | implemented, visually verified |
| UI-10 | Scene title cards on entry (skipped under Reduced Motion) | `src/world/ui/scene-transition.js` + `.css` (new) | visible in gameplay flow | implemented |
| UI-11 | Menu and pause entry points for every new surface; pause now carries Continue story, World map, Career, Inventory, Vehicles, Properties and Settings | `src/world/main.js`, `src/world/ui/menu.js`, `hud.js` | screenshots | implemented, visually verified |

Regression found and fixed in this pass: the new dialogue and results overlays
were mounted at boot and out-ranked their own `hidden` attribute, so an empty
conversation covered the live HUD and swallowed the pause key. Both now carry
explicit `[hidden]` rules.

Checks run: `npm run build` passes; `node --test test/world-entry.test.js
test/world-continuous-play.test.js test/world-mission-start.test.js
test/world-first-key.test.js` → 26 passed, 0 failed; the full `npm test` run
was 2,229 passed / 1 failed, the failure being `tgg-server.test.js`
"concurrent deployments…" which timed out on a lock held by a leftover
`deploy locked-app` process (pid 13300), not on anything in this pass.

Not done: the settings panel's keyboard slider handling, the career switch and
the map's GPS were not each driven to their effect in a browser; the screens
were captured and inspected, and the handlers were read, not clicked.
