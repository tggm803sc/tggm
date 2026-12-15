# TGG Game Production & Concept Designer Supervisors

**Version:** 0.1.0 MVP · local-first · adapters pending.

Two coordinated supervisors for the full game-development lifecycle. The Production Supervisor coordinates scope, phases, departments, backlog, milestone gates and release readiness. The Concept Designer Supervisor builds original design briefs and level/mission blueprints, then exports structured prompts for a real connected TGG Model Cloud route.

## Lifecycle
1. Vision & feasibility
2. Pre-production
3. Vertical slice
4. Full production
5. Alpha / content complete
6. Beta / release candidate
7. Certification & launch
8. Live operations & growth

## 24 departments
Executive production; game direction; game design and systems; level and mission design; narrative; world building and environment art; character and creature art; vehicles and props; UI/UX and accessibility; concept art; technical art; animation and mocap; VFX and destruction; audio and music; gameplay engineering; engine/rendering engineering; AI/NPC simulation; online/backend/security; build/release/DevOps; QA; localization; legal/rights/compliance; marketing/community/publishing; player support/live operations.

## Supervisor workspaces
- Project profile with production scale, engine, platforms, genre, rating and a planned budget.\n- Scale-based budget allocation baseline with contingency and post-launch reserves; this is planning guidance, not a finance quote.\n- Risk register with category, probability, impact, owner, mitigation and status.
- Eight-stage lifecycle map with deliverables and attestation checkboxes.
- Cross-department task backlog with phase, owner, priority and status.
- Concept brief builder for districts, levels, characters, vehicles, props, creatures, gameplay systems, UI, environments, VFX and audio identity.
- Structured concept prompt package; this prepares prompts only and does not claim connected AI generation.
- Level / mission blueprint with player goal, location, beat flow and success/failure validation.
- Release checklist covering playable critical path, saves, PC/Android performance, QA, security/privacy, accessibility, localization, rights, platform certification, operations and approvals.
- JSON production pack export.

## Existing TGG systems and boundaries
This suite coordinates existing TGG World and Creative Universe systems; it does not replace the playable game, Game Studio, Gameplay Forge, Animators Supervisor, VFX Supervisor, or canonical assets. Unreal and browser/Three.js remain distinct runtime targets. It does not write gameplay code, alter saves, change source assets, connect TGG FLOW, generate AI assets, certify platforms or clear IP rights. Local storage is device/browser-specific, not team collaboration.

## Run and test
Open `index.html` from the Vite-served world app at `/game-studio/index.html`. Run:
```sh
node --test game-studio/test/*.test.mjs
npm run build
```

## Chester: Edit & Play

Open **Chester: Edit & Play** on the existing Game Studio page. It lazily opens
a small dining-room preview using the original Chester chair geometry. Move the
chair, set lamp brightness, then select **Play** to walk using the arrows or the
on-screen buttons. Return to **Stop and edit** to keep editing the same draft;
**Close room** or reloading discards it. No full-game build, live save, file
upload, server request for edits, or publish happens in that loop. This is a
test room, not the Moving Day gameplay or a replacement for TGG World.

Comparison steps: move Chair position from 0 to 1.00 m, Lamp brightness from
25% to 75%, press Play, step forward, then Stop and edit. Time the edits and Play
separately on the same computer if comparing engines. Run the local-source
browser check with the app on port 4173:

```sh
node game-studio/test/accepted-edit-play.mjs
```
