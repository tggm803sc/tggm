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

## Living City source intake and deployment boundary

Do not register or publish the Living City production site from the starter layout. A Library copy named `tgg_world_living_city_game_portal_launcher.html` is a visual launcher/marketing mockup, not the full game source: it links to separate `world.html`, `hub.html`, `builder.html`, `forge.html`, and `graphics.html` pages that are not bundled in that file, and it contains illustrative status/telemetry values.

Separate archived standalone runtime HTML files are not proof of the complete `39344af` source snapshot or its build dependencies. The full source archive and matching source tree must be imported and checksum-verified before creating a dedicated Living City build target. Preserve the existing FreeBuff site until the replacement passes real desktop/mobile browser smoke tests and verified rollback.

No production database migration, TGG Deploy host activation, DNS/TLS configuration, or FreeBuff publish has been performed by this PR. CI validates source and test contracts only.
