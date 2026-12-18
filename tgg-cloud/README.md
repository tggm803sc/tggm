# TGG Cloud

TGG Cloud is the TGG-owned hosting, deployment, and edge-services control plane. It is a distinct platform product, not a rebrand of Cloudflare and not a claim that TGG already owns a global edge network.

## Build on what TGG already owns

TGG already has **TGG Native Deploy** in `tgg-deploy/`: immutable filesystem releases, SHA-256 verification, atomic activation, rollback verification, multi-project hosting, a build runner, backup/restore, and a local HTTP runtime. TGG also has TGG Source, TGG Projects, TGG CI, TGG CONNECT, and a provider directory.

**TGG Cloud must extend and unify these systems, not replace them with duplicate project registries, deploy engines, secret stores, or task ledgers.**

## Product goal

Give TGG projects one place to connect source repositories, configure builds, deploy releases, attach domains, manage environments, inspect health, and review deployment history. TGG owns the workflow and data model while trusted infrastructure providers initially supply global DNS, CDN, TLS, and edge capacity.

## Initial principles

- **TGG owns the control plane:** console, project workflows, deployment records, policy, audit trail, and provider-neutral APIs.
- **Reuse native infrastructure:** TGG Deploy remains the local/self-hosted deployment and rollback engine; TGG Projects remains the registry/checkpoint ledger; TGG Source remains the canonical code host; TGG CI remains the certification gate; TGG CONNECT remains the approved integration bridge.
- **Provider adapters are replaceable:** Cloudflare is the first external edge/static-hosting adapter; additional providers can be added without changing project workflows.
- **No secret pasted into chat:** credentials are entered only through secure provider authorization or a future TGG-managed vault. Never commit secrets.
- **Git is the source of truth:** bind deployments to an explicit repository, branch, and commit SHA; retain immutable release records and rollback pointers.
- **Safe by default:** preview before production, least privilege, environment separation, explicit production promotion, and auditable changes.
- **Progressive ownership:** do not claim TGG provides global DNS, CDN, DDoS mitigation, or edge compute until TGG operates and verifies those services itself.

## First supported workflow

1. Connect a GitHub repository through its authorization screen.
2. Register or select a TGG Projects project; do not create a second project registry.
3. Bind source branch, build command, output directory, and environment.
4. Choose TGG Native Deploy for self-hosted releases or Cloudflare Pages for external static hosting.
5. Create a preview deployment from an immutable commit.
6. Run build, HTTP, and health checks.
7. Promote an approved preview to production or roll back through the owning deployment engine.
8. Attach a custom domain and verify DNS/TLS state with the responsible provider.

## First reference app

TGG CUT STUDIO is the first external static-hosting reference app. Its Vite build uses `npm run build` and outputs `dist/`. Its existing release branch and main protections remain intact. TGG Cloud work must not silently merge or redeploy it.

## Product layers

- **TGG Cloud Console:** Android-first project overview, deploy activity, domains, environments, usage, and audit views.
- **TGG Cloud Control API:** provider-neutral workflows that call existing TGG services and explicit provider adapters.
- **TGG Deploy integration:** extend the existing native runtime for cloud-facing deployment records and promotion orchestration; do not create a competing deploy engine.
- **Provider adapters:** Cloudflare Pages first, then DNS/TLS, object storage, and other supported services.
- **TGG Edge Gateway (later):** routing, caching, WAF/rate limits, and edge functions through owned or partner infrastructure.

## Status

The main branch contains the foundation specification and an Android-responsive Next.js console at `/cloud`, linked from the TGG App home page. The console performs server-side, no-store health probes and read-only inventory reads from TGG Projects and TGG Deploy. The TGG Projects `/v1/projects` registry and TGG Deploy `/v1/projects` inventory require their service bearer tokens; configure `TGG_PROJECTS_INTERNAL_TOKEN` in both the Projects service and the trusted Next.js server runtime, and configure `TGG_DEPLOY_TOKEN` in the Deploy service and Next.js server runtime. `TGG_PROJECTS_URL` and `TGG_DEPLOY_URL` must resolve from the Next.js server network. These tokens are server-only and must never be exposed through `NEXT_PUBLIC_*`, browser storage, or client responses. TGG Projects and Deploy health endpoints remain unauthenticated for container health checks. Keep raw service endpoints on private networking; the Cloud console is not a substitute for a network boundary. No Cloudflare adapter, external deployment, DNS/TLS automation, or independent edge network is certified. See [architecture](ARCHITECTURE.md), [provider contract](PROVIDER-CONTRACT.md), and [roadmap](ROADMAP.md).
