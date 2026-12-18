# TGG FLOW lock mutation-guard diagnostics and recovery runbook

**Status: Operational design. Read-only diagnostics first; no automatic guard deletion.**

## Purpose

A per-resource `*.mutation.guard` prevents concurrent destructive L2 lock operations. A crashed process can leave a guard behind. This runbook prevents an operator or cleanup job from deleting a guard while a mutation may still be in progress.

## Diagnostic output contract

A future read-only diagnostic command should report, without modifying files:

- normalized resource key and exact guard path;
- guard existence, parsed owner PID, operation, creation timestamp, and age;
- guard parse/read errors (never silently interpret malformed data as stale);
- corresponding lock record owner, fencing token, expiry, and record parse/read errors;
- process-host/container identity where available;
- whether the PID can be checked in the same PID namespace;
- recommendation: `no_guard`, `active_or_unknown`, `stale_candidate_requires_operator`, or `corrupt_requires_operator`.

Never print credentials, tokens beyond a redacted suffix, or environment secrets. A PID match is meaningful only in the same host/PID namespace; a missing PID is not proof of safety in a different container or host.

## Safe manual recovery

1. Stop or drain new mutations for the affected resource using the service's normal operational controls.
2. Identify the process/container/host that created the guard. Confirm it is stopped, not merely unreachable from the operator's current namespace.
3. Inspect the guard and lock record together; preserve copies and timestamps for the audit trail.
4. Confirm no active mutation can still be executing and no replacement lock was written while the guard existed.
5. Have a second operator review the evidence for production data.
6. Remove only the exact stale guard path, record who approved it, why it was safe, and the before/after lock state.
7. Restart/retry the original operation and verify the current lock owner and fencing token remain correct.

If any step is uncertain, do not remove the guard. Escalate and leave the resource fail-closed.

## Automated behavior requirements

- Existing code must continue to fail closed with `lock_mutation_in_progress` when a guard exists.
- Do not add age-only garbage collection. Age is a clue, not proof that the holder is dead.
- Do not delete guards based solely on PID absence unless host and PID namespace identity are proven.
- Any future automated reclamation requires a robust lease/heartbeat protocol whose own failure modes are tested; a plain file guard cannot safely self-certify its holder as dead across hosts.
- Add read-only diagnostics before any cleanup capability. Keep cleanup a separately authorized, audited action.

## Scope boundary

This is TGG FLOW local L2 filesystem coordination only. It does not establish FreeBuff L1 ownership or cross-device serialization. The FreeBuff L1 integration gate remains independently blocked until an actual provider is connected and certified.
