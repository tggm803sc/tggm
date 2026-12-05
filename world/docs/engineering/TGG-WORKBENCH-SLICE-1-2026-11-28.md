# TGG Workbench — Vertical slice 1

Date: 2026-11-28 · Baseline `98d68fe` · Implementation `1168229` · Evidence record
`docs/acceptance/TGG-WORKBENCH-SLICE-1-2026-11-28.json`

## What this increment is

A working platform shell for TGG Workbench over one versioned local store. It
does what a planner needs and nothing it cannot yet prove:

- **Workspace records** — name, summary, mission, default branch, optional
  ProjectForge reference, active/archived lifecycle.
- **Work-order board** — six columns, priority, owner, brief, and a status graph
  the store enforces. Blocked always requires a stated reason; archived
  workspaces refuse new work.
- **Checkpoints** — an immutable capture of the workspace fields and every work
  order, hashed with SHA-256, individually verifiable, restorable forward-only.
- **Activity history** — one append-only record per accepted change, with a
  monotonic sequence, actor and details.
- **Local persistence** — one JSON document at `tgg-workbench:v1`, transactional,
  with rollback on a failed write and explicit recovery for an unreadable store.
- **Export** — a self-verifying JSON document (hash covers the payload as
  written) and a download.
- **Audit** — every mutation is one audited action on the shared Engineering
  chain; denials and failures are written by the shared runner.

It is deliberately **not** an execution product. No code runs, no environment is
provisioned, no model is called, no repository is touched and no deployment
happens in this slice.

## Composition

| Layer | File | Responsibility |
| --- | --- | --- |
| Contracts | `src/workbench/contracts.js` | record shapes, status graph, limits, digest and export verification |
| Store | `src/workbench/store.js` | versioned document, transactions, activity, checkpoints, export payload |
| Service | `src/workbench/service.js` | audited mutations through the shared Engineering runner |
| View model | `src/workbench/workbench-model.js` | board grouping, progress, restore diff, time labels |
| Shell | `src/workbench/workbench.js` + `.css` | six sections, forms, board, checkpoint review, settings |
| Entry | `workbench.html` | own page, own Vite input |

Shared changes are additive: four permission actions in
`src/engineering/permissions.js`, the Vite input, and a comma-separated
`TGG_PREVIEW_HOSTS` option (no hostname is committed). The ProjectForge engine
and Console are untouched; TGG Flow stays frozen at `885da33`.

## Status ledger

| Area | Status | Evidence |
| --- | --- | --- |
| Platform shell and navigation | Complete | six sections, 440 px and 1440 px runs |
| Workspace model and lifecycle | Complete | store and service suites; browser archive/board flow |
| Work orders and status validation | Complete | transition graph; refused-block test in browser and unit test |
| Checkpoints, digest, restore | Complete | digest verification and restore observed in browser |
| Activity history | Complete | sequence and filters; records shown after reload |
| Local persistence and recovery | Complete | reload run; corrupt-document block and two-step reset observed |
| Export | Complete | download read back and verified in-page |
| Audit integration | Complete | chain verified, 20 records |
| Work order → ProjectForge handoff | Partial | recorded reference and link only; no API call |
| Agent Studio, Skills Library, tool adapters | Not started | next slice of workstream 3 |
| GitHub Center, Build Studio | Not started | needs its own contracts and evidence |
| Execution / DevSpaces runtime | Not started | separate workstream |

## Checks actually run

| Check | Command | Result |
| --- | --- | --- |
| New suites | `node --test test/workbench-*.test.js` | 17 tests, 0 failed |
| Permissions + console regression | `node --test test/engineering-permissions.test.js test/projectforge-console.test.js` | 9 tests, 0 failed |
| Full suite | `npm test` | **1187 passed, 0 failed**, exit 0 (was 1170) |
| Production build | `npm run build` | exit 0, 5.47 s, `dist/workbench.html` + 53.57 kB chunk (15.55 kB gzip) |

The 17 new tests cover: persistence and reload, status validation and refusals,
archived-workspace refusal, transaction rollback on storage failure, corrupt and
newer-document handling, dangling-record rejection, export contents, audited
successes, viewer denial, invalid-move failure audit, checkpoint capture and
tamper detection, forward-only restore with skipped work orders, reviewer-only
restore, export verification (including a tampered payload), and the pure view
helpers.

## Browser evidence

Run in Chromium at 440×879 and 1440×900 (desktop geometry measured with
Playwright because the cloud screenshot framing stays at panel width).

- [Command Center, 440 px](../../artifacts/evidence/workbench-command-440.png)
- [Work-order board, 440 px](../../artifacts/evidence/workbench-board-440.png)

Observed: empty store with no seeded data → create workspace → add work orders →
move to in-progress (only legal moves offered) → blocked without reason refused
with the draft kept → blocked with reason → checkpoint with verifiable digest →
review → restore preview → restore applied → checkpoint retained → export
downloaded and verified → audit chain verified → reload persists and
auto-selects → corrupt document blocks writes and resets only on explicit
confirmation → workspace rebuilt through the UI.

Not observed: Android hardware or a second browser engine; a 1440 px screenshot;
any execution, model, GitHub or deployment behaviour (none exists here).

## Defects found and fixed during acceptance

1. **Export hash did not cover the file.** The hash was computed before the
   `exportHash` field was added, so nobody could verify the download. Export is
   now `{ format, version, algorithm, exportHash, payload }` with the hash over
   `payload` exactly as written; verification is `verifyExportDocument`.
2. **A refused block erased the typed reason.** The draft is now kept until the
   move succeeds.
3. **Mobile nav hid five of six sections** because each button kept `width:100%`
   inside a horizontal scroller. Buttons are natural width, the row scrolls and
   its scrollbar is hidden.
4. **"1 work orders"** in the restore preview; counts are pluralised.

## Security and permissions

- Four additive actions: `workbench.read`, `workbench.manage`,
  `workbench.restore`, `workbench.export`.
- Restore requires `reviewer` or `admin`; an operator is denied and the denial is
  audited with no domain change (tested).
- A denied or failed action leaves the board unchanged and appends exactly one
  audit record.
- No credentials are accepted or stored anywhere in Workbench; there are no
  secret fields. User text is rendered with `textContent`, never `innerHTML`.
- The local owner is explicitly unauthenticated. These are local policy
  decisions, not an authentication or multi-tenant boundary.

## Known limitations

- Work orders are planning records; there is no execution, build, test or preview.
- A work-order ProjectForge reference is a link, not a read of the ProjectForge
  store, and it does not prove a project exists.
- Restore does not delete or re-create work orders: removed ones are reported as
  skipped, later ones are left alone.
- Export is one-way; there is no import.
- Single browser profile only; no accounts, roles from a server, or sharing.
- The rest of workstream 3 and workstreams 1, 2, 4, 5 and 6 are untouched by this
  increment. TGG DevSpaces is not started.

## Recovery

- Branch `freebuff/767dbf7e4a43a86e1d6056d8`, implementation `1168229`, evidence
  commit recorded in the acceptance JSON.
- No new bundle was cut: `artifacts/` is 3.2 GB against the 4 GiB checkpoint
  limit. The last verified bundle is
  `artifacts/backup/tggm-freebuff-5fdabdc.bundle` (106,552,602 bytes, SHA-256
  `d7d0ddb11d70d62becd64f6fcf48e10ffb51e946f291b1542278a7485efebc07`, covers
  `5fdabdc`). A clean clone was not re-run for this increment.
- To run: `npm install`, `npm test`, `npm run build`, `npm run dev`, then open
  `/workbench.html`.
- To recover from a bad local document: the page refuses writes, Settings shows
  the raw text, and only "Discard unreadable store…" (confirmed) removes it.

## Next slice

The remaining workstream-3 items build on this store rather than beside it:
Agent Studio and task records, the Skills Library, the tool adapter registry,
GitHub Center and Build Studio integration — each needing its own contracts and
evidence, and none of them claimable from this shell.
