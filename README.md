# TGG — TRU GO GETTA PROJECT

Primary repository: `tggm803sc/tggm`

This is the TGG-owned project home and control plane.

## Canonical ownership
- **TGG Source** — primary code host and repository app
- **TGG Projects** — permanent project registry, checkpoints, assets, events, repository-bundle backups, sealed Save Everything manifests, and verification
- **TGG Higgsfield** — TGG-owned creative generation jobs saved back into TGG Projects
- **GitHub** — legacy/bootstrap import source only; normal work is intended to move through TGG Source + TGG Projects

## Developer intelligence
- **TGG Visual Intelligence** — `tgg-intelligence/` defines the TGG-owned developer workbench, product map, architecture, security policy and phased implementation roadmap. Current status: architecture foundation; runtime capabilities are not yet certified.

## Core project
- TRU GO GETTA WORLD
- TGG Runtime
- TGG Cloud
- TGG CI
- TGG Source / Repository App
- TGG Projects
- TGG Creator OS
- TGG Game Studio
- TGG VFX
- TGG Avatar Maker
- TGG Recording Studio
- TGG Higgsfield
- TGG App
- TGG World browser game — `world/`

## TGG World browser game

`world/` is the official playable TGG World experience in the browser: the Three.js living city, avatar studio and careers, missions and cargo, vehicles and cockpit cameras, saves and rewards. It is a self-contained application with its own lockfile, test suite and build, imported intact from `feat/world-realism-batch` at `ce41f7bfe071f5c3611ab434bc01718f38ecd410`.

The existing applications are unchanged and separate: `tgg-living-city/`, `game/unreal/` (the Unreal project) and `tgg-game3d/` stay where they are, and the Story Bible remains the narrative canon.

```bash
npm --prefix world ci         # install from world/package-lock.json
npm --prefix world test       # the world suite (node --test)
npm --prefix world run build  # prebuilds the game runtime, then vite build into world/dist
npm --prefix world run dev    # http://localhost:5173/world.html
```

CI runs those steps for `world/**` in `.github/workflows/tgg-world-app-check.yml`; the canonical platform gate (`npm run check`) is untouched.

## One-time takeover / migration
With TGG Source + TGG Projects running:

```bash
npm run tgg:takeover
```

That imports/backups the canonical TGG platform and game repositories into TGG Source, then seals a TGG Projects Save Everything checkpoint.

## Save everything
```bash
npm run tgg:projects:save-everything
```

The save command:
1. exports all TGG Source repositories as full Git bundles,
2. records assets/events/Higgsfield job state,
3. creates a TGG Projects snapshot,
4. creates a sealed `tgg.projects.save-manifest.v1`,
5. verifies the manifest SHA-256 and every repository bundle SHA-256.

## Branch model
- `main` — TGG platform/runtime/source-control control plane
- `tgg-world-mega-1000x` — active world/game development
- frozen release branches — immutable release checkpoints

## Current game development state
- Registry build: **1000x-v200**
- Cleaner: **187**
- Graphics manifest: **57**
- Runtime manifest: `game/mega-1000x/runtime/runtime-manifest-v200.json`
- World design: `docs/TGG-WORLD-DESIGN-BIBLE.md` + `game/world/world-design-v1.json` (design v1; economy values are design targets, not approved)
- Campaign script: `docs/TGG-WORLD-SCRIPT-ACTS-I-III.md` (Acts I–III dialogue and radio, keyed to mission ids; writing draft, unrecorded)
- World design gate: `npm run check:tgg-world` (also enforces one script scene per mission id)
- Android playability: `docs/TGG-ANDROID-PLAYABLE-PATH.md` (plan; no APK exists yet)
- Playable slice: `tgg-app` route `/play` — 12 screens and the Act I loop in the browser (`npm --prefix tgg-app run dev -- -H 0.0.0.0 -p 3000`)

## Production checkpoint
The previously approved V135 release remains the frozen production checkpoint until a newer TGG release is separately frozen and approved.

TGG Source + TGG Projects are the primary project workflow going forward.

## TGG FORGE

TGG FORGE is maintained as an isolated workspace in `tgg-forge/` so its TypeScript/Vitest dependencies and package scripts do not replace the root TGG platform control plane. It includes the sandbox manager, Fastlane, merge intelligence, release guard, orchestrator, CLI and dashboard.

Run it independently with `npm --prefix tgg-forge ci`, `npm --prefix tgg-forge run build`, and `npm --prefix tgg-forge test`. TGG Source + TGG Projects remain the canonical TGG project workflow; this workspace is an engineering subsystem, not a replacement front door.
