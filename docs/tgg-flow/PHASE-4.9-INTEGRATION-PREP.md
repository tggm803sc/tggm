# Phase 4.9 — integration preparation

Scope: FreeBuff's side only. Kilo's branch is untouched. Nothing here certifies
real L1 integration; the installation-mutex branch is still unpublished.

## What exists now

| Piece | Path | Status |
| --- | --- | --- |
| L1 contract (acquire/verify/release/status, fencing, ordering) | `docs/tgg-flow/FREEBUFF-L1-MUTEX-CONTRACT.md` | DONE |
| L1 adapter + machine-readable status | `scripts/tgg-flow-l1-adapter.mjs` | DONE; test-double verified |
| Repeatable certification command | `scripts/certify-tgg-flow.mjs` | DONE |
| Shared-objective end-to-end test | this document, section 4 | SKETCH — blocked at L1 |

## 1. Adapter usage

```bash
# Honest default: no mutex, no ownership claimed, exit 2 (blocked)
node scripts/tgg-flow-l1-adapter.mjs status

# Contract self-check against the test double, exit 0 on 9/9
node scripts/tgg-flow-l1-adapter.mjs selfcheck
```

Status shape (abridged):

```json
{ "ok": false, "contract_version": "1.0.0",
  "provider": { "kind": "unavailable", "production": false },
  "state": "unavailable", "lock": null, "conflicts": [],
  "verification": { "verified": false, "reason": "freebuff_installation_mutex_not_published" },
  "journal": { "path": "/tmp/tgg-l1/journal.jsonl", "entries": 0 } }
```

Providers:

- `unavailable` (default) — refuses with `L1_UNAVAILABLE`; this is what every
  caller sees until the real mutex exists.
- `test-double` — local file lock used only to exercise the contract. Requires
  `TGG_L1_ALLOW_TEST_DOUBLE=1`, reports `production: false`, keeps its own
  journal. **Never** reported as integration.
- `real` — placeholder for the published FreeBuff mutex; currently returns
  `L1_UNAVAILABLE` with `reason: real_provider_not_implemented`.

Test roots come from `TGG_L1_ROOT` (default `os.tmpdir()/tgg-l1`). No `/data`,
no root, no fixed absolute paths.

## 2. Certification command

```bash
node scripts/certify-tgg-flow.mjs \
  --with-verifier --with-probe \
  --flow-dir artifacts/kilo48full/tgg-flow \
  --commit 7255641 \
  --out docs/tgg-flow/evidence
```

It writes `certification-<timestamp>.txt` with the commit, host, uid, temp root,
per-assertion output and the four-category summary. Exit codes: `0` all
required categories pass, `1` any failure, `2` any blocked category.

Optional: `--kilo-dir <tree> --with-kilo-suite` runs Kilo's own suite and keeps
it in category A (never joint evidence). `--tmp <dir>` overrides the temp root;
`--json` prints a machine-readable summary.

Observed run at `7255641`:

```
L1-contract      PASS      9/9 contract assertions, test-double only
A-kilol-only     NOT RUN   Kilo Phase 4 suite; never treated as joint certification
B-independent    FAIL      15/26 checks passed, 11 failing
C-joint-lock     FAIL      core 9/11 · extended 10/15
D-real-joint     BLOCKED   provider=unavailable, production=false
failures=2 blocked=1
Phase 5: NO-GO
```

## 3. Ordering and journal invariants (enforced by design, checked in review)

1. L1 acquired before L2 is requested; if L1 refuses, L2 is never requested.
2. L2 released before L1 on the way out.
3. The L1 critical section performs no HTTP call into TGG FLOW.
4. Both layers journal separately: L1 to its own JSONL, TGG FLOW to
   `journal/` + `events/`. No evidence file is written into TGG FLOW's
   transaction journal.
5. Every protected write carries the token/generation it was authorized under.

## 4. Shared-objective harness (sketch)

Target scenario, one script, separate processes, temp storage:

| # | Step | Owner | Blocked today by |
| --- | --- | --- | --- |
| 1 | Submit one objective to TGG FLOW (`POST /v1/flow/execute`) | Kilo | — |
| 2 | Decompose into dependency-ordered tasks | Kilo | — |
| 3 | Acquire project lock L2 | Kilo | — |
| 4 | FreeBuff acquires **real** L1 before its protected mutation | FreeBuff | unpublished mutex |
| 5 | Both agents execute assigned tasks in separate processes | both | step 4 |
| 6 | Outputs persisted and independently re-read | FreeBuff | — |
| 7 | Evidence recorded against the correct task IDs | Kilo | — |
| 8 | Release L2 then L1, verify both free | both | step 4 |
| 9 | SIGKILL + restart, verify durable state and recovery | both | step 4 for L1 half |
| 10 | Audit: no orphaned tasks, executions or locks | FreeBuff | — |

Design rules for the implementation:

- Each agent is a separate OS process; the driver never fakes an agent's work.
- All state lives under a `mkdtemp` root; nothing writes to `/data` or the
  installation itself.
- Steps 1–3 and 6–7 can run today and are worth running on every commit; they
  catch planning, lock and evidence regressions independently of L1.
- Step 4 must fail closed: if L1 is `unavailable`, the scenario stops and
  reports BLOCKED, never a partial pass.
- Step 10 re-reads state from disk (not from the API's own summary) and asserts
  zero orphaned executions, zero held locks, zero tasks left `running`.
- A run counts only when categories A, B, C and D all pass in the same run and
  the audit in step 10 is clean.

## 5. Remaining risks

- **D1 (execution leak) is still live** at `7255641`: a refused execute persists
  an execution. This also means step 10 will legitimately fail today whenever an
  execute is refused; that is a Kilo defect, not a harness bug.
- F13's recovery and F18's takeover remain broken, so step 9 (restart) cannot
  pass yet even with a real L1.
- The test double proves the contract's own logic only. Any claim of integration
  before `provider.production === true` is false.
