# TGG Model Cloud

Local-first model control plane for the TGG suite: a checksum-addressed model registry, a versioned inference gateway, the Model Lab, durable workflows, health-gated deployments and signed integration contracts.

**No hosted inference keys are required and none are shipped.** Text generation is served only by a local runtime that actually exists on the host (Ollama or a managed `llama-server`). Embeddings and classification are served by real, deterministic local implementations. When nothing can serve a capability, the API returns `503 awaiting_infrastructure` with remediation — it never fabricates output.

![TGG Model Cloud](docs/screenshot-desktop.png)

## Quick start

```bash
npm install
npm run dev          # http://127.0.0.1:3004
```

On first boot the server writes a one-time admin token to `data/auth/bootstrap-token.txt` (mode `0600`) and logs it once. Paste it into the Model Lab login screen. Rotate it from **Security** once you are in.

```bash
npm run typecheck    # tsc, src + tests
npm test             # 35 tests: registry, runtimes, HTTP, unified inference, jobs, deployments, integrations, security, restart persistence
npm run build        # emit dist/
npm run cli -- check # models, runtimes, deployments, jobs, integration counts
```

Environment:

| Variable | Default | Purpose |
| --- | --- | --- |
| `TGG_PORT` / `PORT` | `3004` | HTTP port |
| `TGG_HOST` | `0.0.0.0` | Bind address |
| `TGG_DATA_DIR` | `./data` | Registry, jobs, deployments, audit, auth |
| `TGG_MODEL_DIRS` | `data/local-models` | Where local artifacts may be discovered/adopted (path-delimited) |
| `TGG_OLLAMA_URL` | `http://127.0.0.1:11434` | Probed, never assumed |
| `TGG_LLAMACPP_BIN` | unset | Absolute `llama-server` path; otherwise searched on `PATH` |
| `TGG_ENABLE_SIMULATED` | `0` | Explicitly allows the labelled simulation adapter |
| `TGG_AUTH_REQUIRED` | `1` | Set `0` only for an isolated local demo |
| `TGG_MAX_UPLOAD_BYTES` | 2 GiB | Hard cap for one artifact |
| `TGG_PROVIDER_CONFIG` | `data/providers.json` | Opt-in external providers (empty by default) |

## Honest runtime states

Every runtime is probed on each request (5s cache) and reports one of:

- **available** — the capability is genuinely servable now.
- **awaiting-infrastructure** — binary/endpoint/model is missing, with install steps returned to the UI.
- **disabled** — an external provider exists but is not enabled or has no key.
- **error** — reachable but unhealthy.

Current adapters:

| Adapter | Capabilities | Requires |
| --- | --- | --- |
| `builtin-embedding` | `text.embed` | Nothing. 256-dim hashed lexical embedding (real arithmetic, explicitly not neural). |
| `builtin-classifier` | `text.classify` | A registered dataset with `text` + `label` columns; trains locally. |
| `ollama` | `text.generate`, `text.embed` | `ollama serve` reachable at `TGG_OLLAMA_URL` + a pulled model. |
| `llamacpp` | `text.generate` | `llama-server` on PATH (or `TGG_LLAMACPP_BIN`) + a registered GGUF artifact. |
| `external:*` | per config | Explicit `providers.json` entry, `enabled: true`, key in the named env var. |
| `echo-simulated` | `text.generate` | `TGG_ENABLE_SIMULATED=1`. Output starts with `[SIMULATED]`. |
| image / audio | — | No local runtime is bundled; endpoints answer `503 awaiting_infrastructure`. |

Nothing downloads weights. Discovery scans configured directories and adoption is an explicit action.

## Registry

- Content-addressed blobs (`data/blobs/sha256-<digest>`), immutable versions, streaming SHA-256 computed during ingest.
- Version metadata: format, size, digest, runtime hint + runtime model tag, status (`verified`, `corrupt`, `missing`), metrics.
- Re-verification streams the blob and compares digest and size.
- Datasets are validated JSONL/CSV, deduplicated and content-addressed.
- Deleting a model or version is refused while an environment still references it; unreferenced blobs are garbage-collected.

## Gateway (API v1)

All `/v1` routes require a bearer token unless `TGG_AUTH_REQUIRED=0`. Roles: `viewer` (read), `operator` (registry writes, inference, jobs, deployments), `admin` (deletion, tokens, audit, security).

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/healthz`, `/v1/meta` | Public |
| `POST` | `/v1/auth/login` | `{token}` → principal; rate-limited failures |
| `GET/POST` | `/v1/registry/models` | Inventory includes per-version runtime readiness |
| `PUT` | `/v1/registry/models/:id/versions/:version?filename=…&runtimeHint=…&runtimeModel=…` | Raw streaming upload |
| `POST` | `/v1/registry/models/:id/versions/import` | Adopt a local file inside `TGG_MODEL_DIRS` |
| `POST` | `/v1/registry/models/:id/versions/:version/verify` | Recompute checksum |
| `GET` | `/v1/registry/models/:id/versions/:version/download` | Authenticated streaming download |
| `GET` | `/v1/registry/discover` | Read-only scan of local model directories |
| `GET/POST` | `/v1/registry/datasets` | JSONL/CSV, validated |
| `GET` | `/v1/registry/datasets/:id/download` | Authenticated streaming download |
| `GET` | `/v1/runtimes` | Probe descriptors; `?probe=1` forces |
| `POST` | `/v1/text/generate`, `/v1/embeddings`, `/v1/classify` | Capability gateway envelopes |
| `POST` | `/v1/infer` | One capability contract: `{capability, model?, input}`; same envelopes |
| `GET` | `/v1/infer/capabilities` | Per-capability readiness and ready model refs |
| `POST` | `/v1/images/generate`, `/v1/audio/transcribe`, `/v1/audio/synthesize` | `503 awaiting_infrastructure` |
| `POST` | `/v1/eval` | Deterministic local evaluation |
| `GET/POST` | `/v1/jobs` | Durable workflows; logs at `/v1/jobs/:id/logs` |
| `POST` | `/v1/deployments/:env/promote`, `/rollback`, `GET …/health` | `lab`, `staging`, `production` |
| `GET` | `/v1/integrations` | Contracts + availability |
| `POST` | `/v1/integrations/:app/handshake` | Ed25519-signed handshake |
| `GET` | `/v1/audit`, `/v1/security`, `/v1/logs` | Admin |
| `POST` | `/v1/security/scan` | Credential-pattern scan, values never returned |

Inference envelopes carry `adapter`, `simulated`, `latencyMs`, `model`, `runtimeModel` and the output. `simulated: false` means a real local runtime produced it.

## Universal AI Bridge

`src/client/bridge.ts` is the thin consumer contract. It keeps no model list of
its own, so there is never a second registry to drift.

```ts
import { createModelCloudClient } from "tgg-model-cloud/client";

const client = createModelCloudClient({ baseUrl: "http://127.0.0.1:3004", token });
const model = await client.selectModel("text.embed"); // first version the service reports ready
const { output } = await client.embed("the vault is sealed", { model });

// Refuses honestly instead of inventing a backend.
await client.generateText("hello"); // throws ModelCloudError code=awaiting_infrastructure
```

`capabilities()` returns the service's real readiness per capability, `selectModel()`
returns `null` when nothing can serve the capability, and `ModelCloudError` carries the
server `code`, `status`, `details.remediation` and `requestId`. The client is
dependency-free and uses the platform `fetch`, so it runs in Node, Workers and the browser.

## Durable workflows

`registry.verify`, `registry.import`, `model.evaluate`, `model.compare`, `deploy.promote`.

Each job persists every step result to `data/jobs/<id>.json` and appends a JSONL log. On boot, a job left `running` is marked `interrupted`, its in-flight step is reset, and it resumes from the first incomplete step (completed steps are not re-executed). The tests exercise exactly this crash-recovery path.

Evaluation uses a deterministic 80/20 split at 20+ rows; smaller datasets are reported as `train-on-all` rather than dressed up as a benchmark.

## Deployments

Promotion runs a health gate:

1. artifact present in the registry,
2. SHA-256 re-verifies,
3. a local runtime can serve that version,
4. an inference smoke test for the built-in adapters.

Passing promotes the version to `active` and stores the previous one for rollback. Failing records the attempt as `candidate` with status `pending-infrastructure` (or `failed` for a corrupt artifact) and **leaves the healthy active version in place**. A health check never promotes a candidate by itself.

## Integration contracts

Signed Ed25519 handshakes for TGG World, Graphics Studio, VFX Supervisor, Sound Studio, TGG OS, CONNECT and AUTOPILOT. Each payload contains the contract, per-capability readiness and a public key (`GET /v1/integrations/public-key`), so a consumer can verify offline. Readiness is computed from real runtimes, not promises: for example TGG World is `partial` until a text runtime exists, while `text.embed` and `text.classify` are ready today.

## Security

- Bearer tokens are high-entropy, hashed with a server pepper, stored `0600`; values are shown once.
- The last admin token cannot be revoked.
- Append-only JSONL audit log for every mutation, denial and inference call; metadata is redacted.
- Uploads and downloads are streamed with hard size caps, path containment and authenticated access.
- Static responses set CSP, `nosniff` and no-referrer; the UI keeps the token in `localStorage` and sends it as a header (no cookies).
- Secret scanning finds credential shapes without returning the matched value.

## What is intentionally not implemented

- No bundled neural weights, downloads, telemetry, or hidden inference calls.
- No neural image or audio runtime: those contracts stay `awaiting-infrastructure`.
- No multi-tenant accounts: this is a single-operator control plane with role-scoped tokens.
- The built-in classifier and embedder are lexical methods; they are labelled as such everywhere.

## Layout

```
src/
  app.ts             composition root + dashboard snapshot
  server.ts          HTTP server, auth gate, static UI, graceful shutdown
  http/              router, JSON/upload IO, API routes
  registry/          file-backed content-addressed registry + datasets
  runtimes/          ollama, llama.cpp, built-in embedding/classifier, opt-in providers
  gateway/           versioned capability gateway + envelopes, unified /v1/infer
  client/            Universal AI Bridge client (fetch-only, no second registry)
  jobs/              durable job service, workflows, evaluation
  deployment/        health-gated promote/rollback
  integrations/      contracts + Ed25519 signing
  security/          tokens, audit, redaction
web/                 Model Lab UI (no build step, no framework)
tests/               node:test suites
```


The signed integration registry includes `film-production-supervisor`, `concept-designer-supervisor`, `game-production-supervisor` and `game-concept-designer-supervisor`. All require text generation and embeddings; production classification is optional, while concept image / multimodal generation remain optional until real local runtimes are installed and reported healthy.
