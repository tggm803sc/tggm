# TGG Engineering — Phase B control plane and Pulse foundation

**Date:** 2026-11-28
**Baseline:** `7b4024a`
**Status:** local Phase B foundation. Existing pages were not edited or relinked.

## What this phase adds

A new direct page, `engineering.html`, with two internal views:

- **Pulse** — real local Forge project activity, filters, trend, signal mix and an evidence inspector.
- **Control plane** — shared project registry, adapter health, audit verification, permissions and explicit boundaries.

The page is deliberately separate from the existing Creative Universe, Forge, World and specialty pages. No existing navigation or route was changed.

## Data flow

```text
tgg-forge-v1 (Forge-owned localStorage)
        │  read-only, no ForgeStore construction
        ▼
mapForgeActivity()
  projects → mapForgeProject() → Engineering project registry
  project-scoped audit rows → versioned Pulse events
        │
        ├─ tgg-engineering-events:v1   persisted, deduplicated event log
        └─ tgg-engineering-audit:v1    append-only SHA-256 audit chain
```

The projection:

- Uses stable Engineering project IDs while preserving the native Forge project ID and active version.
- Uses a deterministic Pulse event ID derived from the Forge audit ID, so refreshing does not duplicate events.
- Reads only project-scoped Forge audit rows. Global account, billing and admin rows are counted as skipped rather than being attached to an arbitrary project.
- Keeps source event IDs, source system, adapter, transport and native reference fields in event provenance/payload.
- Does not write to `tgg-forge-v1`.

## Review and simplification of Phase A

The review kept the existing schemas and tests, and made these focused changes:

- Event type validation now derives its allowed prefixes from `ENGINEERING_EVENT_TYPE_PREFIXES` instead of repeating the namespace list inside a second regex.
- SHA-256 uses browser Web Crypto only. The unused Node `node:crypto` fallback was removed so the browser build no longer emits an externalization warning.
- Adapter failure health is shared through one helper, reducing three duplicate health-result blocks.
- `isIsoDate` is imported from the shared contracts instead of being redefined in the event module.
- The read-only Forge/Pulse projection and local Pulse service were added; no existing contract or Forge source module was rewritten.

## What is functional

- A real local Forge project appears in the shared registry.
- Real project-scoped Forge audit rows appear as Pulse events.
- Event refresh is idempotent by source audit ID.
- Project filtering keeps unrelated observations separate.
- Event detail shows actual event ID, Forge source event ID, adapter, project ID, native project ID, payload and a source link.
- The audit chain verifies on the page.
- The control plane reports only Forge as connected; Creative Universe, repository, test/build and future Sentinel/Quality adapters report unavailable because no reader is configured.
- The page has a responsive mobile layout and a desktop evidence inspector.

## Current browser evidence

Read from the existing local browser workspace, not from a fixture:

- 1 Forge project mapped.
- 42 Forge audit rows read.
- 41 project-scoped events imported.
- 1 global row skipped.
- 2 local Engineering audit records after the first import.
- Audit chain verified.
- No page console errors.
- At a 390 px viewport there was no horizontal document overflow.
- Selecting an observation opened an inspector with an event ID, payload and Forge source link.

These numbers describe the current local workspace at verification time. They are not customer, production or security-incident data.

## Not implemented

- TGG Trace, runtime sensors, anomaly detection, AI triage, TGG AI Proxy or response center.
- Process, network, credential or kernel visibility.
- Live Sentinel, Quality Forge, repository, CI or hosted GitHub data.
- Hosted authentication or multi-user identity. The local owner is explicitly unauthenticated.
- Any incident, threat detection, customer or certification claim.
- Existing-site navigation to the new page.

No sample incident, telemetry, customer, trend or detection was created. Empty or unavailable states remain empty or explicitly unavailable.

## Verification

```bash
node --test test/engineering-*.test.js
npm test
npm run build
```

Results at this checkpoint:

- Focused Engineering tests: **27 passed / 0 failed**.
- Full suite: **1094 passed / 0 failed**.
- Production build: **passed in 6.81 s**.
- Browser: loaded the new page against the existing Forge workspace; no console errors.

## Boundaries

Pulse is an activity and provenance layer. It does not detect security incidents. The audit chain proves local integrity only; it is not authenticated identity, remote immutability, tamper-proof storage or adversarial resilience. The control plane must not be treated as a hosted security console until independent identity, authorization, transport and retention exist.
