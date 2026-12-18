# TGG Cloud delivery roadmap

Percent complete is not assigned until each phase has testable acceptance evidence.

## Phase 0 — Product and architecture foundation

- [x] Define product boundary and honest infrastructure ownership.
- [x] Map existing TGG Source, TGG Projects, TGG Deploy, TGG CI, TGG CONNECT, and provider directory responsibilities.
- [x] Define core cloud-specific records and deployment state machine.
- [x] Define provider adapter contract and security baseline.
- [x] Select Cloudflare Pages as first external static-hosting adapter target.
- [x] Add architecture decision records for identity, artifact references, and audit retention.

## Phase 1 — TGG Cloud console and service integration

- [x] Android-responsive Next.js console shell at `tgg-app/src/app/cloud/page.tsx`.
- [x] TGG App home page entry at `/cloud`.
- [x] Server-side, no-store health probes for TGG Source, TGG Projects, TGG Deploy, and TGG CONNECT; unreachable services are shown as unreachable.
- [x] Add server-side read-only integration for canonical project records from TGG Projects; no duplicate registry.
- [x] Add server-side read-only integration for TGG Deploy project inventory, current release metadata, and release counts.
- [ ] Show live source branch, immutable commit, build configuration, and environments.
- [ ] Add verified provider attribution and connection status.
- [x] Show recent TGG Projects events and latest Save Everything manifest metadata; show native current release metadata from TGG Deploy.\n- [ ] Add detailed per-release history and native deploy audit-journal retrieval.
- [ ] Unit tests, permission checks, and accessibility tests.\n- [ ] Keep raw Projects/Deploy APIs private; add scoped read authorization and negative auth tests before any public multi-tenant release.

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

The foundation and first console shell are merged into `main` (PR #179, merge commit `728526b419ff3b71ea01b72e6f0723390aba4044`). A follow-up feature branch adds server-side, no-store read integrations for the canonical TGG Projects registry, recent project events, latest Save Everything manifest metadata, and TGG Deploy's deployed-project inventory/current-release metadata. These additions are not merged or CI-verified yet. The current implementation still requires the service URLs to be reachable from the Next.js server runtime; default loopback URLs do not reach separately hosted services.

The latest feature-branch verification completed successfully:
- TGG App Check: passed.
- TGG Framework Build Automation: all five jobs passed.
- TGG FLOW Regression: passed.

No Cloudflare authorization, Pages deployment, DNS/TLS automation, or production activation is claimed. TGG CUT STUDIO and its FreeBuff deployment were not changed.
\n\n## Follow-up integration candidate\n\nBranch: `feat/tgg-cloud-live-readonly-integration`. The console now has implementation changes for canonical project cards, native deploy inventory, recent event history, and latest save-manifest metadata. Pending: run the app typecheck/build and regression checks, add focused service-response tests, add detailed release-history/audit-journal reads, verify service URLs in the actual hosting topology, and enforce private service networking/scoped read authorization before public multi-tenant exposure. No Cloudflare connection or preview deployment is claimed.\n