# TGG Engineering — Phase B review and hardening

**Date:** 2026-11-28
**Reviewed baseline:** `bedbf7c`
**Review code commit:** `07e3460`
**Scope:** Phase B control plane and Pulse only. Existing pages and navigation were not changed.

## What changed

The Phase B page already worked against real local Forge data. This review fixed correctness and data-boundary issues rather than adding features.

### Fixed

- **Unavailable adapters no longer advertise read capabilities.** When no reader is configured, `read`, `readProjects` and `readProject` are false. A configured reader that fails still reports the capability but has unavailable health.
- **Raw Forge state is no longer exposed in the UI snapshot or exported manifest.** The Pulse snapshot includes only source status, error and a project count. The full Forge state stays inside the service boundary.
- **A failed audit load cannot verify as an empty chain.** If the stored audit log is invalid or a newer schema, `verify()` returns `ok: false` with the load error.
- **Permission audit details cannot spoof the decision.** Caller-provided details can no longer override `reason`, `role` or `requestedAction`.
- **Project identity collisions fail explicitly.** The registry is cleared before each read and a collision returns a mapping error rather than leaving a stale registry from the previous read.
- **Unknown Forge audit actions remain generic.** They map to `pulse.activity.recorded` instead of being mislabeled as a project update or a workspace event.
- **Dead cases removed.** Unused workspace event types, unreachable global-prefix mappings, unused project statistics fields, an unused audit accessor and a broken mobile inspector selector were removed.

### Kept deliberately

- The local owner remains explicitly unauthenticated.
- The audit chain remains local integrity evidence, not remote or tamper-proof evidence.
- Global account/billing/admin rows remain skipped, not assigned to a project.
- Existing pages, Forge source files and navigation are untouched.
- No new telemetry, incident, customer or security-detection claim was added.

## Current verification

- Focused Engineering tests: **30 passed / 0 failed**.
- Full suite: **1,097 passed / 0 failed**.
- Production build: **passed in 5.84 s**.
- Browser: real local Forge source loaded, no console errors.
- Current local browser source: 1 project, 43 project-scoped events; control plane reports 1 connected and 3 unavailable adapters.
- Mobile viewport: 390 px wide, document width 375 px, no horizontal overflow.
- The page does not render the Forge user's email or the raw Forge state.

The event count grew from the 41 recorded in the Phase B delivery note because the live local Forge workspace gained activity during review. That earlier count remains historical; this note does not rewrite it.

## Still unavailable

No TGG Trace, runtime collectors, AI proxy, anomaly engine, Sentinel live adapter, Quality Forge adapter, repository/CI connection, hosted identity or response action is implemented. This remains an activity intelligence surface, not a security product or a hosted multi-user console.

## Verification commands

```bash
node --test test/engineering-*.test.js
npm test
npm run build
```
