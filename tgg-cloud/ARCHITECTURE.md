# TGG Cloud architecture

## Boundary

TGG Cloud is the user-facing control plane and provider orchestration layer. It must compose existing TGG services rather than duplicate them. External providers supply infrastructure that TGG does not yet operate; each deployment records who actually provides hosting, DNS, TLS, and edge capacity.

## Existing TGG service ownership

- **TGG Source:** canonical source/repository host.
- **TGG Projects:** project registry, checkpoints, assets, and event ledger.
- **TGG Deploy:** native self-hosted artifact publishing, SHA-256 verification, atomic release activation, rollback, multi-project routing, and configured build runner.
- **TGG CI:** canonical checks and certification gates.
- **TGG CONNECT:** approved provider and Git integration bridge.
- **TGG Providers:** current provider discovery/health directory; process-local discovery is not a durable control plane.
- **TGG Cloud:** unified console, deployment/provider policy, external hosting adapters, domain/edge service orchestration, and cross-service status view.

## Logical architecture

```text
TGG OS / TGG Source / TGG Projects
              |
       TGG Cloud Console
              |
        TGG Cloud API
              |
    AuthN / AuthZ / Audit
              |
       TGG Projects Registry
              |
      TGG Cloud Orchestrator
          /           \
 TGG Deploy API    Provider Adapter Registry
       |              |            |
 Native hosting   Pages adapter  DNS/TLS adapter
       |              |
 Release store   External edge/hosting
       |
 Immutable artifact + SHA-256
```

## Core entities

TGG Cloud should store only the cloud-specific extension records and refer to canonical TGG Projects IDs. Do not introduce a competing global project registry.

- **Cloud project binding:** TGG Projects ID, repository binding, provider preference, and lifecycle state.
- **Environment binding:** preview, staging, or production; non-secret settings and secret references.
- **Build record:** repository, branch, immutable commit SHA, build runtime, command, output directory, lockfile digest, and result. Reuse TGG Deploy build evidence where applicable.
- **Artifact reference:** immutable manifest, file list, sizes, checksums, provenance, and the owning artifact store.
- **Deployment record:** artifact, target environment, deployment engine/provider, provider deployment ID, URL, status, health checks, and actor.
- **Domain binding:** hostname, TGG project/environment, DNS verification, certificate state, and provider owner.
- **Secret reference:** secret identifier and secure provider/vault reference only; never secret values in Git, logs, browser storage, or deployment manifests.
- **Audit event:** actor, action, resource, timestamp, outcome, and redacted metadata. Reuse TGG Projects events or the approved audit store rather than creating a parallel task ledger.

## Deployment state machine

`queued → building → artifact_ready → deploying → verifying → preview_ready`

Production promotion is a separate explicit transition:

`preview_ready → promotion_requested → deploying_production → verifying_production → live`

Any stage may become `failed` with a structured reason. The deployment engine that owns the release performs rollback; TGG Cloud records the new rollback deployment and evidence. Never mutate historical deployment records to make a rollback appear as the original release.

## Security model

- OAuth/provider authorization through secure provider-owned flows and TGG CONNECT; no credentials in source files or chat.
- Separate preview and production environments and provider projects where feasible.
- Least-privilege service identities; rotate and revoke through provider authorization UI.
- Redact secrets from build output, errors, and audit metadata.
- Validate repository, branch, commit, build command, output path, and artifact size before execution.
- Treat build scripts and repository contents as untrusted code; execute only in isolated, ephemeral workers with CPU, memory, time, and network limits.
- Restrict production promotion and domain changes to authorized project roles.
- Preserve artifact checksums and build provenance.
- Verify DNS ownership and TLS issuance before declaring a domain live.
- Record authorization, configuration, deploy, promote, rollback, and domain changes in the canonical audit/event system.

## Initial deployment strategy

1. Reuse TGG Deploy for native/self-hosted hosting and its verified rollback model.
2. Add Cloudflare Pages as an external static-site adapter for TGG CUT STUDIO and other browser apps.
3. Use GitHub authorization for repository metadata and commit/PR events; do not request pasted tokens.
4. Reuse TGG Projects for project identity and checkpoints.
5. Use TGG CI as the promotion gate.
6. Use TGG CONNECT for provider integration and secret-safe authorization.
7. Show provider attribution and link to provider logs until TGG has its own independently verified telemetry. The current `/cloud` page performs read-only server-side health probes for TGG Source (`/health`), TGG Projects (`/health`), TGG Deploy (`/v1/health`), and TGG CONNECT (`/health`); these prove reachability only and do not imply project-data access or deployment authorization.

## Explicit non-goals for the first release

- Replacing TGG Deploy, TGG Projects, TGG Source, or TGG CONNECT.
- Operating a global anycast network or claiming independent CDN capacity.
- Promising DDoS protection, WAF coverage, or global DNS uptime that TGG does not operate.
- Arbitrary user workloads or long-running containers.
- Secret-value storage in GitHub files or browser local storage.
- Automatic production deployment without a configured approval policy.
