# TGG Website Builder — v0.2 persistence foundation

The builder's authenticated project API uses the existing Steam-verified httpOnly `tgg_player_id` session. Owner identity is always derived server-side; no owner ID is accepted from the browser.

- `GET/POST /api/websites`: list and create projects.
- `GET/PUT /api/websites/:projectId`: load and revision-checked save.
- Every create/save writes an immutable `TggWebsiteRevision` snapshot.
- Project reads and writes are scoped to the authenticated owner.
- Documents are bounded (512 KiB, 80 sections), with safe slugs, strict section types, bounded text, and hex colors.
- Stale revisions return HTTP 409 instead of silently overwriting another edit.
- JSON export and local browser save remain available as offline backup.

## Deployment boundary
TGG Native Deploy remains the authoritative immutable-release and rollback engine. Do not register Living City against the existing `tgg-world` artifact path: that is a different browser game project. The real Living City source snapshot must be imported and inspected before adding a dedicated allowlisted build target. No production database migration, host deployment, DNS/TLS, or FreeBuff publish has been performed by this PR.
