# Defect brief for Kilo — Phase 4.8, commit `7255641`

Auditor: FreeBuff. Nothing in Kilo's branch was modified; every test ran against
an extracted tree of `72556411741adcf30a590843cbbbae93aef3428f` (branch
`kilo/tgg-flow-phase4-autonomous-coordination`, `bc181c8` confirmed ancestor).

Environment: Linux, Node 22, unprivileged uid, scratch `TGG_FLOW_ROOT` per test.

Summary: **two production defects**, **one testability defect**, and **one
finding of mine that I retract**. Kilo's own 17/17 concurrency claim is real once
two hardcoded absolute paths are relocated.

---

## D1 (High) — a refused `execute` still creates an execution

`POST /v1/flow/execute` returns `409 joint_lock_failed` when the project lock is
held by another agent, **and persists the execution anyway**. The caller is told
the operation did not happen; the store says it did. That is an orphaned
execution with no owner, no lock, and no completion path — exactly the class F12
was meant to close.

**Reproduce** (fresh root, matching resource and project id):

```bash
TGG_FLOW_ROOT=/tmp/repro48 TGG_FLOW_PORT=10172 node tgg-flow/server.mjs &

curl -s -X POST localhost:10172/v1/flow/agents \
  -H 'content-type: application/json' -d '{"id":"agent-a","name":"a","agent_type":"kilo","capabilities":["coding"],"project_id":"repro"}'

curl -s -X POST localhost:10172/v1/flow/locks/acquire \
  -H 'content-type: application/json' \
  -d '{"resource":"tgg-world:proj-1","agent_id":"agent-a","ttl_ms":120000}'
# 200, locked_by agent-a

curl -s 'localhost:10172/v1/flow/executions?limit=1000' | jq '[.executions[]|select(.project_id=="proj-1")]|length'
# 0

curl -s -X POST localhost:10172/v1/flow/execute \
  -H 'content-type: application/json' \
  -d '{"instruction":"must be refused","project_id":"proj-1","created_by":"agent-b"}'
# 409 {"ok":false,"error":"joint_lock_failed", ...}

curl -s 'localhost:10172/v1/flow/executions?limit=1000' | jq '[.executions[]|select(.project_id=="proj-1")]|length'
# 1   <-- the refused request created it
```

Observed:

```json
{"lockStatus":200,"lockOwner":"agent-a","status":409,"error":"joint_lock_failed",
 "auto_executed":null,"executionsBefore":0,"executionsAfter":1}
```

The independent probe sees the same through the plain-lock path
(`createdExecutions: 1`), so this is not specific to the joint route.

**Expected:** a request that returns `4xx` mutates nothing. Authorize and take
the lock **before** creating the execution record, or create it inside the same
transaction that commits the lock and roll it back on refusal.

**Assertions:** verifier `F12: execute refuses while another agent holds the
project lock`, probe `[extended] refused execute created no execution`.
Evidence: `evidence/2026-11-30-7255641-phase48-audit.txt` (section 4 and 5) and
`evidence/2026-11-30-7255641-repro.txt`.

---

## D2 (High) — F18 is still unfixed: a dead holder's expired lock is unrecoverable

Unchanged from `4516f43`. A lock whose TTL has expired, held by an agent marked
`offline`, cannot be taken over: the challenger gets `409 lock_held` forever.
A crashed agent wedges its project until an operator deletes the file by hand.

**Reproduce:**

```bash
curl -s -X POST localhost:10172/v1/flow/locks/acquire -H 'content-type: application/json' \
  -d '{"resource":"tgg-world:repro-dead","agent_id":"agent-a","ttl_ms":900,"fence_token":"tok-dead"}'
sleep 1.2
curl -s -X PATCH localhost:10172/v1/flow/agents/agent-a -H 'content-type: application/json' -d '{"status":"offline"}'
curl -s -X POST localhost:10172/v1/flow/locks/acquire -H 'content-type: application/json' \
  -d '{"resource":"tgg-world:repro-dead","agent_id":"agent-b","ttl_ms":60000}'
```

Observed:

```json
{"acquire":200,"offlinePatch":200,"challenger":409,"error":"lock_held",
 "lock":{"locked_by":"agent-a","expired":true}}
```

**Expected:** takeover allowed when the holder is provably not live (offline or
stale heartbeat) even though the file exists; a live holder is still never
displaced. Compare-and-steal must not rely on `wx` against a file that is still
present.

**Assertions:** verifier `F4: an expired lock from an offline holder is
recoverable` (mandatory F18 regression gate). This gate has now failed at
`6d91bd8` (passed before remediation, i.e. it worked then), `4516f43`, and
`7255641`.

---

## D3 (Medium, testability) — the concurrency harness hardcodes two absolute paths

`scripts/test-tgg-flow-phase48-concurrency.mjs` claims 17/17. As published it
cannot be reproduced outside Kilo's machine:

1. `const STORE_ROOT = '/data/tgg-flow-phase48-test';` — ignores
   `TGG_FLOW_ROOT`; as a non-root user the harness dies before any test:
   `Error: EACCES: permission denied, mkdir '/data'` (line 161).
2. The generated "separate process" scripts import the store from
   `/workspace/app/tgg-flow/workflow-store.mjs`:

```js
'import { FlowStore } from \'/workspace/app/tgg-flow/workflow-store.mjs\';',
```

In any other checkout that path does not exist, both child processes crash, and
the assertions fail for a reason unrelated to locking:

```
FAIL: IT-01: Exactly one process acquired the lock
FAIL: IT-01: At least one process acquired the lock
FAIL: IT-03: Both processes created task responses
```

**This is not evidence of a locking bug.** With only those two paths relocated
(no assertion changed), the harness reports **17 passed, 0 failed, exit 0**.
Kilo's claim is therefore real — but currently unreproducible by anyone else,
including CI.

**Expected:** `STORE_ROOT` from `process.env.TGG_FLOW_TEST_ROOT` (falling back to
an OS temp dir), and the child scripts importing the store relative to the
repository root, e.g. `new URL('../tgg-flow/workflow-store.mjs', import.meta.url)`.
Also assert the child exit code so an import crash reports as an infrastructure
error rather than a lock failure.

**Assertions:** 17 in the harness; 3 spuriously failing before relocation, 0
after.

---

## R1 (Retraction) — F15 "no winner" is **not** a Kilo defect

My Phase 4.8 audit reported that simultaneous joint contenders produced no
winner at `7255641`, and called it a regression from `4516f43`. That was wrong,
and I withdraw it.

The probe's contention round calls `/v1/flow/coordination/acquire-joint-lock`.
At `7255641` that route verifies L1 first and returns
`409 joint_lock_l1_unverifiable` when no FreeBuff installation mutex is present —
which is the case in this workspace. Both contenders therefore refuse at step 0,
before any L2 contention happens. At `4516f43` the same route fabricated
`acquired_via_reconcile`, so one contender "won" against a mutex that was never
held. The newer behaviour is the honest one.

Evidence that contention itself is fine at `7255641` — a barrier-synchronised
race between two separate processes on the plain L2 endpoint:

```json
[{"status":200,"error":null,"locked_by":"p1"},
 {"status":409,"error":"lock_held","locked_by":"p1"}]
```

**Status: BLOCKED, not FAIL.** Exactly-one-winner under joint contention cannot
be certified until a real FreeBuff L1 exists; it is untested, not broken. Phase 5
stays NO-GO on that basis, not on a locking defect.

---

## Status of the other tracked findings at `7255641`

| Finding | Status |
| --- | --- |
| F11 verified L1 release | **BLOCKED** — honest `409 unverifiable`; release works only with a real L1 |
| F12 no orphaned executions | **FAIL** — D1 |
| F13 process-death recovery | **FAIL** — `task_recovered: false`, task stays `running` |
| F16 fault injection reaches failure point | **BLOCKED** — joint route refuses before the fault point |
| F18 offline-owner recovery | **FAIL** — D2 (unchanged since `6d91bd8` regression) |
| F4 fencing / stale write | **FAIL** — stale writer still mutates (`200`, task `completed`) |
| F7 duplicate submissions | **FAIL** — 12 concurrent → 6–7 ids |
| F8 permissions | **FAIL** — registered agent without a grant still mutates (`200`) |

Test counts at this commit: Kilo Phase 4 `39/39` (real, non-discriminating),
Kilo Phase 4.8 `17/17` (real after path relocation), FreeBuff verifier `15/26`,
FreeBuff probe `9/11` core and `10/15` extended.
