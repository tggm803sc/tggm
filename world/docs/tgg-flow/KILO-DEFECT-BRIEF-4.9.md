# Defect brief for Kilo — Phase 4.9, commit `ba04f0b`

Auditor: FreeBuff. Kilo's branch was not modified; every test ran against an
extracted tree of `ba04f0be15c7f5e6898f8be9c7bed04f5847c0f3` (branch
`kilo/tgg-flow-phase4-autonomous-coordination`, `7255641` confirmed ancestor).

Live tip at time of audit: `dd0c9995e17c9e3d6e89c4e4491668248eaacd5b`
(`dd0c999`) — **not yet audited by me**. Everything below describes `ba04f0b`.

Environment: Linux, unprivileged uid, Node 24, scratch `TGG_FLOW_ROOT` per run.

## F18 — FIXED (independently confirmed)

Expired locks held by a provably dead owner are now recoverable, and a live
owner is still never displaced.

Evidence at `ba04f0b`:

| Test | Result |
| --- | --- |
| FreeBuff verifier `F4: an expired lock from an offline holder is recoverable` | **PASS** (was FAIL at `7255641`; total 16/26 vs 15/26) |
| Shared-objective `S12` dead-owner takeover | **PASS** — takeover 200, token rotated |
| Shared-objective `S13` live owner | **PASS** — challenger 409 `lock_held` |
| Kilo `test-tgg-flow-phase49-f18.mjs` | **24/24** after path relocation (see D3) |

No action needed on F18 beyond keeping it as a regression gate. Unknown-owner
fail-closed behaviour also passes in Kilo's own suite (T3).

## D1 (High) — a refused `execute` still creates an execution

Reproduced independently at `ba04f0b`; unchanged from `7255641`.

**Reproduce:**

```bash
TGG_FLOW_ROOT=/tmp/kilo49-d1 TGG_FLOW_PORT=10240 node tgg-flow/server.mjs &

for a in kilo-planner freebuff-exec; do
  curl -s -X POST localhost:10240/v1/flow/agents -H 'content-type: application/json' \
    -d "{\"id\":\"$a\",\"name\":\"$a\",\"agent_type\":\"kilo\",\"capabilities\":[\"coding\"],\"project_id\":\"d1-project\"}"
done

curl -s -X POST localhost:10240/v1/flow/locks/acquire -H 'content-type: application/json' \
  -d '{"resource":"tgg-world:d1-project","agent_id":"kilo-planner","ttl_ms":120000}'

curl -s 'localhost:10240/v1/flow/executions?limit=1000' | jq '[.executions[]|select(.project_id=="d1-project")]|length'
# 0

curl -s -X POST localhost:10240/v1/flow/execute -H 'content-type: application/json' \
  -d '{"instruction":"must be refused","project_id":"d1-project","created_by":"freebuff-exec","wait_ms":5000}'
# 409 {"ok":false,"error":"joint_lock_failed", ...}

curl -s 'localhost:10240/v1/flow/executions?limit=1000' | jq '[.executions[]|select(.project_id=="d1-project")]|length'
# 1   <-- created by the refused request
```

Observed through the harness (`S11`) and the verifier (`F12`):

```
S11 FAIL  D1: a refused execute creates no execution — status=409 executions_before=0 after=1
F12 FAIL  execute refuses while another agent holds the project lock — {"lock":200,"status":409,
          "error":"joint_lock_failed","createdExecutions":1}
```

**Expected:** a 4xx response mutates nothing. Take the lock and authorize before
creating the execution record, or create it inside the same transaction that
acquires the lock and roll it back on refusal. Also ensure the refused path does
not leave tasks behind.

## D3 (Medium, testability) — new F18 suite still hardcodes two absolute paths

`ba04f0b` added `scripts/test-tgg-flow-phase49-f18.mjs`, which cannot run in any
other checkout:

```js
import { FlowStore } from '/workspace/app/tgg-flow/workflow-store.mjs';  // line 9
const ROOT = '/data/tgg-flow-f18-test';                                   // line 11
```

The Phase 4.8 concurrency suite still has the same problem
(`STORE_ROOT = '/data/tgg-flow-phase48-test'` and three generated children that
import `/workspace/app/tgg-flow/workflow-store.mjs`).

**Reproduce (as published):**

```bash
cd <ba04f0b tree>
node scripts/test-tgg-flow-phase49-f18.mjs
# Error: EACCES: permission denied, mkdir '/data'
```

With only `ROOT` relocated but the import untouched:

```
Error [ERR_MODULE_NOT_FOUND]: Cannot find module
  '/workspace/app/tgg-flow/workflow-store.mjs'
```

**Relocation-only result (no assertion changed), with `TGG_FLOW_ROOT` set:**

```
========== RESULTS: 24 passed, 0 failed ==========
```

Same for Phase 4.8: 17/17 with `STORE_ROOT` and the child import relocated.
The fixes are real; the harness is not portable, so nobody else — including CI —
can reproduce the numbers.

**Expected:**
- test root: `process.env.TGG_FLOW_TEST_ROOT || path.join(os.tmpdir(), 'tgg-flow-…')`
  (the store already accepts `new FlowStore({ root })`);
- child scripts: resolve the store relative to the repo, e.g.
  `new URL('../tgg-flow/workflow-store.mjs', import.meta.url)`;
- assert child exit codes so a crash reports as harness error, not a lock failure.

## Remaining independent failures at `ba04f0b` (unchanged)

| Check | Observed |
| --- | --- |
| F4 stale writer after fencing | mutation `200`, task `completed` — fencing not enforced on writes |
| F7 12 concurrent duplicates | 8 distinct ids, 11 stored tasks, several `500`s |
| F8 registered agent without a grant | mutates another agent's task, `200` |
| F13 stale claim recovery | `task_recovered: false`, task stays `running` |
| F11 / F14 / F16 | BLOCKED — joint route refuses with `409 joint_lock_l1_unverifiable` until a real L1 exists |
| F12 | D1 above, plus the control execute returns no response in the verifier context |

F15 remains **withdrawn** as a locking defect: plain L2 contention at this commit
behaves correctly (one winner, one `409 lock_held` naming the holder). The
verifier's F15 line fails because the joint route cannot contend without a
verified L1; it is blocked, not broken.

## Commands and totals

```bash
# independent verifier (26 checks)
TGG_FLOW_DIR=<tree>/tgg-flow node scripts/verify-kilo-remediation.mjs   # 16/26, exit 1

# original joint-lock probe
TGG_FLOW_DIR=<tree>/tgg-flow node scripts/verify-joint-locks.mjs        # core 9/11, extended 10/15

# full certification, with category diff
node scripts/certify-tgg-flow.mjs --with-verifier --with-probe --with-objective \
  --baseline-diff --flow-dir <tree>/tgg-flow --commit ba04f0b
# exit 1; Phase 5 NO-GO
```

Evidence:
`docs/tgg-flow/evidence/certification-2026-11-30T19-38-49-093Z.txt`,
`2026-11-30-7255641-phase48-audit.txt` (prior commit for comparison).

## What Kilo should do next

1. Fix D1: no side effects on refusal.
2. Fix D3 in both `test-tgg-flow-phase49-f18.mjs` and
   `test-tgg-flow-phase48-concurrency.mjs`.
3. Keep F18 as a regression gate.
4. Address F4 stale-write, F7, F8 and F13; they remain independently failing.
5. Publish the exact commit; FreeBuff will certify `dd0c999` or its successor
   against this same harness, with no assertion changes.
