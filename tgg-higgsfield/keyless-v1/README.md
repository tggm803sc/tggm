# TGG Higgsfield Keyless V1 — TGG World storyboard creative-production adapter

**Review-only GitHub draft.** This is a deterministic, local-first
*pre-production storyboard* module, not an AI image/video-generation provider
and not a deployment of the existing `tgg-higgsfield` service.

## Reuse existing TGG-owned work

The repository already includes a full `tgg-higgsfield/` service with a
provider router, verified provider catalog, and an optional local procedural SVG
concept-board generator. This draft does **not** replace those systems or
touch their production code, server or job store.

Instead, this module directly imports the already authored
`world/src/world/data/story.js` and
`world/src/world/storyboard.js` shot-list logic to output a deterministic
creative plan and preview from TGG World artwork and dialogue metadata.

## Actual implemented capabilities

- `storyboard.mjs`: validates an allowlisted authored scene, generates up to
  12 source-backed shots, and outputs deterministic dolly, orbit, crane,
  handheld and FPV-tracking camera motion paths (9 keyframes per shot).
- `preview.mjs`: produces original *procedural* SVG shot illustrations and
  a responsive standalone interactive **Canvas animatic**. The HTML
  supports Play/Pause, shot selection and timeline scrubbing. All visuals are
  geometric storyboard studies, not photorealistic or model-generated video.
- `export.mjs`: refuses unknown URLs, commands, unapproved scene IDs,
  unauthorized writes and symlink output escapes. Files are created
  exclusively inside a disposable, explicitly allowlisted directory and never
  overwrite prior artifacts.
- `adapter-manifest.json`: adds a proposed CONNECT-compatible protocol
  identity with explicit `IMPLEMENTED_KEYLESS_PREVIEW_ONLY` capability scope
  and `DRAFT_NOT_DEPLOYED` status. This file is **not** a live CONNECT
  registration, instance or authentication grant.
- Hosted browser acceptance: real Chromium opens the exported offline HTML
  with network requests blocked; asserts that animation and scrubbing
  actually work, then captures two PNG review frames.

The exported artifact contains `storyboard.json`, `shot-list.json`,
`camera-manifest.json`, `index.html` and source-backed `shot-XX.svg`
procedural studies. No generated-media provider or local GPU is needed.

## Explicit security boundary

- No Higgsfield bridge or external paid video account, no API key, no Ollama,
  no CONNECT task dispatch, and no network uploads.
- No shell commands accepted from users, no arbitrary URL source,
  no filesystem writes beyond the specified disposable artifact location.
- No unsafe file overwrite or symlink write-through.
- No authorization, publish, merge, deployment, live-save mutation,
  The-Studio startup or Safe Recovery Mode exit.
- The existing `tgg-higgsfield` runtime on port 10040 is **not started**.
  The future `127.0.0.1:10050` CONNECT adapter is **not connected**.
- Existing PR #637 security approval/private Docker gate and future
  owner-approved local startup remain open. Star/Freebuff branches untouched.

## GitHub-only verification

This draft's `pull_request` workflow checks source syntax, negative tests,
deterministic outputs, bounded write access and a headless offline browser
preview. It produces an evidence archive, not a public media release.

The-Studio remains offline in Safe Recovery Mode. The output is reviewable
without starting that computer.

## Current consumer integration boundary

Autopilot #641 and Code Studio #643 are read-only control-plane drafts.
Chester #644 has a genuine matched static A/B failure (`11` / `47`
draw calls saved vs the strict `215` threshold; zero pixel differences).
This creative-production adapter can coexist with those tracks but is not
silently installed into their unfinished branches. An additional isolated
Code Studio intake draft can read this module's exact-head artifact and #644
GitHub receipts after independent review.
