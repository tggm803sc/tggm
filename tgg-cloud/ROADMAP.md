# TGG Cloud delivery roadmap

Percent complete is not assigned until each phase has testable acceptance evidence.

## Phase 0 — Product and architecture foundation

- [x] Define product boundary and honest infrastructure ownership.
- [x] Define core entities and deployment state machine.
- [x] Define provider adapter contract.
- [x] Define security baseline and initial Cloudflare Pages target.
- [ ] Review the foundation against existing TGG Source and TGG Projects APIs.
- [ ] Add architecture decision records for identity, artifact storage, and audit retention.

## Phase 1 — Console and project registry

- [ ] Responsive Android-first TGG Cloud console shell.
- [ ] Project registry with repository, branch, build command, and output directory.
- [ ] Preview/staging/production environment model.
- [ ] Deployment history, status, and immutable commit references.
- [ ] Role and permission model.
- [ ] Unit tests and accessibility checks.

## Phase 2 — GitHub and Cloudflare Pages integration

- [ ] GitHub authorization flow without asking users to paste tokens.
- [ ] Cloudflare authorization flow through provider-owned secure UI.
- [ ] Create and validate a Pages project for a test app.
- [ ] Trigger preview deployment and capture provider deployment ID and URL.
- [ ] Verify build result, deployed asset response, and health checks.
- [ ] Configure custom domain and verify DNS/TLS state.
- [ ] TGG CUT STUDIO preview deployment; production only after explicit user promotion.

## Phase 3 — TGG-owned build and artifact pipeline

- [ ] Isolated ephemeral build workers.
- [ ] Reproducible build image and pinned toolchain.
- [ ] Artifact manifest, checksums, provenance, and retention policy.
- [ ] Build log streaming with secret redaction.
- [ ] Build quotas, cancellation, timeout, and resource limits.

## Phase 4 — Production operations

- [ ] Explicit promotion policy and approval records.
- [ ] Health checks and deployment verification.
- [ ] One-click rollback by immutable artifact.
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

Only the Phase 0 documentation files in this directory are committed on the feature branch. No console, API, OAuth flow, build worker, provider adapter implementation, deployment, DNS, TLS, or edge network has been built or verified yet.
