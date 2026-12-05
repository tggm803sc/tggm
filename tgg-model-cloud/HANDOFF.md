# TGG Model Cloud — handoff

## Boundary

TGG Model Cloud owns **models and inference**: the local model registry, runtime
adapters, the versioned inference gateway, Model Lab, durable model workflows and
health-gated model deployments.

It does **not** own hosting, DNS, TLS, release publishing or provider
orchestration. Those stay with TGG Cloud (`tgg-cloud/`), TGG Deploy, TGG
Projects, TGG Source, TGG CI and TGG CONNECT in the same monorepo. Do not add a
second project registry, deployment engine or provider directory here.

Placement in `tggm`: `tgg-model-cloud/` is a standalone service root. It is not
part of the `tgg-cloud/` console and must not be merged into its control plane
without an explicit architecture decision.

## Run and verify

```bash
cd tgg-model-cloud
npm ci
npm run typecheck
npm test
npm run build
npm audit --audit-level=high
npm start            # http://127.0.0.1:3004, bearer token required
npm run cli -- check # registry, runtimes, deployments, jobs, integrations
```

The first boot mints one admin token at `data/auth/bootstrap-token.txt` (0600).
It is never logged and never committed. `data/` is git-ignored.

## State that must survive a restart

| State | Location |
| --- | --- |
| Token hashes, roles, audit | `data/auth/`, `data/audit/` |
| Model metadata, datasets | `data/registry/` |
| Artifact blobs | `data/blobs/` (SHA-256 addressed) |
| Deployments | `data/deployments/<environment>.json` |
| Jobs and logs | `data/jobs/` |
| Ed25519 signing key | `data/integrations/` |

`tests/persistence.test.ts` starts a real server, promotes a model, issues a
token, closes the listener, creates a fresh `AppContext` over the same data
directory, and proves the token and active deployment still work over HTTP.

## Source map

- `src/registry/` — models, versions, datasets, checksums, discovery/import.
- `src/runtimes/` — Ollama, llama.cpp, built-in embedding/classifier, opt-in
  external providers. Every adapter reports availability honestly.
- `src/gateway/` — `/v1` envelopes, routing, inventory, audit, unified `/v1/infer`.
- `src/client/` — Universal AI Bridge client used by the other TGG systems.
- `src/jobs/` — durable resumable jobs and five workflows.
- `src/deployment/` — health probes, candidate/active semantics, rollback.
- `src/integrations/` — nine signed integration contracts, including the Digital Production and Concept Designer Supervisors.
- `src/security/` — token auth, roles, audit, secret scanning/redaction.
- `web/` — Model Lab SPA (Android-first responsive).

## Next phase (ChatGPT)

Work in `tgg-model-cloud/`; branch from `feat/tgg-model-cloud` only after reading
`tgg-cloud/ARCHITECTURE.md` and the existing service boundaries.

1. ~~**Universal AI Bridge**~~ — done: `POST /v1/infer`, `GET /v1/infer/capabilities`
   and `src/client/bridge.ts` (`createModelCloudClient`). The client holds no
   model list; `selectModel()` reads service readiness and returns `null` when
   nothing can serve the capability. Consumers import this instead of building
   their own registry.
2. **TGG Model Cloud integrations** — consume the existing signed contracts
   (`/v1/integrations`, `/v1/integrations/:app/handshake`, `/v1/public-key`);
   do not invent a parallel contract format.
3. **TGG World / Graphics Studio / VFX Supervisor / Sound Studio / TGG OS /
   TGG CONNECT / Digital Production Supervisor / Concept Designer Supervisor** — each integrates through its contract and declares which
   capabilities it actually has locally. Keep unavailable capabilities
   `awaiting-infrastructure`.
4. **Real text runtime** — install Ollama or llama.cpp on the host, register a
   version with `runtimeHint` and optional `runtimeModel`, then promote. Text
   generation without a runtime must stay `503 awaiting_infrastructure`.
5. **Real image/audio adapters** — add runtime modules beside `src/runtimes/`
   with the same `RuntimeDescriptor` honesty. No hosted provider is enabled by
   default; enablement requires `providers.json` plus an env-held key.
6. **Persistent production deployment and recovery** — TGG Cloud/TGG Deploy own
   hosting. Model Cloud only needs durable state and restart recovery, which
   the persistence test covers.

## Non-negotiables

- No fabricated inference. `simulated` output requires
  `TGG_ENABLE_SIMULATED=1` and is always labelled.
- No model weight downloads and no hidden external calls.
- No credentials, bootstrap tokens or private keys in Git, logs, browser
  storage or chat. Use environment variables or an approved vault.
- Do not modify unrelated TGG systems. `main` is the shared source of truth;
  changes arrive by reviewed branch.
