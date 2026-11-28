# TGG Engineering — Phase A contracts

**Date:** 2026-11-27
**Baseline:** `ff75192`
**Status:** isolated contracts, fixtures and contract tests. No existing Forge, Creative Universe, World, Gameplay Forge page or navigation was changed.

## What exists

New files live under `src/engineering/` and are imported only by the contract tests:

| File | Responsibility |
| --- | --- |
| `contracts.js` | Format IDs, versions, namespaces, canonical JSON, SHA-256 |
| `project.js` | `tgg-engineering-project` create/validate/map and registry |
| `event.js` | `tgg-engineering-event` create/validate, durable local log, query/replay |
| `audit.js` | Append-only hash-chained audit log |
| `permissions.js` | Roles, default-deny action matrix, local-owner bootstrap, audited decisions |
| `adapters.js` | Read-only Forge, Creative Universe, repository and test/build adapters |
| `storage.js` | In-memory storage for tests; production can inject localStorage |

Fixtures are under `test/fixtures/engineering/`, and the tests are `test/engineering-*.test.js`.

## Project reference

`tgg-engineering-project` version 1:

```json
{
  "format": "tgg-engineering-project",
  "version": 1,
  "id": "engineering-tgg-forge-project-forge-1",
  "name": "TGG Forge Production",
  "productNamespace": "engineering.pulse",
  "native": {
    "sourceSystem": "tgg-forge",
    "sourceProjectId": "project-forge-1",
    "sourceRevision": "version-2"
  },
  "repository": null,
  "environment": { "id": "tgg-forge-local", "name": "TGG Forge local workspace" },
  "lifecycle": { "state": "active", "archivedAt": null },
  "metadata": {},
  "createdAt": "2026-11-27T12:00:00.000Z",
  "updatedAt": "2026-11-27T12:05:00.000Z"
}
```

The Forge adapter maps native projects read-only. It preserves the native ID and does not mutate the Forge record. `EngineeringProjectRegistry` is an in-memory contract registry in this phase; no existing storage key is read or rewritten.

## Event contract

`tgg-engineering-event` version 1 records:

- `id`, `type`, `version`
- `occurredAt`, `recordedAt`
- `projectId`
- `actor: { kind, id, name }`
- `source: { system, product, version }`
- `severity`
- `correlationId`, `causationId`
- `payload`
- `provenance: { adapter, sourceEventId, ingestedAt, transport }`

`EngineeringEventLog` accepts an injected storage object, deduplicates by event ID, persists an event-log document under `tgg-engineering-events:v1`, rejects newer stored log versions without overwriting them, and supports ordered query, time/project/source/type filters, replay and JSON export.

## Audit contract

`tgg-engineering-audit` version 1 records are append-only. Each record has a monotonic sequence, previous hash, canonical SHA-256 hash, actor, project, action, outcome, related event and details. `verify()` detects changed content, broken previous hashes and sequence gaps.

Hash chaining is local tamper detection only. It does **not** authenticate an actor, establish remote immutability, or protect against an attacker who can rewrite the log and all later hashes.

## Permissions

Roles: `viewer`, `operator`, `reviewer`, `admin`. Actions are defined in `PERMISSION_ACTIONS`; unknown roles and actions default to deny. The local owner is explicitly `authenticated: false` and must not be treated as a hosted identity.

Permission checks can append `permission.allowed` or `permission.denied` audit records. Product actions for Quality Forge, Sentinel and AutoMerge are contract definitions only; none of those products is functional in this phase. AutoMerge has no merge action.

## Adapters

Every adapter exposes `capabilities`, `health()` and read methods. Health reports `connected: true` only after an actual read succeeds. Registration alone is not a connection. The Forge adapter reads and maps existing projects; the Creative Universe, repository and test/build adapters accept read probes. No external network or write operation is implemented.

## Not implemented in this phase

- Engineering control-plane or Pulse UI.
- Engineering website navigation or route changes.
- Durable browser registry wiring and event capture from a page.
- Hosted authentication, multi-user permissions, remote storage, repository/CI credentials or production write access.
- Quality Forge, Sentinel or AutoMerge products; only namespaces/actions/placeholders exist.
- Automatic merge or deployment.

## Verification

```bash
node --test test/engineering-*.test.js
npm test
npm run build
```

The contract tests cover Forge project mapping without native mutation, event persistence/dedup/query/replay, unsupported versions, audit tampering, every permission action's allow/deny path, and adapter health/data exchange.
