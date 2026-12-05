# TGG Universal AI Bridge

## Purpose

The Universal AI Bridge is the thin, capability-aware client boundary between TGG products and TGG Model Cloud. It is not a second model registry, inference engine, provider directory, job system, or deployment control plane.

**Source of truth:** TGG Model Cloud owns model/version selection, runtime discovery, inference, durable jobs, deployment health, and signed integration contracts. TGG Cloud and TGG Deploy own hosting and release operations. TGG CONNECT owns approved external/provider authorization. TGG Projects owns project identity and event history.

## Existing contract — reuse, do not fork

Model Cloud already defines seven signed integration apps in `src/integrations/contracts.ts`:

- `tgg-world`
- `graphics-studio`
- `vfx-supervisor`
- `sound-studio`
- `tgg-os`
- `connect`
- `autopilot`
- `film-production-supervisor`
- `concept-designer-supervisor`

The bridge must use the existing signed handshake and public-key discovery endpoints:

- `GET /v1/integrations`
- `POST /v1/integrations/:app/handshake`
- `GET /v1/integrations/public-key`

It must use the capability endpoints declared by each contract (for example `/v1/text/generate`, `/v1/embeddings`, `/v1/classify`, `/v1/images/generate`, and `/v1/audio/transcribe`). Do not create a parallel token format or bypass scopes.

## Bridge responsibilities

1. **Discover:** read the Model Cloud service identity, contract version, public key, and integration inventory.
2. **Authenticate:** complete the existing signed handshake for the specific app identity. Keep credentials in server-side secret storage; never in browser local storage, URLs, source, logs, or chat.
3. **Negotiate:** intersect the app's declared requirements with capabilities actually reported by available runtimes.
4. **Route:** send only supported requests to Model Cloud. Select an explicit model/version where the API requires it; never silently switch to a hosted provider.
5. **Report:** expose per-capability state and a concise reason: `available`, `degraded`, `awaiting-infrastructure`, or `blocked`.
6. **Recover:** retry only idempotent discovery/health operations automatically. Inference retries require request IDs and bounded policy; never duplicate durable jobs on retry.
7. **Audit:** retain app identity, capability, model/version reference, request ID, result state, latency, and redacted error class. Never log prompts, outputs, bearer tokens, or key material by default.

## Capability truth table

The built-in lexical embedding and hashed-centroid classifier are real local computation, but are not neural generation models. Without Ollama or llama.cpp, `text.generate` remains `awaiting-infrastructure`. Image, audio, and multimodal adapters are not implemented and must remain `awaiting-infrastructure`.

The bridge must not treat a successful handshake as proof that inference works. It must not treat simulated jobs as model inference. A simulated result is acceptable only when explicitly enabled and labelled as simulated.

See `bridge-capability-matrix.json` for the initial seven-app capability declaration.

## Product integration rules

- **Digital Production Supervisor:** use text generation for screenplay breakdown suggestions and production planning; keep legal, budget, safety and greenlight decisions human-approved.
- **Concept Designer Supervisor:** use text generation for visual briefs and storyboards; image generation and multimodal understanding remain unavailable until a real local runtime is healthy.
- **TGG World:** use local text generation for mission/NPC content only when a real runtime is healthy; keep gameplay, saves, progression, and deterministic fallback independent of inference availability.
- **Graphics Studio:** asset metadata and local embeddings may work independently; image generation remains unavailable until a real image runtime is installed and tested. Keep this browser/Three.js product separate from Unreal TGG World.
- **VFX Supervisor:** review workflow and metadata can operate without AI; image generation and multimodal understanding remain gated.
- **Sound Studio:** existing audio editing/production remains independent; transcription and synthesis are separate capabilities and must not be advertised as available until adapters pass tests.
- **TGG OS:** assistant features degrade gracefully; core navigation and apps never depend on a live model.
- **TGG CONNECT:** bridge authorization and provider authorization are distinct. A Model Cloud handshake does not authorize Cloudflare, GitHub writes, or any third-party provider.
- **AUTOPILOT:** classification can use the built-in local classifier; model generation and agent actions remain separately gated by runtime availability and AUTOPILOT's own action policy.

## Readiness gates

A product integration is ready only when all of these pass:

1. Contract app ID and version match the Model Cloud contract.
2. Signed handshake verifies against the fetched public key.
3. Requested scopes are a subset of the app's approved contract scopes.
4. Runtime inventory confirms every required capability.
5. A bounded health probe succeeds for the selected model/version.
6. One positive and one negative authorization test pass.
7. Timeout, cancellation, redaction, retry, and unavailable-runtime tests pass.
8. Product UI displays truthful per-capability status on desktop and a 390px mobile viewport.
9. No production save, reward, deployment, provider, or account mutation is triggered by a probe.

A failed gate leaves that capability unavailable; it does not block unrelated deterministic product features.

## Delivery sequence (batched)

**Batch A — shared contract:** publish this bridge boundary, capability matrix, request/error conventions, and integration checklist.

**Batch B — service client:** implement one typed Model Cloud client for discovery, handshake, capability inventory, and health probes. Reuse the existing contracts and auth implementation.

**Batch C — product adapters:** add thin adapters for all seven apps in one coordinated pass, each with its own declared required/optional capabilities. Avoid seven copies of transport/auth code.

**Batch D — verification:** run contract, signature, scope, timeout, unavailable-runtime, redaction, and mobile-layout tests together. Exercise actual inference only when the corresponding local runtime exists.

**Batch E — rollout:** deploy the Model Cloud service through TGG Deploy/TGG Cloud only after the service and integration gates pass. Do not enable external providers or production promotion implicitly.

## Current status

This branch contains the shared architecture and machine-readable capability plan only. It does not claim that the client library, seven product adapters, live inference, external provider authorization, or production deployment are implemented. Those remain follow-on implementation and runtime gates.
