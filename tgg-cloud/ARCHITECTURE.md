# TGG Cloud architecture

## Boundary

TGG Cloud is a control plane and orchestration layer first. It coordinates external compute, static hosting, DNS, certificates, and storage through explicit adapters. A provider is responsible for the infrastructure it actually operates; TGG records provider identity and capability evidence per deployment.

## Logical architecture

```text
TGG OS / TGG Source / TGG Projects
              |
       TGG Cloud Console
              |
        TGG Cloud API
              |
   AuthN / AuthZ / Audit Log
              |
       Project Registry
              |
       Deploy Orchestrator
          /          \
   Build Service   Provider Adapter Registry
       |             |        |        |
  Build Artifact  Pages     DNS/TLS   Object Store
                  Adapter   Adapter    Adapter
       |
  Artifact Manifest + Checksums
```

## Core entities

- **Project:** stable TGG project ID, display name, repository binding, default branch, visibility, owner, and lifecycle state.
- **Environment:** preview, staging, or production; contains non-secret settings and references to secret names.
- **Build:** source repository, branch, immutable commit SHA, build image/runtime, command, output directory, dependency lockfile digest, and result.
- **Artifact:** immutable output manifest, file list, sizes, checksums, and build provenance.
- **Deployment:** artifact, target environment, provider adapter, provider deployment ID, URL, status, timestamps, health checks, and actor.
- **Domain:** hostname, target project/environment, DNS verification state, certificate state, and provider ownership.
- **Secret reference:** secret identifier and provider vault reference only; never secret values in Git, logs, or deployment manifests.
- **Audit event:** actor, action, resource, timestamp, outcome, and redacted metadata.

## Deployment state machine

`queued → building → artifact_ready → deploying → verifying → preview_ready`

Production promotion is a separate explicit transition:

`preview_ready → promotion_requested → deploying_production → verifying_production → live`

Any stage may become `failed` with a structured reason. Rollback creates a new deployment pointing at a previously verified immutable artifact; it does not mutate the old deployment record.

## Security model

- OAuth authorization and scoped provider permissions; no credentials in source files or chat.
- Separate preview and production environments and provider projects where feasible.
- Least-privilege service identities; rotate and revoke through the provider's authorization UI.
- Redact secrets from build output, error messages, and audit metadata.
- Validate repository, branch, commit, build command, output path, and artifact size before execution.
- Treat build scripts and repository contents as untrusted code; execute in isolated, ephemeral workers with CPU, memory, time, and network limits.
- Restrict production promotion and domain changes to authorized project roles.
- Sign or checksum artifacts and preserve build provenance.
- Verify DNS ownership and TLS issuance before declaring a domain live.
- Record audit events for authorization, configuration, deploy, promote, rollback, and domain changes.

## Initial deployment strategy

1. Cloudflare Pages adapter for static Vite applications.
2. GitHub integration for repository authorization and commit/PR metadata.
3. Build in the provider's Git integration initially; TGG-owned isolated build workers are a later phase.
4. Provider-neutral deployment records in TGG Projects.
5. TGG Cloud console displays provider status and links to provider details until TGG has its own verified telemetry.

## Explicit non-goals for the first release

- Operating a global anycast network or claiming independent CDN capacity.
- Promising DDoS protection, WAF coverage, or global DNS uptime that TGG does not operate.
- Arbitrary user workloads or long-running containers.
- Secret-value storage in GitHub files or browser local storage.
- Automatic production deployment without a configured approval policy.
