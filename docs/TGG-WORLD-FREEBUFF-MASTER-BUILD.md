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

## Current foundation

`tgg-game3d/src/cargo-mission.js` is the renderer-independent state-machine foundation for the airport freight sequence. Its tests prove the required order and Maya gate. It is not yet connected to the live scene, van model, cargo props, airport environment, mission HUD or profile save. Those integrations are the next implementation work; do not describe this foundation alone as a playable mission.
