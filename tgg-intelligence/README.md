# TGG Visual Intelligence

**Version:** foundation-v0.1  
**Status:** architecture foundation; runtime not yet certified

TGG Visual Intelligence (TGG VI) is TGG's own code intelligence and engineering workbench. It is inspired by the developer-productivity category represented by Visual Assist, Visual Studio tooling and ReSharper, but has an original TGG product identity, architecture and integrations.

It serves TGG World, TGG Graphics Studio, TGG Creative Universe, TGG OS, TGG CONNECT, TGG Source, TGG Projects, TGG Deploy, TGG Forge and TGG Agent.

## Product promise

One intelligence layer to understand, navigate, change, test and safely ship TGG projects—without replacing tools or systems that already work.

## Core modules

- **TGG Navigator:** fuzzy file/symbol search, definitions, references, related files, project maps and history.
- **TGG Refactor:** rename, extract, move and generate code with full diff preview and rollback.
- **TGG Code Doctor:** static diagnostics, compiler/test-log triage, security checks and performance warnings.
- **TGG Builder:** code, test, documentation, Unreal and shader scaffolding.
- **TGG Debug Desk:** crash-log analysis, symbol matching and performance evidence.
- **TGG Asset Intelligence:** GLB/glTF, textures, materials, rigs, animation and asset-budget inspection.
- **TGG AI Desk:** Ask, Plan, Edit and Review modes with local-first and optional authorized providers.
- **TGG Test Lab:** test discovery, targeted runs, result history and regression gates.
- **TGG Team Bridge:** approval-gated tasks and verified artifacts through TGG CONNECT.
- **TGG Project Lens:** project ownership, dependencies, branch, health and checkpoints.

## TGG-specific intelligence packs

| Pack | Context |
|---|---|
| TGG World | Unreal/browser separation, game systems, missions, saves, cameras, HUD and budgets |
| Graphics Studio | Three.js, GLB/glTF, PBR, draw calls, triangle budgets, LOD and mobile/PC profiles |
| Creative Universe | scanning, rigging, mocap, VFX, compositing and media pipeline |
| TGG OS | Android-first app, Material 3, navigation, auth and connected services |
| TGG SOUND STUDIO | audio sessions, signal chains, project metadata and export checks |
| TGG CONNECT | adapters, permissions, relay, Git bridge and evidence envelopes |
| TGG Deploy / Forge | isolated workspaces, allowlisted commands, build artifacts and rollback |

## Reuse existing TGG systems

- TGG Source remains the canonical code host.
- TGG Projects remains the project registry, checkpoint, asset and event ledger.
- TGG CONNECT remains the adapter, approval, task and artifact bridge.
- TGG Agent remains the orchestration surface.
- TGG Deploy and TGG CI remain the build, release and certification owners.
- TGG Higgsfield remains the creative-generation job service.

## Non-negotiable boundaries

- No duplicate repository, project registry, task ledger, credential store or deployment system.
- Unreal TGG World stays separate from browser-based TGG Graphics Studio.
- Read-only by default. AI edits are proposals, not automatic writes.
- No force-push, implicit merge, destructive refactor or production deploy without explicit approval.
- No mandatory paid AI API, runtime Gemini dependency or required GEMINI_API_KEY.
- Secrets never enter prompts, logs, committed files or task payloads.
- Never claim a build, test, deployment, external connection or push succeeded without evidence.

## Current status

This branch establishes the product contract and integration plan. It does not claim symbol indexing, code editing, local model inference, debugger extensions or IDE plugins are already implemented. See PRODUCT-MAP.md, ARCHITECTURE.md, SECURITY.md and ROADMAP.md.
