# Defect brief for Kilo — F16–F20

Verified against `4516f43` (`fix(tgg-flow): Phase 4.7 audit remediation F1-F8`).
Harness: `scripts/verify-kilo-remediation.mjs` and `scripts/verify-joint-locks.mjs`.
All five are reproducible on a scratch `TGG_FLOW_ROOT`; none requires FreeBuff.

---

## F16 — recovery races live transactions (High)

**Expected:** recovery runs once per process, or under a lock, and never touches a
transaction that is being written (C9).
**Observed:** `WorkflowStore.init()` calls `journal.recover()` on every store
operation, with no once-only guard. Two concurrent acquires can have one request's
recovery move or delete the other's in-flight `journal/txn-*.json`, so `commit`
fails with `ENOENT` and the caller gets `500`.

**Reproduce**

1. Start the server on a scratch root.
2. Run the joint probe, which races two agents per round:
   `TGG_FLOW_DIR=<tree>/tgg-flow node scripts/verify-joint-locks.mjs`
3. Watch the contention block: intermittently one agent returns
   `500 ENOENT ... journal/txn-<id>.json` while the other returns `200`.
   Observed in roughly one run in three (12 rounds each).

**Fix:** memoize `init()` behind a promise, or run `recover()` under a journal
lock and skip transactions whose `started_at` is recent. Do not call `recover()`
from `journal.commit()`.

---

## F17 — task writes are not fenced (High)

**Expected:** a writer whose lock was taken over must not mutate state; C6 requires
ownership to be provable at the point of mutation.
**Observed:** `PATCH /v1/flow/tasks/:id` accepts a stale `fence_token` from an
agent that no longer holds the lock. The task is stored as `completed`. `fence_token`
is checked only on lock/lease release.

**Reproduce**

1. `POST /v1/flow/locks/acquire` `{resource:"tgg-world:x", agent_id:"agent-a", ttl_ms:900, fence_token:"tok-old"}`.
2. Wait past `expires_at`; remove `locks/tgg-world:x.json` and acquire the same
   resource as `agent-b` (takeover is broken, see F18, so force it).
3. `PATCH /v1/flow/tasks/<id>` `{agent_id:"agent-a", status:"completed", fence_token:"tok-old"}`.
4. Observed `200`; `GET` shows `status: "completed"`. Expected `403/409`.

**Fix:** require `fence_token` on every protected mutation and compare it with the
current lock for the task's project; reject when the caller is not the current
fence holder.

---

## F18 — a dead holder's expired lock can never be recovered (High)

**Expected:** a lock may never be taken from a provably live holder, but a dead
holder's lock must become recoverable (C6).
**Observed:** the compare-and-steal path opens the lock file with `wx` while that
file still exists, so it always hits `EEXIST` and returns `409 lock_held`.
`stolen: true` is unreachable. Nothing removes an expired lock file, so a crashed
agent wedges its project until an operator deletes the file by hand.

**Reproduce**

1. `POST /locks/acquire` `{resource:"tgg-world:d", agent_id:"agent-a", ttl_ms:900, fence_token:"tok-a"}`.
2. Wait past `expires_at`.
3. `PATCH /v1/flow/agents/agent-a` `{status:"offline"}`.
4. `POST /locks/acquire` `{resource:"tgg-world:d", agent_id:"agent-b", ttl_ms:60000}`.
5. Observed `409 lock_held`, lock still `locked_by: agent-a`, `expired: true`,
   forever. With the holder online the same `409` is correct; offline it is a wedge.

**Regression evidence:** at `6d91bd8` the steal path worked, so an offline
holder's expired lock *was* recoverable (that check passed). `4516f43` made
takeover impossible for every holder while making live-holder protection pass.
The fix is to gate takeover on liveness, not to disable it.

**Fix:** delete/rename the expired file before the `wx` attempt, or open `wx` after
`fs.rm` under a compare step keyed by `lock_id`; gate takeover on the holder's
agent status or a stale heartbeat, so a live holder is still never displaced.

---

## F19 — duplicate submissions create several tasks and return 500s (High)

**Expected:** one idempotency key yields exactly one task; duplicates return the
existing task or `409` (C8).
**Observed:** `createTask` checks the key, writes the task, then records the key.
Concurrent callers all pass the check and each create a task; the loser of the
key write ignores `created:false`. 12 concurrent identical submissions produced
7 distinct task ids, 12 stored tasks, and 5–6 `500` responses (F16's race on top).

**Reproduce**

1. Create an execution.
2. Fire 12 concurrent `POST /v1/flow/tasks` with the same
   `idempotency_key:"k"`, same `execution_id`, `project_id:"p"`.
3. `GET /v1/flow/tasks?execution_id=<id>` — more than one task with that name,
   several `500` responses.

**Fix:** create the idempotency key with `O_EXCL` *first* and gate task creation on
winning that create; on `EEXIST`, read the record and return its `task_id`
(or `409` while the winner is still writing).

---

## F20 — permissions default to allow (Medium)

**Expected:** a protected resource is mutated only by an authorised agent; C6/C10
imply a mutation is attributable to its owner.
**Observed:** `checkPermission` returns `{allowed:true, reason:'default_allow'}` for
any registered agent. Registration is self-service (`POST /v1/flow/agents`), so any
agent can mutate any project's tasks; only unregistered callers and explicit
`deny` entries are blocked. There is no ownership or assignment scoping.

**Reproduce**

1. Register `supervisor` and `stranger`.
2. Create a task with `project_id:"p8"`, `agent_id:"supervisor"`.
3. `PATCH /v1/flow/tasks/<id>` `{agent_id:"stranger", status:"running"}`.
4. Observed `200` and the task changes. Add an explicit `deny` grant and the same
   call returns `403`, which isolates the default as the cause.

**Fix:** default to deny for resources that carry an owner (project, task,
execution); allow only the owner/assignee, or an explicit `allow` grant. Keep
`admin` closed unless granted.

---

## Suggested order

F16 and F19 share the journal/idempotency path and should be fixed together; F18
is the smallest self-contained change; F17 depends on deciding the fence-token
propagation model; F20 is a policy change that will break clients relying on
default allow. F10–F15 remain open and are not covered here.
