# TGG World — GitHub Release & Deployment Registry

This document is the central handoff index for TGG World source, verified build outputs, previews, and release gates.

## Source of truth

- Repository: https://github.com/tggm803sc/tggm
- Official browser application: `world/`
- Current source branch: `main`
- Current main commit at registry creation: `17985e1940830c2301013623f708fb616168dcad`
- Latest source-side release workflow: PR #243, “retain verified build artifact for host handoff”
- Build workflow: `.github/workflows/tgg-world-app-check.yml`
- Build output: `world/dist/`
- The build workflow runs the official world tests, production build, bundle proof, and Gate 9 cancellation guard, then uploads a GitHub Actions artifact. It does not deploy a hosted site.

## Current-main build artifact

- Workflow run: https://github.com/tggm803sc/tggm/actions/runs/47601879530
- Artifact ID: `15966748791`
- Artifact name: `tgg-world-dist-c72f7baaec6d84fabb8c9bac04115fd9ec3a7cfd`
- Artifact size: 34,218,526 bytes
- SHA-256 recorded at download: `8340d83d0617c71140c7efdd5aee1edc847d4cc9ecbe504421635806381df7b3`
- Workflow artifact retention: 14 days from 2026-12-06; expires 2026-12-20.
- Local ZIP integrity check: passed (unzip reported no archive errors).
- Contents include the built `world/` entry, supervisor pages, and assets.
- This artifact is a build output, not a source archive. Rebuild from the recorded main commit when the artifact expires.

## Independently deployed FreeBuff preview — older snapshot

- Preview URL: https://tgg-world-official-build-75e9cc3-5ea2ag-preview.freebuff.site/world
- Project: TGG World — Official Build 75e9cc3
- Project ID: `b3e7d9a1-4c25-4f8b-9d61-0a5c2e7f6b18`
- Environment: preview only; production was not deployed.
- Deployed source snapshot: `75e9cc3068a4d7fa1c07363f9659e9485ea48b16` (2026-12-01).
- Imported bundle: `freebuff-sites-build/` from `tgg-world-75e9cc3.zip`; 145 files, approximately 66 MB.
- The FreeBuff operator reported byte-for-byte verification of all 133 non-HTML assets, successful GLB delivery, route checks, avatar flow, walking, vehicle entry, forward/reverse driving, camera cycling, save/reload, and 390x844 / 1280x800 layout checks.
- The report stated there were no page exceptions or failed asset requests. Cloud-browser software-renderer performance was not representative of a physical GPU.
- Physical Android device, real GPU performance, thermals, and audio remain unverified.
- The old Living City preview and production, and all other existing projects, were reported untouched.

## Important revision distinction

The FreeBuff preview above is a successful, separately deployed older snapshot. GitHub comparison of commit `75e9cc3068a4d7fa1c07363f9659e9485ea48b16` against current `main` returned no common ancestor. Do not label that preview as the current-main build.

The current-main artifact listed above is the newer source-line build. It must be deployed to a second, separate preview and tested before it can replace the older preview as the preferred release candidate. Never overwrite either preview or any production site during comparison.

## Release gates

- [x] Official `world/` source is on GitHub `main`.
- [x] Current-main build workflow produces a downloadable artifact.
- [x] Artifact downloaded and ZIP integrity checked.
- [x] Older snapshot deployed to a separate FreeBuff preview.
- [x] Older preview functional checks reported for avatar, walking, vehicle, cameras, reverse, save/load, mobile-size and desktop-size layouts.
- [ ] Deploy the current-main artifact to a second, separate FreeBuff preview.
- [ ] Run the same functional smoke checks against that current-main preview.
- [ ] Test on a physical Android device with hardware GPU and audio.
- [ ] Compare both previews and designate the release candidate.
- [ ] Deploy production only after explicit release approval and successful verification.

## Operating rules

1. Keep GitHub `main` as the source authority.
2. Keep Unreal TGG World separate from the browser `world/` app and from the older `tgg-game3d` prototype.
3. Keep the frozen `whole-world-consolidated-v135` checkpoint protected.
4. Do not wholesale merge the divergent `tgg-world-mega-1000x` branch.
5. Never deploy an older snapshot while describing it as current `main`.
6. Use GitHub Actions artifacts for temporary build handoffs; rebuild from source after artifact expiration.
7. Keep preview and production environments separate. No production overwrite without explicit approval.
8. Record deployment URLs, project IDs, source commit, artifact identity, test evidence, and unresolved limits here after each verified release step.
