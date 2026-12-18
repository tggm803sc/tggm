# TGG World — FreeBuff master build contract

**Build authority:** FreeBuff is the primary authoring and implementation environment for the complete TGG World game. GitHub is the shared source-control, review and release authority. This is the browser/FreeBuff game—not an Unreal project requirement.

## Product boundary

Build one coherent entertainment-industry life and career simulator in the existing TGG World browser runtime. Keep TGG Graphics Studio as a separate asset-production tool; it may export certified assets for TGG World but must not become the game runtime. Do not create duplicate launchers, hubs or parallel game shells.

The current live browser build is still a limited Act I driving slice. The current production source has a two-stop timed route (Studio 808 → The Vault), a single coupe, local run records and optional cloud save integration. It is not yet the full career simulator. The rain/wet-road visual pass is deployed, but it is visual-only and does not change vehicle grip.

## Canonical build order

1. **Identity and shell:** title/menu, settings, platform detection, profile creation and avatar.
2. **Player identity:** background, alias, selected career and starter attributes.
3. **Save foundation:** versioned profile/career save, migration, export/import and recovery.
4. **Core navigation:** phone, map, HUD, pause, garage and mission center.
5. **Onboarding:** tutorial, driving and interaction controls; safe restart/resume.
6. **Airport freight story:** acquire the TGG cargo van → load sealed cargo at the Salt Flats cargo terminal → deliver to the airport air-cargo hall/freighter → return the van to TGG HQ.
7. **Maya story gate:** Maya's studio/review/release storyline becomes available only after the complete airport freight return.
8. **Career loops:** artist, producer, DJ, actor/filmmaker, content creator, entertainment entrepreneur and event promoter.
9. **City expansion:** Cordell districts, venues, homes, studios, airport/port, shops, NPC schedules, traffic, weather and events.
10. **Long-term systems:** economy, reputation, XP, ownership, vehicles, social systems, multiplayer only after the single-player foundation is reliable.

Do not let street racing displace the entertainment-career simulator. Racing is a later optional activity.

## Gameplay and data rules

- Gameplay events—not UI clicks—advance mission state or award rewards.
- Mission transitions must reject unknown, repeated, out-of-order and post-completion events.
- Maya must remain locked until the van has returned to TGG HQ after the airport freight handoff.
- Preserve existing Act I saves. New campaign/profile state must use an explicit version and migration path; never reinterpret or overwrite `tgg.world.act1.v1` silently.
- Keep demo values visibly marked DEMO until backed by a real game system.
- Keep offline play possible. Never label device-local data as cloud-synced.
- Use deterministic seeded world/ambient generation where reproducibility matters.
- Preserve separate PC and mobile quality/input profiles; mobile touch targets must remain accessible.
- Keep performance budgets and draw-call/texture/LOD certification in the asset pipeline, not as mission logic.

## FreeBuff autonomous build instruction

Work in large, coordinated end-to-end batches. Before editing, inspect the current main branch, existing systems, open PRs and tests. Reuse working systems rather than creating parallel implementations. Implement code, tests, documentation and migration together. Run the full game test suite and production build before opening a PR. Do not merge failing checks. After merge, verify the Pages deployment and published-site smoke test.

For every milestone, report: changed files, player-visible behavior, tests/build evidence, deployment evidence, remaining blockers and what is still only a design target. Never claim a feature is playable, rendered, deployed or tested on a phone unless the relevant verification actually happened.

## Canonical narrative authority

`docs/TGG-WORLD-STORY-BIBLE.md` is the master source of truth for the five-act campaign, Local, Tariq, Maya, Dante, and the seven careers. The older three-act `TGG-WORLD-DESIGN-BIBLE.md` is a technical/history reference and must not override that narrative order.

## Current implementation status

The airport freight state machine remains in `tgg-game3d/src/cargo-mission.js`. Draft PR #86 adds the first separate browser campaign route around it:

- `cargo-mission.html` is a separate Salt Flats mission route linked from the existing TGG World launch screen; the timed coupe demo remains intact.
- `src/cargo-van.js` supplies the dedicated delivery vehicle using the existing vehicle controller.
- `src/airport-cargo-environment.js` builds the air-cargo hall, freight staging, apron and static freighter scenery.
- `src/cargo-mission-interactions.js` and `src/airport-cargo-mission-runtime.js` enforce the van-only pickup, freight handoff and HQ-return sequence.
- `src/airport-cargo-navigation.js` constrains driving to city streets, the access spur and apron, with city / airport structure collision bounds.
- `src/player-profile.js` validates and stores one device-local player identity (alias, one of the seven careers, background and avatar style); `src/profile-panel.js` is the single launch-screen creator and updates the player identity HUD. This profile remains separate from the legacy driving run record; it is not yet a full career gameplay loop.
- `src/cargo-mission-progress.js` extends the existing save-v3 `journal.completed` list with ordered `airport-cargo:*` milestones and writes `maya:story-unlocked` only after the van-return event completes and exports `isMayaStoryUnlocked(progress)` for the existing story gate.
- `src/maya-story-progress.js` defines the ordered Maya / The Room progression (Maya conversation → assignments → Dante → recording → review → release) and persists each accepted milestone through the shared verified save-v3 writer.
- `the-room.html` is the separate Act III route. It is gated by the same shared save gate, so it cannot be entered or advanced before the complete airport cargo chain and van return are recorded. There is no direct Maya link or debug entry that bypasses it.
- `src/the-room-story.js` turns the six approved beats into playable objectives and refuses any beat whose studio precondition is unmet (three assignment checks, a take at pass score, an approved review, a release record). It ships **no character dialogue**: the Story Bible has not approved Maya/Dante occupations, histories, relationships or lines, so each beat presents the Bible's confirmed role and approved beat summary only.
- `src/studio-session.js` is the Studio 808 production engine: four tracks, sixteen steps, tempo range, arrangement check, take capture, mix review and release. `src/progress.js` owns the save-v3 `studio.release` record — one sanitized take, written only once one exists, and carried through run records, journal appends and career export/import. `src/studio-interior.js` is the renderer-free live-room state — lighting, occupants and a caption, with no controls of its own, so recording stays on RECORD TAKE and leaving stays on the header link — and `the-room-game.js` is the route UI (beat panel, cast cards, live room, sequencer, review and release panels). `src/studio-audio.js` is a four-voice WebAudio bank. The production console does not depend on the Three.js renderer.
- `docs/TGG-WORLD-STORY-BIBLE.md` is the official five-act story authority for Local, Tariq, Maya, Dante and all seven careers. The legacy three-act design bible now defers to it. It uses the existing `tgg.world.act1.v1` key, backup path and verified writer; run records, UI restore state and unrelated journal entries are preserved. The main Act I writer and cloud merge union journal entries to prevent cross-tab loss. Newer-schema saves remain read-only, and the van resumes from the last completed checkpoint. No second cargo save key is created.
- The route has mobile touch and keyboard controls, objective / distance HUD and a route waypoint. It now reuses the main TGG city renderer, wet-street material, traffic, pedestrians, signals and rain, with lower mobile pixel-ratio and rain-count profiles. The fresh mission path opens with the approved Local return-to-city beats (bus door, curb, changed familiar street, old face, Tariq's cargo offer) before the cargo briefing. The build script bundles it and the service worker includes it in the offline shell.

**Verification at PR head `28c6e2c0ddf0`:** 189 game tests passed, zero failed; production build and bundle-presence checks passed (cargo mission bundle: 559,280 bytes, including the living-city simulation). The Room adds 25 further tests (214 total) covering the sequencer, take/review/release rules, the six-beat order, gate refusal, forged-marker refusal, and route/build/offline contracts; the route bundle is 25,709 bytes and ships no Three.js. TGG FLOW regression, platform live-smoke, platform contract, deployment contract, deploy-control-plane, TGG App, container runtime and Living City checks all passed. Pages publish and published-site smoke were intentionally skipped because the PR remains draft. The PR is still draft, so its Pages publish and published-site smoke checks are skipped. The route has not yet received browser visual review, mobile-device performance testing or physical-device certification. The return-to-city intro is a text-led beat sequence, not a rendered bus / character cutscene.

**Still outstanding:** visual QA of the complete route, real-device navigation / collision validation, and mobile-device performance testing of the Studio 808 sequencer. The Room is playable as browser production gameplay, but it is not a rendered cinematic: Maya and Dante are cast cards with confirmed roles, there is no authored dialogue, voice, animation or studio interior render. The released take is stored in save-v3 (`studio.release`) in the same verified write as the release beat, so a reload still shows the record; the in-progress four-track, sixteen-step arrangement now autosaves through the same verified save-v3 writer and restores on reload; career export/import and run-record merges preserve it. The live room is a CSS-drawn panel with real surfaces, not a rendered 3D interior. The freighter remains static scenery, not a flight simulation.

**Verification at the current branch head:** 235 game tests passed, zero failed; production build and bundle proof passed. The profile bundle is included in the offline shell, and the player identity HUD uses the canonical Local profile and seven shared career IDs. The Room bundle is 27,107 bytes and still ships no Three.js. The route was driven through in Chromium at 390×844 and at 1280×900 from real page loads: empty save shows the locked gate with the room dark and empty; a save carrying the full airport cargo chain lights the room and stands Maya in it; the six beats advance only in order, the assignment beat is refused while its checks are unmet, and recording runs through the single RECORD TAKE control, after which the room switches to its record light; playback highlights and clears its step; review scored 71/100 and release completed; after a reload the released take is read back from the save's `studio` record. No page exception or unhandled rejection occurred, cells render at 44px, and the page has no horizontal overflow at either width. A newer-build save renders READ ONLY with all 64 steps and every transport button disabled. Real-device Android touch/audio testing and broader visual QA remain outstanding.
