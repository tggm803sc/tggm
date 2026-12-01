# TGG FLOW ↔ FreeBuff L1 mutex integration gate

**Status: BLOCKED — provider implementation and live handshake are not verified.**

This document distinguishes the TGG FLOW adapter contract from a real FreeBuff integration. The existence of a URL setting, a local metadata file, a mock server, or passing TGG FLOW regression tests is not proof that FreeBuff owns and enforces L1.

## Audit findings

1. The previous FreeBuffMutexClient.verify() accepted a metadata file beneath the TGG FLOW data directory as if it were FreeBuff's installation-wide mutex. That file location was not established as a FreeBuff-owned interface.
2. The joint-lock route verified that L1 appeared free but did not actually acquire L1 before taking the TGG FLOW L2 lock.
3. The automatic /v1/flow/execute route acquired only the TGG FLOW L2 lock while reporting the operation as a joint lock.
4. The repository contains no FreeBuff provider implementation or independently confirmed FreeBuff mutex API contract. FREEBUFF_MUTEX_URL alone does not establish connectivity.

## Safety correction

TGG FLOW no longer treats a local file under its own data directory as authoritative FreeBuff state. Without a configured and reachable provider, L1 is reported as unverifiable and joint-lock acquisition must fail closed.

## Local L2 mutation serialization

TGG FLOW serializes destructive local L2 operations (release, expired-lock recovery, and stale/corrupt-record cleanup) with a per-resource mutation guard at `locks/<resource>.mutation.guard`. The guard is created exclusively and held across the compare/re-read and mutation sequence. A competing mutation fails closed with `lock_mutation_in_progress`; it must retry rather than remove or replace the current lease.

A process crash can leave a guard behind. This intentionally favors lock safety over automatic availability: inspect the guard owner/time and the corresponding lock record before removing a stale guard. Do not blindly delete guards while a TGG FLOW process may still be mutating that resource. The automated suite verifies that a held mutation guard prevents a valid-token release and leaves the lock intact.

This local guard is a TGG FLOW L2 filesystem coordination mechanism. It is not the FreeBuff L1 provider and does not establish cross-device coordination by itself.

## Candidate provider contract — not yet confirmed against FreeBuff

The existing adapter code expects a provider base URL with:

- GET /v1/mutex/status
- POST /v1/mutex/acquire
- POST /v1/mutex/release

These paths and payloads are a proposed integration contract only. They must not be represented as existing FreeBuff endpoints until the FreeBuff implementation owner confirms and tests them.

A production provider must guarantee:
- atomic acquisition across all FreeBuff workers and devices;
- unique, monotonic fencing tokens;
- owner identity bound to the lease;
- bounded TTL and safe expiry semantics;
- release only by the lease owner with the matching fencing token;
- idempotent handling of retries;
- durable recovery after provider restart;
- authenticated transport and authorization (not an unauthenticated public mutex endpoint).

## Required end-to-end promotion tests

1. Start two independent TGG FLOW processes and two independent FreeBuff clients.
2. Race both clients for the same resource; exactly one may acquire L1.
3. Acquire L1, then L2; assert the L2 acquisition is never attempted after an L1 refusal.
4. Force L2 contention; assert the newly acquired L1 lease is released.
5. Kill the process after L1 acquisition and after L2 acquisition; verify lease expiry/recovery and no stale owner can act.
6. Attempt release with a wrong owner and wrong fencing token; both must be rejected.
7. Verify the automatic execution route uses the same joint-lock protocol rather than bypassing L1.
8. Capture evidence from the actual FreeBuff provider and TGG FLOW process; a mock provider may test the adapter contract but cannot satisfy production certification.

## Promotion rule

Keep PR #40 draft and do not deploy or describe TGG FLOW as production-certified until the actual FreeBuff provider is connected, the contract is confirmed by its implementation, and the end-to-end tests pass against that real provider.


## TGG-owned provider option (added 2026-11-30)

TGG now has a separate first-party coordination provider in `tgg-coordination/` and an explicit TGG FLOW L1 adapter in `tgg-flow/tgg-coordination-mutex.mjs`.

Provider selection is explicit:
- If `TGG_COORDINATION_URL` is set, FLOW selects the TGG Coordination provider and requires `TGG_COORDINATION_TOKEN`.
- Otherwise FLOW retains the optional FreeBuff provider selected by `FREEBUFF_MUTEX_URL`.
- There is no fallback from a configured TGG provider to FreeBuff or local L2. Provider errors fail closed.

TGG Coordination supports multiple HTTP clients against one active authority process, durable local state, fencing, TTL, owner-bound release, and idempotency. The current JSON storage adapter is single-authority only; it is not a multi-host HA database and must not be horizontally replicated. The new provider regression test covers concurrent HTTP requests, authentication, and the TGG FLOW adapter mapping.

This is a working first-party development provider, not yet production-certified. A real deployment must configure a protected TGG host, TLS/reverse proxy, generated internal service credential, durable volume, monitoring, backup/recovery, and prove two independent devices can contend against the same live authority. The existing FreeBuff-specific gate remains blocked until FreeBuff itself is separately verified. Neither provider is claimed to be live-connected in production by this repository change.
