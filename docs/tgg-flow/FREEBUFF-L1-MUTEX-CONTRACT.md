# FreeBuff L1 installation mutex — interface contract

Status: **contract only; the real provider is BLOCKED.** The FreeBuff
installation-mutex branch is unpublished, so no code here has exercised the
production mutex. The adapter reports `unavailable` by default and never
fabricates ownership. See "Current status" at the end.

Contract version: `1.0.0` (`L1_CONTRACT_VERSION` in
`scripts/tgg-flow-l1-adapter.mjs`).

## 1. Purpose and non-goals

L1 is FreeBuff's **installation-wide** mutex, held around a protected mutation of
the local installation (build output, installed packages, restore targets).
TGG FLOW's project lock (L2) coordinates *agents working on a project*; L1
coordinates *processes mutating one installation*. They are different scopes and
both must be respected.

Non-goals:

- L1 is not a task queue or scheduler.
- L1 does not replace L2, and a valid L2 does not imply L1.
- The adapter does not call TGG FLOW. The L1 critical section never performs an
  HTTP callback into TGG FLOW; FLOW state is read before acquiring L1 and written
  after releasing it.

## 2. Operations

All operations are synchronous or awaited functions returning a plain object.
`ok: true` means the operation had its documented effect; `ok: false` always
carries a stable `code`.

### 2.1 acquire

```json
{ "resource": "freebuff:install:/path/to/install", "owner": "freebuff-agent-1",
  "ttl_ms": 120000, "reason": "apply-patch" }
```

Response:

```json
{ "ok": true, "state": "acquired",
  "lock": { "resource": "...", "owner": "freebuff-agent-1",
            "token": "l1-<opaque>", "generation": 7,
            "acquired_at": "2026-11-30T19:20:00.000Z",
            "expires_at": "2026-11-30T19:22:00.000Z" } }
```

Refusal:

```json
{ "ok": false, "state": "held", "code": "L1_BUSY",
  "holder": { "owner": "kilo-agent-1", "expires_at": "..." },
  "retryable": true }
```

Rules:

- Acquire only when free, or when the current lock is **expired**.
- Takeover of an expired lock rotates the token and increments `generation`.
  The previous holder's token must never work again.
- Never take over a lock whose holder is live and verifiable.
- Acquire is atomic across processes; two concurrent acquires must yield exactly
  one `ok: true`.

### 2.2 verify

```json
{ "resource": "...", "token": "l1-<opaque>" }
```

Response:

```json
{ "ok": true, "verified": true, "owner": "freebuff-agent-1", "generation": 7,
  "expires_at": "...", "reason": "token_current" }
```

`verified: false` with a code (`L1_NOT_OWNER`, `L1_FENCE_MISMATCH`,
`L1_EXPIRED`, `L1_UNAVAILABLE`) means the caller must not proceed with the
protected mutation. "Unverifiable" is a refusal, never a pass: no caller may
fabricate `acquired_via_reconcile`.

### 2.3 release

```json
{ "resource": "...", "token": "l1-<opaque>", "owner": "freebuff-agent-1" }
```

Rules:

- Release requires a matching token and owner. A released lock's token and
  generation are dead.
- Idempotent release of an already-released lock returns
  `{ ok: true, state: "not_held" }`; releasing someone else's lock returns
  `L1_NOT_OWNER` and changes nothing.
- A stale token returns `L1_FENCE_MISMATCH`; it must not remove the current
  holder.

### 2.4 status (machine-readable)

```json
{ "ok": true, "contract_version": "1.0.0",
  "provider": { "kind": "unavailable", "production": false },
  "resource": "freebuff:install:/path",
  "state": "free",                    // free | held | unavailable
  "lock": { "owner": "...", "generation": 7, "expires_at": "...", "expired": false } | null,
  "conflicts": [ { "owner": "...", "expires_at": "...", "reason": "live_holder" } ],
  "verification": { "verified": false, "reason": "no_token_supplied" },
  "journal": { "path": "...", "entries": 3 } }
```

`state: "unavailable"` with `provider.kind: "unavailable"` is the honest answer
when the real mutex cannot be reached. Callers must treat it as BLOCKED.

## 3. Error codes

| Code | Meaning | Caller action |
| --- | --- | --- |
| `L1_UNAVAILABLE` | mutex not reachable / not configured | stop; report BLOCKED |
| `L1_BUSY` | held by a live owner | wait or abort; never force |
| `L1_NOT_OWNER` | caller does not hold the lock | do not mutate |
| `L1_FENCE_MISMATCH` | token stale after takeover | do not mutate, re-read state |
| `L1_EXPIRED` | caller's own lease expired | do not mutate; re-acquire |
| `L1_INVALID_REQUEST` | missing resource/owner/token | fix the call |

## 4. Ordering and journal rules

1. **L1 → L2 on acquire.** FreeBuff acquires L1 before TGG FLOW L2 is requested
   for a protected mutation. If L1 fails, L2 is never requested.
2. **L2 → L1 on release.** Release the project lock first, then L1, so a waiter
   can never observe L2 free while L1 is still held by the same actor.
3. **No FLOW callbacks inside the critical section.** The critical section
   performs only the protected mutation plus its own journal write.
4. **Independent journals.** L1 events go to the adapter's own journal file
   (default `$TGG_CERT_TMP/l1/journal.jsonl`), never to TGG FLOW's
   `journal/` or `events/`. TGG FLOW's transaction journal never records L1
   state.
5. **Fencing.** Every protected write carries the L1 token (and generation) it
   was authorized under; a stale token is rejected at the write, not just at
   release.

## 5. Testability

- No root-owned path is required. Defaults come from `os.tmpdir()`; roots are
  configurable through `TGG_CERT_TMP`, `TGG_L1_ROOT` and `TGG_FLOW_DIR`.
- The adapter ships three providers:
  - `unavailable` (default): honest refusal, used everywhere the real mutex is
    absent.
  - `test-double`: a local file lock for exercising the contract's own
    acquire/verify/release/fencing logic. It is explicitly **not** the
    production mutex; it refuses to run unless `TGG_L1_ALLOW_TEST_DOUBLE=1`, and
    its status reports `provider.production: false`. Acquisition is serialized
    by an exclusive guard file (with a stale-guard timeout), so the
    read/decide/write sequence cannot let two contenders both win.
    `node scripts/tgg-flow-l1-adapter.mjs race` runs three barrier-synchronised
    two-process rounds and requires exactly one winner in each.
  - `real`: reserved for the published FreeBuff installation mutex. Not
    implemented here; requesting it returns `L1_UNAVAILABLE` with
    `reason: "real_provider_not_implemented"`.

A test-double pass is never reported as integration. The certification runner
marks category D BLOCKED while the provider is not `real`.

## 6. Current status

| Item | Status |
| --- | --- |
| Contract (this document) | DONE |
| Adapter + machine-readable status | DONE, test-double verified |
| Real provider | **BLOCKED** — FreeBuff installation-mutex branch unpublished |
| Joint L1+L2 execution | **BLOCKED** — depends on the real provider |
| Kilo joint endpoint | Correctly refuses with `409 joint_lock_l1_unverifiable` when L1 is absent |

Integration target (Kilo side): `POST /v1/flow/coordination/acquire-joint-lock`
and `/release-joint-lock`. Kilo's current behaviour — refusing when L1 cannot be
verified — matches rule 2.2 and must be preserved.
