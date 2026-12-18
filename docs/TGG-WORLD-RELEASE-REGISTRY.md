# TGG World — GitHub Release & Deployment Registry

This is the canonical handoff index for the official browser TGG World app, verified build outputs, previews, and release gates. It is not a production approval.

## Source of truth

- Repository: https://github.com/tggm803sc/tggm
- Official browser application: `world/`
- Current source branch: `main`
- Current main commit at this registry update: `72a791a90f1a012f9f7f982dc32921ce8abfd9df`
- Official app workflow: `.github/workflows/tgg-world-app-check.yml`
- Build output: `world/dist/`
- The workflow runs the official `world/` tests, production build, bundle proof, and Gate 9 cancellation guard. It uploads a 14-day GitHub Actions artifact; it does not deploy a hosted site.

## Verified current-source-equivalent handoff artifact

- Artifact-producing workflow run: https://github.com/tggm803sc/tggm/actions/runs/47601879530
- Run event: pull request, not a main-branch push.
- Source head tested: `a0d30030b778d50068b29d454ca392eeff058d37` (PR #243 head).
- Artifact ID: `15966748791`
- Artifact name: `tgg-world-dist-c72f7baaec6d84fabb8c9bac04115fd9ec3a7cfd`
- Artifact size: 34,218,526 bytes
- SHA-256 recorded at download: `8340d83d0617c71140c7efdd5a5ee1edc847d4cc9ecbe504421635806381df7b3`
- Retention expiry: 2026-12-20 03:14:19 UTC.
- ZIP integrity check: passed.
- Provenance qualification: this artifact was produced from the PR #243 head, **not** from a main push. GitHub's exact comparison of that head against current main `72a791a90f1a012f9f7f982dc32921ce8abfd9df` shows no changed files under `world/`; the intervening changes are workflow, cloud, CONNECT, package/docs, and FORGE-readiness files. Therefore the `world/` source used for this bundle matches current main's `world/` tree, but the artifact's recorded source SHA remains the PR head above. Do not relabel its provenance as a main-branch build.
- The archive is a build output, not a source archive. Rebuild from source after it expires.

## Independently deployed FreeBuff preview — older snapshot

- Preview URL: https://tgg-world-official-build-75e9cc3-5ea2ag-preview.freebuff.site/world
- Project: TGG World — Official Build 75e9cc3
- Project ID: `b3e7d9a1-4c25-4f8b-9d61-0a5c2e7f6b18`
- Environment: preview only; production was not deployed.
- Deployed source snapshot: `75e9cc3068a4d7fa1c07363f9659e9485ea48b16` (2026-12-01).
- Imported bundle: `freebuff-sites-build/` from `tgg-world-75e9cc3.zip`; 145 files, approximately 66 MB.
- The recorded FreeBuff operator report states byte-for-byte verification of all 133 non-HTML assets, successful GLB delivery, route checks, avatar flow, walking, vehicle entry, forward/reverse driving, camera cycling, save/reload, and 390x844 / 1280x800 layout checks.
- That report stated there were no page exceptions or failed asset requests. Cloud-browser software-renderer performance was not representative of a physical GPU.
- Physical Android device, real GPU performance, thermals, and audio remain unverified.
- This is an older preview, not current main. Do not overwrite it during candidate comparison.

## Important revision distinction

The FreeBuff preview above is a successful, separately deployed older snapshot. GitHub comparison of commit `75e9cc3068a4d7fa1c07363f9659e9485ea48b16` against current main returned no common ancestor. Do not label that preview as the current-main build.

The verified artifact above contains the same `world/` source tree as current main, but its producing workflow ran on PR #243 head `a0d30030...`. Deploy it only to a **second, separate preview** for comparison. Never overwrite the older preview or any production site during comparison.

## Release gates

- [x] Official `world/` source is on GitHub `main`.
- [x] Official `world/` tests, production build, bundle proof, and Gate 9 guard passed on main commit `279bc3ac2961f6a8b3ce0bc2ec95719a12ba04fc` (run #47601784752).
- [x] PR #243 added artifact retention and its PR-head workflow passed (run #47601879530).
- [x] Verified handoff artifact downloaded and ZIP integrity checked.
- [x] Exact GitHub comparison confirms no `world/` source files differ between artifact-producing PR head and current main.
- [x] Older snapshot deployed to a separate FreeBuff preview; reported functional checks cover avatar, walking, vehicle, cameras, reverse, save/load, mobile-size and desktop-size layouts.
- [ ] Deploy the current-source-equivalent artifact to a second, separate FreeBuff preview.
- [ ] Run the same functional smoke checks against that second preview and record the actual project ID and URL.
- [ ] Test on a physical Android device with hardware GPU and audio.
- [ ] Compare both previews and designate the release candidate.
- [ ] Deploy production only after explicit release approval and successful verification.

## Operating rules

1. Keep GitHub `main` as the source authority.
2. Keep Unreal TGG World separate from the browser `world/` app and from the older `tgg-game3d` prototype.
3. Keep the frozen `whole-world-consolidated-v135` checkpoint protected.
4. Do not wholesale merge the divergent `tgg-world-mega-1000x` branch.
5. Never deploy an older snapshot while describing it as current main.
6. Use GitHub Actions artifacts for temporary build handoffs; rebuild from source after artifact expiration.
7. Keep preview and production environments separate. No production overwrite without explicit approval.
8. Record deployment URLs, project IDs, source commit, artifact identity, test evidence, and unresolved limits here after each verified release step.
