# TGG Cloud architecture decisions

These decisions establish the first safe integration boundary. They do not imply that external provider authorization or production hosting is active.

## ADR-001 — Identity and authorization

**Status:** Accepted for the first integration phase.

- TGG Projects remains the canonical owner of project IDs, registry records, checkpoints, assets, and project events.
- TGG Deploy remains the canonical owner of native release records, active-release pointers, artifact digests, and rollback operations.
- TGG Cloud is a read-oriented control plane at this stage. It may aggregate data, but it must not mint competing project IDs or rewrite service-owned release history.
- Browser code must never receive service bearer tokens, Cloudflare credentials, GitHub credentials, or internal service URLs containing credentials.
- Service-to-service authorization must use scoped identities and secret references managed by the owning service / TGG CONNECT. A health endpoint is not an authorization proof.
- Mutating operations (deploy, rollback, domain changes, production promotion) remain disabled until the service identity, role checks, audit path, and explicit approval gate are tested end to end.

## ADR-002 — Artifact identity and provenance

**Status:** Accepted.

- A native TGG Deploy release is identified by its immutable `releaseId` and `artifactSha256`; the release record also supplies project, file count, byte count, creation time, and prior release identity.
- An external provider deployment must retain its provider ID and provider URL while also recording the canonical TGG project ID, immutable source commit, build configuration, artifact identity when available, target environment, and provider attribution.
- Provider deployments must not be represented as TGG Native Deploy releases. The engine/provider owner is explicit on every deployment.
- Reuse TGG Deploy's SHA-256 verification for native artifacts. For provider-managed builds, retain provider build/deployment IDs and source commit evidence; do not claim an artifact digest unless the provider exposes a verifiable artifact.
- Preview and production are distinct environments. Production promotion creates a new auditable transition; it does not mutate preview history.

## ADR-003 — Audit and event retention

**Status:** Accepted for the first release.

- TGG Projects is the canonical project event ledger. TGG Cloud reads and displays relevant events; it does not create a second general-purpose event ledger.
- TGG Deploy's per-project journal remains the native release/rollback audit authority. Cloud views may summarize it but cannot replace it.
- Provider-side logs remain provider-owned. TGG Cloud stores provider identifiers, links, status snapshots, and redacted evidence needed to correlate a deployment.
- Audit metadata must include actor, action, resource, timestamp, outcome, and redacted metadata where the owning service supports those fields.
- Retention duration, export, and deletion policy must be configured and documented before production use. No arbitrary retention period is assumed by this ADR.
- Secret values, bearer tokens, OAuth codes, and credential material must never be written to project events or build logs.


## Required pre-production security gate

The current TGG Projects implementation serves read endpoints such as `/v1/projects`, `/v1/dashboard`, `/v1/events`, and `/v1/save-manifests/latest` without bearer authorization. The current TGG Deploy runtime also exposes read-only inventory endpoints without bearer authorization; its mutating endpoints have a separate token check.

Therefore:
- These service ports must remain private and reachable only through a trusted private network or authenticated service gateway.
- Do not expose the raw TGG Projects or TGG Deploy ports directly to the public internet.
- Before any public multi-tenant TGG Cloud release, add scoped read authorization at the service boundary and negative tests for missing, invalid, expired, and out-of-scope identities.
- The Next.js server-side fetch is not itself an authorization boundary. Network isolation and service identity must be verified independently.
- Cloudflare authorization must be handled through an official secure authorization flow; no API token is to be pasted into chat or committed to the repository.

## Implementation notes

The Cloud console currently uses server-side, no-store read requests for:
- TGG Projects: `/v1/projects`, `/v1/events`, and `/v1/save-manifests/latest`.
- TGG Deploy: `/v1/projects` (which reports current native release metadata and release counts).

The requests are environment-configurable through `TGG_PROJECTS_URL` and `TGG_DEPLOY_URL`. The default loopback URLs work only when those services are reachable from the Next.js server runtime. A successful response proves that the read API responded; it does not prove deployment write authorization or Cloudflare connectivity.
