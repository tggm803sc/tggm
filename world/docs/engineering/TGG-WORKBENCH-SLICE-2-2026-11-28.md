# TGG Workbench — Slice 2: agents, tasks and the restore-preview fix

Date: 2026-11-28 · Baseline `089501e` · Implementation commit recorded in
`docs/acceptance/TGG-WORKBENCH-SLICE-2-2026-11-28.json`

## What this increment is

Two pieces of work on the existing Workbench foundation, without replacing it:

1. **The checkpoint restore preview now uses the store's own comparison.** Before
   this slice the preview computed its own diff in the view model while the store
   computed another one during restore, and the preview never mentioned workspace
   fields at all. Both now call one pure function, `planRestore`, in
   `src/workbench/contracts.js`; the preview renders that plan and the restore
   applies exactly it.
2. **Agent Studio: agent records and tasks.** An agent is a governed identity
   record. A task is an assignment with a stated lifecycle, an optional work
   order link, an approval step and a cancellation reason. Both live in the same
   versioned store and the same Engineering audit chain as workspaces and work
   orders, and both are records: **no runtime is connected and nothing executes.**

The slice-1 foundation is extended, not replaced: the store document moves from
version 1 to version 2 through a migration that adds two empty collections and
keeps every existing record.

## Composition

| Layer | File | Responsibility |
| --- | --- | --- |
| Contracts | `src/workbench/contracts.js` | agent/task shapes and status graphs, `planRestore`, store version support, payload version 2 |
| Execution boundary | `src/workbench/execution.js` | adapter registry, `executionBoundary()`, one refusal point `assertExecutionAvailable()` |
| Store | `src/workbench/store.js` | v1→v2 migration, agent and task records, task lifecycle, restore through `planRestore`, export |
| Service | `src/workbench/service.js` | audited agent/task mutations, `workbench.approve` gate, `requestExecution` refusal |
| View model | `src/workbench/workbench-model.js` | `checkpointDiff` (delegates to `planRestore`), task counts, agent ordering |
| Shell | `src/workbench/workbench.js` + `.css` | Agent Studio section, execution boundary panel, checkpoint preview workspace changes |
| Tests | `test/workbench-agents.test.js` | 9 new tests for migration, lifecycle, permissions, refusal and parity |

Shared change: one additive permission action, `workbench.approve`
(`reviewer`/`admin`), in `src/engineering/permissions.js`. ProjectForge and its
Console are untouched; TGG Flow stays frozen at `885da33`.

## Status ledger

| Area | Status | Evidence |
| --- | --- | --- |
| Restore preview and restore share one comparison | Complete | parity test compares preview plan, restore result and an empty post-restore plan |
| Store migration v1 → v2 | Complete | unit test on a hand-built v1 document; the browser's real v1 document migrated on first write |
| Agent registry (identity, role, capabilities, adapter declaration) | Complete | unit test; registered through the UI |
| Agent status (available / paused / retired) | Complete | paused agent refused for assignment (unit + UI) |
| Task records, work-order link, assignment | Complete | unit tests; full lifecycle observed in the browser |
| Task lifecycle | Complete | queued → assigned → in-progress → awaiting-approval → approved |
| Approval permission and denial audit | Complete | operator denied `workbench.approve`, status unchanged, denial recorded |
| Cancellation with a required reason | Complete | refused without a reason (unit + UI), applied with one |
| Execution adapter boundary | Complete *as a boundary* | `requestExecution` refuses with `execution_unavailable`; failure audited; UI states it |
| Execution itself | Not built | no runtime, no adapter connected, nothing claimed |
| Skills Library, tool adapter registry | Not started | next slice |
| GitHub Center, Build Studio | Not started | needs its own contracts and evidence |
| DevSpaces | Not started | separate workstream |

This supersedes the "Agent Studio … Not started" row of the slice-1 ledger.

## Checks actually run

| Check | Command | Result |
| --- | --- | --- |
| Workbench suites | `node --test test/workbench-*.test.js` | **26 tests, 0 failed**, exit 0 (17 before, 9 new) |
| Full suite | `npm test` | **1196 passed, 0 failed**, exit 0 (was 1187) |
| Production build | `npm run build` | exit 0, 5.31 s, `dist/workbench.html`, `dist/assets/workbench-SI166oNv.js` 80.86 kB (21.63 kB gzip) |

What the 9 new tests cover: slice-1 document migration (including "load does not
rewrite the document"); agent registration and audited lifecycle; paused,
retired and foreign-workspace agents refused for assignment; a paused agent
blocking a move without losing its assignment; cancellation reason required;
operator denied approval with a denial record; execution refused with no record
change and a failure audit; export carrying agents and tasks and still verifying
after a tamper; a stored task pointing at a missing agent, or cancelled without a
reason, rejected at load; and preview/restore parity in both directions.

## Browser evidence

Chromium, dev server on the chat origin, real store carried over from slice 1
(so this run began on a genuine version-1 document).

- [Agent Studio, 440 px](../../artifacts/evidence/workbench-agents-440.png)
- [Task board and slice boundary, 440 px](../../artifacts/evidence/workbench-tasks-440.png)

Observed in one continuous session:

- a slice-1 document loads readable at r5 with no agents or tasks and no error;
  Agent Studio shows five zero metrics and the execution boundary as unavailable;
- register agent "Harbour reviewer" (role `review`, capabilities
  `read-brief, draft-notes`) → store rewritten as **v2** with one agent and an
  `agent.registered` activity; Settings reads "v2 · migrated from v1";
- create task "Draft the release notes" linked to work order "Add intake form",
  unassigned → QUEUED, "Assign agent…";
- assign → ASSIGNED; Begin work → IN PROGRESS; Request approval → AWAITING
  APPROVAL with "Approval requested just now"; Approve → APPROVED with "Approved
  just now by local-owner";
- create "Archive the old mock"; Cancel… with no reason → STOPPED "Cancelling a
  task requires a reason." and the task stayed QUEUED; with a reason → CANCELLED
  and the reason shown on the card;
- pause the agent → card reads PAUSED, the task composer offers only "Leave
  unassigned", the card offers Set available / Set retired;
- export `harbour-notes-release-workbench-export.json`: 15,098 bytes,
  `tgg-workbench-export` v2, counts 2 work orders / 1 checkpoint / 1 agent /
  2 tasks (approved, cancelled) / 14 activities; the captured file bytes were
  verified in-page with the shipped `verifyExportDocument` → ok, no issues;
- audit chain: CHAIN VERIFIED, 40 records;
- reload: document v2, agent still paused, both task statuses preserved,
  14 activities, revision r14, seven sections;
- 440×879: no horizontal overflow (425/425), rail stacked 425×170, nav row
  scrolls (791 in 401), task cards 373 px in one column, one agent card;
- 1440×900: no horizontal overflow (1425/1425), rail 248×900 sticky, all seven
  nav items visible, five metrics in one row, two task cards per row at 546 px,
  both forms at three fields per row.

Not observed: a desktop screenshot (cloud screenshot framing stays at panel
width; desktop geometry was measured instead), Android or a non-Chromium engine,
a second browser profile, any execution, model call, tool call or provisioning
(none exists here), and the Skills Library (not built).

## Defects found and fixed during acceptance

1. **The restore preview could disagree with the restore** (reported before this
   slice). It recomputed a different diff in the view model and never showed
   workspace-field changes, which the store does apply. Both now use
   `planRestore`; the preview lists workspace fields it will change, and tests
   assert the preview updates and the applied result are the same plan.
2. **The primary form buttons did not submit.** `button()` always rendered
   `type="button"`, so clicking "Create workspace", "Add work order", "Capture
   checkpoint" (slice 1) or "Register agent", "Add task" did nothing; only
   pressing Enter submitted. All five primary buttons are now `type="submit"`.
   This was found by clicking in the browser, not by a unit test.

## Security and permissions

- One additive action, `workbench.approve` (reviewer, admin). Approval is not
  reachable through `moveTask`: `approved` and `cancelled` have their own methods
  with their own permission checks, so an operator cannot sign off work.
- Execution is refused before any record is written
  (`execution_unavailable`), and the attempt is written to the audit chain as a
  failure. There is no code path in the page that can start a process.
- A paused or retired agent cannot be assigned new work, and a task already
  assigned to a paused agent cannot be moved forward; the assignment record and
  reason survive.
- Agents, tasks and work orders are cross-checked at load: a task pointing at a
  missing agent, a missing work order or a foreign agent is refused with the raw
  text kept, not silently repaired.
- No secret fields, no tokens, no credentials. All user text is rendered with
  `textContent`.
- The local owner is still an unauthenticated bootstrap identity; these are local
  policy decisions, not an authentication or multi-tenant boundary.

## Known limitations

- Agents are records. They have no tools, no model call, no workspace and no
  file access; the adapter is declared and never connected.
- Task statuses are set by the operator. Nothing moves them, so a task marked
  "In progress" means recorded intent, not an observed run.
- Agents and tasks are workspace-scoped; there is no cross-workspace registry.
- Approved is terminal: there is no reopen path, by design for this slice.
- Single browser profile only: no accounts, no server, no sharing, no import.
- Skills Library, the tool adapter registry, GitHub Center, Build Studio,
  orchestration and TGG DevSpaces are not started.

## Recovery

- Branch `freebuff/767dbf7e4a43a86e1d6056d8`; code commit and evidence commit are
  recorded in the acceptance JSON.
- No new bundle: `artifacts/` is 3.2 GB against the 4 GiB checkpoint limit. The
  last verified bundle is `artifacts/backup/tggm-freebuff-5fdabdc.bundle`
  (106,552,602 bytes, SHA-256
  `d7d0ddb11d70d62becd64f6fcf48e10ffb51e946f291b1542278a7485efebc07`) and it does
  **not** cover this slice. A clean clone was not re-run for this increment.
- To run: `npm install`, `npm test`, `npm run build`, `npm run dev`, then open
  `/workbench.html`.
- Recovering an older local document: v1 documents load and migrate on the next
  write; an unreadable or newer document still blocks writes, keeps its raw text
  and is discarded only by the explicit reset in Settings.

## Post-acceptance review (same day, after the record above)

The numbers and browser observations above describe `2ea8bfd`. Reviewing the
agent and task slice afterwards found two state bugs and some dead code; those
changes are the commit that follows this note.

1. **A task sent back kept its approval request.** `awaiting-approval →
   in-progress` left `approval.requestedAt` set, so a returned task still showed
   "Approval requested …". Sending a task back now clears the request, asking
   again sets a fresh one, and approving the new request still records a decided
   approval. Covered by a new test.
2. **Requeueing a task kept its agent.** `assigned → queued` changed the status
   but left `agentId`, producing a queued task with an owner. The move now
   releases the agent, and it is allowed while that agent is paused so the record
   can be handed back at all. Covered by the same test.
3. Dead paths removed: `createTaskRecord`'s unused status/approval/cancel-reason
   parameters, `moveTask`'s unused `reason`, the full record rebuild
   `setAgentStatus` used to validate one status value, the unused `getAdapter`
   export and adapter `note` field, `executionBoundary().adapter`, and
   `taskProgress().byStatus`. The task card's nested status ternary became a
   lookup table.

Browser re-check: not repeated for these two state changes; they are store
behaviour, and the page renders whatever the store returns.
