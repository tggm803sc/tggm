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


## Living City source intake audit
A Library copy named `tgg_world_living_city_game_portal_launcher.html` is available as a visual design reference. It is a launcher/marketing mockup, not the full game source: it links to separate `world.html`, `hub.html`, `builder.html`, `forge.html`, and `graphics.html` pages that are not bundled in that file, and it contains illustrative status/telemetry values. Do not publish it as the complete Living City application or represent those metrics as live.

Separate archived standalone runtime HTML files also exist, but they are not proof of the complete `39344af` source snapshot or its build dependencies. The full source archive and its matching source tree must be supplied/imported and checksum-verified before a Living City build target is added. Preserve the existing live site until the replacement has passed real desktop/mobile browser smoke tests and a verified rollback is available.

## CI verification
Latest branch head: `b8cc6308f918bf2fc906e4ad2f94192feeb4c8c2`.
Verified GitHub Actions:
- Prisma client generation and `prisma validate`: PASS
- TypeScript check: PASS
- TGG App unit tests: 22 passed, 0 failed
- Next.js production build: PASS
- TGG Deploy control-plane checks: PASS
- Container and public-routing configuration checks: PASS

These are source/CI checks only. They do not prove that the production database migration has been applied, that a TGG Deploy host is online, or that the FreeBuff target has changed.
