# TGG Cloud delivery roadmap

Percent complete is not assigned until each phase has testable acceptance evidence.

## Phase 0 — Product and architecture foundation

- [x] Define product boundary and honest infrastructure ownership.
- [x] Map existing TGG Source, TGG Projects, TGG Deploy, TGG CI, TGG CONNECT, and provider directory responsibilities.
- [x] Define core cloud-specific records and deployment state machine.
- [x] Define provider adapter contract and security baseline.
- [x] Select Cloudflare Pages as first external static-hosting adapter target.
- [ ] Add architecture decision records for identity, artifact references, and audit retention.

## Phase 1 — TGG Cloud console and service integration

- [x] Android-responsive Next.js console shell at `tgg-app/src/app/cloud/page.tsx`.
- [x] TGG App home page entry at `/cloud`.
- [x] Server-side, no-store health probes for TGG Source, TGG Projects, TGG Deploy, and TGG CONNECT; unreachable services are shown as unreachable.
- [ ] Read canonical project data from TGG Projects; do not duplicate its registry.
- [ ] Read native release/deployment status from TGG Deploy.
- [ ] Show live source branch, immutable commit, build configuration, and environments.
- [ ] Add verified provider attribution and connection status.
- [ ] Show deploy history, health checks, and audit events from their owning services.
- [ ] Unit tests, permission checks, and accessibility tests.

## Phase 2 — Cloudflare Pages adapter

- [ ] GitHub repository authorization without asking users to paste tokens.
- [ ] Cloudflare connection through provider-owned secure authorization.
- [ ] Validate a test Pages project and its least-privilege scopes.
- [ ] Trigger a preview deployment and capture provider deployment ID and URL.
- [ ] Verify build result, deployed asset response, and health checks.
- [ ] Configure custom domain and verify DNS/TLS state.
- [ ] TGG CUT STUDIO preview deployment; production only after explicit user promotion.

## Phase 3 — Unified release and artifact operations

- [ ] Connect external provider deployment records to TGG Projects events.
- [ ] Reuse TGG Deploy's immutable artifact/checksum and rollback model where applicable.
- [ ] Add reproducible, isolated build workers only for workloads not safely handled by provider Git builds.
- [ ] Build log streaming with secret redaction.
- [ ] Build quotas, cancellation, timeouts, and resource limits.
- [ ] Cross-provider release view with immutable source and artifact provenance.

## Phase 4 — Production operations

- [ ] Explicit promotion policy and approval records using TGG CI gates.
- [ ] Health checks and deployment verification.
- [ ] One-click rollback routed to the correct owning deployment engine.
- [ ] Domain inventory, TLS expiry monitoring, and audit history.
- [ ] Usage and cost visibility with provider attribution.

## Phase 5 — TGG Edge services

- [ ] Provider-neutral DNS and domain API.
- [ ] Cache rules and purge orchestration.
- [ ] WAF and rate-limit policy management through supported providers.
- [ ] Edge functions through provider adapters.
- [ ] Object storage and static asset delivery.
- [ ] Independent edge network only if TGG later has the infrastructure, operations, and capacity to support it.

## Current verified status

The foundation and first console shell are merged into `main` (PR #179, merge commit `728526b419ff3b71ea01b72e6f0723390aba4044`). The console performs server-side, no-store, read-only health probes for TGG Source (`/health`), TGG Projects (`/health`), TGG Deploy (`/v1/health`), and TGG CONNECT (`/health`). A healthy response proves reachability only; project records, deployment history, provider authorization, and external hosting are not yet integrated.

The latest feature-branch verification completed successfully:
- TGG App Check: passed.
- TGG Framework Build Automation: all five jobs passed.
- TGG FLOW Regression: passed.

No Cloudflare authorization, Pages deployment, DNS/TLS automation, or production activation is claimed. TGG CUT STUDIO and its FreeBuff deployment were not changed.
