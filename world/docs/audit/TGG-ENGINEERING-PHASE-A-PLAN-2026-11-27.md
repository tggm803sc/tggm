# TGG Engineering Universe — Phase A audit plan

**Date:** 2026-11-27
**Baseline:** `5d8c55d` (Forge handoff fix; `b9f1b30` rerun baseline)
**Status:** audit and contract plan only. No Engineering runtime, navigation or data code has been added.

## Audit findings

- The current website is a Creative Universe hub plus separate entry points: `index.html`, `forge.html`, `world.html`, `play.html`, `specialists.html`, `builder.html` and `identity.html`. The hub (`src/ui/universe.js`) is a thin launcher over existing modes; there is no Engineering namespace.
- Project identity is split. `src/core/contracts.js` owns the Creative Universe project format, Forge has its own project records in `src/forge/store.js`, and the agency has separate project records. There is no shared cross-product project identifier.
- Events are ephemeral. `src/core/state.js` provides an in-page `EventTarget`, and `src/integrations/tgg.js` provides a host bridge. Forge has an append-only audit log and credit ledger, but there is no durable, versioned event envelope shared by future Engineering products.
- Permissions are not centralised. Forge is a single local owner workspace; the agency has explicit authorization records for sensitive actions. There is no common role/action contract or hosted identity layer.
- Integration is file/bridge based. The Forge game manifest, TGG bridge messages and host contracts are versioned, but there is no adapter contract for repository, CI, runtime, incident or merge systems.
- Consequence: building four product screens now would duplicate identity, events, audit and permissions. Phase A must freeze those contracts first.

## Phase A objective

Produce an approved, testable contract set and migration map for four products without changing existing systems:

1. **TGG Pulse** — event ingestion, health, incident timeline.
2. **TGG Quality Forge** — test definitions, runs, evidence and quality gates.
3. **TGG Sentinel** — policy evaluation, findings and escalation.
4. **TGG AutoMerge** — merge candidates, required gates, approvals and release records.

The first working product after the control plane is Pulse, because it establishes the event stream Sentinel consumes. Quality Forge and AutoMerge then reuse the same project, test, gate and release records.

## Proposed contract set

New namespace: `src/engineering/` (planning only in Phase A).

| Module | Contract |
| --- | --- |
| `contracts.js` | Format IDs, versions, event and audit limits |
| `project-ref.js` | Shared project identity and native-source mapping |
| `events.js` | Event envelope, validation and type registry |
| `audit.js` | Append-only audit record and hash chain |
| `permissions.js` | Role/action matrix and local-owner bootstrap |
| `adapters/` | Read/normalise/health interface for external systems |

### Shared project identity

A new `tgg-engineering-project` version 1 record should contain:

- stable `engineeringProjectId`
- display name and owner reference
- `sourceRefs`: one or more `{ product, nativeId, revision }` entries
- `repo`: provider, owner, repository, default branch, current revision
- `environment`: stable id and display name
- `createdAt` / `updatedAt`

Each existing product keeps its native project record. The Engineering record maps to it; it does not copy or migrate Forge, World or agency data. A missing source must remain visibly unmapped, not be invented.

### Event envelope

A new `tgg-engineering-event` version 1 record should contain:

- `id`, `type`, `schemaVersion`
- `occurredAt`, `recordedAt`
- `actor`: `{ kind, id, displayName }`
- `projectId` and optional native `sourceRef`
- `source`: `{ product, version }`
- `correlationId`, `causationId`
- `severity`
- `payload`

Type namespaces: `engineering.project.*`, `pulse.*`, `quality.*`, `sentinel.*`, `automerge.*`. Unknown event versions are rejected explicitly; additive fields stay within version 1 until a breaking change.

### Audit and permissions

- Audit is append-only, per project, with monotonic sequence, `previousHash` and `hash` (SHA-256 over canonical JSON plus the previous hash). No update or delete API.
- Audit is derived from accepted events; it is not a second mutable source of truth.
- Local storage starts in a new `tgg-engineering:v1` key. Forge keys are never reused or migrated.
- Roles: `viewer`, `operator`, `reviewer`, `admin`. Commands such as ingest, acknowledge, approve, merge and policy change are checked against an action table.
- Phase A defines the matrix and a local owner bootstrap. It does not claim hosted authentication, multi-user enforcement or server-side security.

### Integration contracts

Every adapter implements `describe`, `health`, `readProject`, `ingest` and `query`. Contracts must be:

- idempotent by a supplied event or delivery key
- read-only by default; any command is explicit and permission-checked
- versioned and validated before persistence
- able to report `unavailable` or `unmapped` without fabricating data

Repository, CI, runtime and incident adapters are planned boundaries, not connected services in Phase A. Signed webhooks and hosted credentials remain deferred.

## Navigation and application architecture

- One additive `engineering.html` shell, not four disconnected mockups.
- Left rail: **Control Plane**, **Pulse**, **Quality Forge**, **Sentinel**, **AutoMerge**. Existing Forge and World links remain external peers.
- The control plane is read-only first: project registry, source mapping, event timeline, audit trail, permission matrix and adapter health.
- Add one **TGG Engineering** card to the existing Universe hub only after the contract review, in Phase B. Do not replace existing studio cards.
- Keep **Engineering Quality Forge** namespaced as `engineering.quality` to avoid confusing it with the existing 3D/Gameplay Forge.

## Product boundaries

| Product | Owns | Consumes | Must not do |
| --- | --- | --- | --- |
| Pulse | events, health, incidents | project refs, adapter ingress | mutate source systems |
| Quality Forge | tests, runs, evidence, gates | project refs, CI results | claim a gate passed without evidence |
| Sentinel | policies, findings, escalation | Pulse events, quality results | auto-remediate or silently merge |
| AutoMerge | candidates, required gates, approvals, release records | Quality and Sentinel decisions | merge without an explicit approved policy |

## Phase A work packages

- **A1 Inventory:** document every existing project key, native ID, format and event source; publish a mapping table.
- **A2 Contracts:** draft the project-ref, event, audit and permission schemas with version rules.
- **A3 Fixtures:** add valid/invalid fixtures and round-trip/version-rejection tests for each contract.
- **A4 Audit:** prove sequence continuity, hash-chain verification and tamper detection on fixtures.
- **A5 Permissions:** encode the action matrix, local bootstrap and denied-action cases.
- **A6 Architecture decision:** record the single-shell navigation, adapter boundary, storage ownership and Phase B scope.

No production navigation, no product mocks and no Forge/World data migration are part of Phase A.

## Exit criteria

- One real Forge project maps into an Engineering project without changing Forge data.
- A sample event round-trips, rejects a newer version and is rejected on a broken schema.
- Audit verification detects a changed payload, sequence gap or broken previous hash.
- Every command in the matrix has a tested allow/deny case for each role.
- The control-plane, Pulse-first sequence and deferred integrations are approved in one architecture decision.

## Deferred / limitations

- No hosted auth, multi-tenant permissions, server database or real provider integrations.
- No repository/CI credentials or live webhook verification.
- No automatic merge; AutoMerge requires explicit human approval and configured gates.
- No physical-device or production-load claim.
- The existing TGG Forge 2.0 skinned-character roadmap remains active and unchanged.
