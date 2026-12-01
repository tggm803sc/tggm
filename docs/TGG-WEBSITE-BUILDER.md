# TGG Website Builder — v0.3 publishing foundation

TGG Website Builder lives in TGG App at `/builder`. The Living City starter project is a starter layout, not the recovered Living City production source.

## Project storage and revisions

The authenticated project API uses the existing Steam-verified httpOnly `tgg_player_id` session. Owner identity is derived server-side; no owner ID is accepted from the browser.

- `GET/POST /api/websites`: list and create projects.
- `GET/PUT /api/websites/:projectId`: load and revision-checked save.
- `GET/POST /api/websites/:projectId/revisions`: list immutable revision metadata and restore an older snapshot as a new revision.
- Every create/save writes an immutable `TggWebsiteRevision` snapshot.
- Project reads and writes are scoped to the authenticated owner.
- Documents are bounded (512 KiB, 80 sections), with safe slugs, strict section types, bounded text, and hex colors.
- Stale revisions return HTTP 409 instead of silently overwriting another edit.
- JSON export and local browser save remain available as offline backup.

## TGG Deploy publishing

- `POST /api/websites/:projectId/publish` publishes the saved revision only; unsaved editor changes are rejected by the UI.
- The server verifies ownership, validates the stored document, renders a static HTML artifact, computes the same SHA-256 manifest digest as TGG Native Deploy, and calls its authenticated `POST /v1/deploy` API.
- Each website gets its own deployment project ID (`tgg-site-<project-id>`); it never reuses `tgg-world` or `tgg-os`.
- `GET /api/websites/:projectId/publish` returns owner-scoped release history (revision, release ID, digest, status and timestamp).
- TGG Deploy serves project-scoped sites at `/sites/<deploy-project>/`. This path is relative to the configured TGG Deploy host; a public hostname, DNS, TLS and production host are not provisioned by this change.
- TGG Deploy remains the immutable-release, checksum-verification and rollback authority.

## Living City production source

A new original TGG-owned source project now lives at `tgg-living-city/` and is registered independently as `tgg-living-city` in `tgg-deploy/projects.json`. It does not claim to recover or reproduce the unavailable FreeBuff source archive.

- Five real pages: city dashboard, district map, seven career paths, mission board, and player profile.
- Working local-first gameplay loop: career selection, mission prerequisites, cash/reputation/XP rewards, levels, profile editing and browser save.
- Responsive mobile/desktop UI, accessible controls, reduced-motion support, PWA manifest and offline service worker.
- No third-party runtime dependency, external image/font CDN, runtime AI key or backend service requirement.
- `website-builder-project.json` is an importable TGG Website Builder companion for the editable homepage. Import it from `/builder`; the multi-page runtime source remains in `tgg-living-city/src/`.
- CI installs, tests and builds the independent production artifact to `tgg-living-city/dist/`.

The browser save is device-local, not cloud or multiplayer. Server-authoritative identity, cloud saves, online economy, moderation, multiplayer and production analytics are not simulated. The target is registered but has not yet been deployed to a real TGG host. Preserve the existing FreeBuff site until a real TGG release passes desktop/Android browser checks and rollback verification. Unreal TGG World and TGG Graphics Studio remain separate.
