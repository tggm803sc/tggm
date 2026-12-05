# TGG Cloud

TGG Cloud is the TGG-owned application hosting and edge-services control plane. It is a distinct platform product, not a rebrand of Cloudflare and not a claim that TGG already owns a global edge network.

## Product goal

Give TGG projects one place to connect source repositories, configure builds, deploy releases, attach domains, manage runtime configuration, inspect health, and review deployment history. Start with provider adapters so TGG owns the workflow and data model while trusted infrastructure providers supply commodity global networking.

## Initial principles

- **TGG owns the control plane:** project registry, deployment records, build definitions, environment model, access policy, audit trail, and provider-neutral APIs.
- **Provider adapters are replaceable:** Cloudflare Pages is the first static-site target; additional adapters can be added without changing project workflows.
- **No secret pasted into chat:** credentials are entered only in the provider's secure authorization flow or a future TGG-managed secret vault. Never commit secrets.
- **Git is the source of truth:** deploy an explicit repository, branch, and commit SHA; retain immutable release records and rollback pointers.
- **Safe by default:** preview before production, least privilege, environment separation, explicit production promotion, and auditable changes.
- **Progressive ownership:** do not claim TGG provides global DNS, CDN, DDoS mitigation, or edge compute until TGG operates and verifies those services itself.

## First supported workflow

1. Connect a GitHub repository through GitHub's authorization screen.
2. Register a TGG Cloud project and select a repository branch.
3. Configure the build command, output directory, and environment.
4. Connect a hosting provider through its own secure authorization flow.
5. Create a preview deployment from a commit.
6. Run health checks and promote an approved build to production.
7. Attach a custom domain and verify DNS/TLS status.
8. Keep deployment history and provide rollback to a previous successful release.

## Initial target

TGG CUT STUDIO is the first reference application. Its current Vite build uses `npm run build` and outputs `dist/`. Keep its existing release branch and main branch protections intact; TGG Cloud work must not silently merge or redeploy the editor.

## Product layers

- **TGG Cloud Console:** project list, deployment activity, domains, environments, settings, usage, and audit events.
- **TGG Cloud Control API:** provider-neutral project, build, deploy, domain, and status operations.
- **TGG Build Service:** reproducible builds, artifact manifests, logs, and immutable artifacts.
- **TGG Deploy Orchestrator:** preview/production promotion, health checks, rollback, and deployment state machine.
- **TGG Edge Gateway (later):** routing, caching, TLS automation, WAF/rate limiting, and edge functions through owned or partner infrastructure.
- **TGG Storage (later):** object storage, static assets, and project artifacts behind a provider-neutral interface.

## Status

Foundation specification only. A working console, API, build runner, provider authorization, deployment, DNS, TLS, edge network, and production SLA are not yet certified. See [architecture](ARCHITECTURE.md), [provider contract](PROVIDER-CONTRACT.md), and [roadmap](ROADMAP.md).
