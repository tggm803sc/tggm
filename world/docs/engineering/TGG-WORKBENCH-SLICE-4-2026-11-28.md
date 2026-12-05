# TGG Workbench — Slice 4: the ProjectForge link resolves

Date: 2026-11-28 · Baseline `f43d037` · Search follow-up `ba65f66` ·
Implementation commit `be32ba8`

## What this increment is

A work order could carry a `projectForgeProjectId`, and nothing anywhere could
say whether that project existed. The field was a typed string rendered as a
link to the Console — a reference that looked like evidence.

Slice 4 gives the reference a reader. Workbench now opens ProjectForge's own
durable store, lists the projects it actually holds, resolves a reference
against them, and shows the files, receipts and current structural validation
of the project it resolved. Linking is a real, audited mutation that refuses a
project ProjectForge does not have.

What did **not** change: no store version bump, no migration, no schema edit.
`workOrder.projectForgeProjectId` already existed and was already validated as
a reference; only its truth value became checkable. Existing documents load
byte-for-byte as version 3.

## The contract

`src/workbench/projectforge-link.js` imports `ProjectForgeStore` and reads it.
It is read-only on the ProjectForge side:

| Read | Source | Used for |
| --- | --- | --- |
| Projects | `listProjects()` | the catalog the form and cards choose from |
| Files | `listFiles(projectId)` | file count and per-file version, hash and mode |
| Receipts | `store.state.receipts` filtered by project | receipt count, generation mode, content hash, validation outcome |
| Structural validation | `validateProject(projectId)` | a live check of the generated source, not a stored claim |

Absent on purpose: `generateProject`, `rebuildFile`, `revertFile`,
`exportProject`. Workbench does not generate, rebuild, revert or export a
ProjectForge project. Those stay ProjectForge's own audited actions in its
Console, under its own permission (`projectforge.edit`), so the two products do
not grow a second path to the same write.

The link result is deliberately three-state:

| State | Meaning |
| --- | --- |
| `unlinked` | no reference recorded — a choice, not a failure |
| `verified` | the reference resolves to a project ProjectForge holds now |
| `missing` | the reference resolves to nothing — shown as broken, never repaired silently |
| `unavailable` | ProjectForge storage is unreadable, so nothing can be checked |

Refusals carry codes: `projectforge_project_not_found` when the project is
absent, `projectforge_unavailable` when the document cannot be read. Both leave
the work order exactly as it was and write no activity record; the shared audit
runner records the failed attempt.

## Composition

| Piece | Where | Behavior |
| --- | --- | --- |
| Catalog, evidence, resolver | `src/workbench/projectforge-link.js` (new) | pure reads over ProjectForge's store |
| `setWorkOrderProjectForge` | `src/workbench/store.js` | one transaction, one activity record, no-op when unchanged |
| `linkWorkOrderToProjectForge` | `src/workbench/service.js` | verifies the project, then writes; audits `workbench.workorder.projectforge-linked` |
| `readProjectForgeCatalog` / `readProjectForgeEvidence` | `src/workbench/service.js` | service-level access for the view |
| `projectForgeLinkState` | `src/workbench/workbench-model.js` | the three-state resolver, pure and tested |
| Catalog select, per-card link select, evidence chip, ProjectForge panel | `src/workbench/workbench.js` | what the browser shows |
| `workorder.projectforge-linked` | `src/workbench/contracts.js` | the new activity kind |

The create form now offers a select of real projects when any exist, and falls
back to the typed reference with an honest hint when none do or when
ProjectForge storage is unreadable. Each card shows `PROJECTFORGE VERIFIED`,
`PROJECTFORGE MISSING`, `PROJECTFORGE UNVERIFIED` or `NO PROJECTFORGE LINK`,
plus `n files · n receipts · latest validation passed|failed`, and a select that
can only choose a project that exists.

## Checks actually run

| Check | Command | Result |
| --- | --- | --- |
| Workbench suites | `node --test test/workbench-*.test.js` | **47 tests, 0 failed**, exit 0 (39 before, 8 new) |
| Full suite | `npm test` | **1217 passed, 0 failed**, exit 0 (was 1209) |
| Production build | `npm run build` | exit 0, 5.71 s, `dist/assets/workbench-Ybc7QE6P.js` 137.69 kB (34.98 kB gzip) |

The eight new tests in `test/workbench-projectforge.test.js` cover: the catalog
listing real projects newest-first with file and receipt counts; an unreadable
ProjectForge document reported as `unavailable` with a refused link; a verified
link recorded in activity and audit and surviving a reload with the audit chain
still verifying; an unknown project refused with the order untouched and no
activity written; clearing a link recorded as its own change and repeating it
recorded as no change; evidence carrying receipts with 64-hex content hashes and
a live validation whose checked+skipped counts account for every file; the four
link states; and a viewer denied with a `permission.denied` audit record.

Every one of them runs against the real `ProjectForgeWorkspace` in the same
in-memory browser, not against a hand-built mock of its records.

## Browser evidence

Workbench at `/workbench.html?v=4` in the live preview origin, with the store
that still holds the slice-2 document migrated to v3.

- **Seed:** `Harbour docs site` generated through ProjectForge's own
  `generateProject` in the page — 4 files, 4 receipts.
- **Catalog:** the ProjectForge panel read `PROJECTS 4 readable now`, and the
  create form's select listed all four real projects by name and id.
- **Create with link:** work order “Ship the harbour docs” created with the
  project selected; card showed `PROJECTFORGE VERIFIED · Harbour docs site ·
  4 files · 4 receipts · latest validation passed`; panel moved to `LINKED 1`.
- **Clear:** selecting “No ProjectForge project” returned the chip to
  `NO PROJECTFORGE LINK`, emptied the select and removed the files line.
- **Layout:** no horizontal overflow at 1440 px (scrollWidth 1425) or 440 px
  (scrollWidth 425).

## Limits, stated plainly

- A verified link is not proof that generation ran, and this slice does not
  claim one. The evidence shown is ProjectForge's own receipt record and a
  fresh validation of its source.
- Nothing here builds or tests a project. Build Studio still needs a runtime
  that executes commands and returns its own logs; until then Workbench claims
  no build.
- DevSpaces still has no runtime. The agent execution boundary from Slice 2 is
  unchanged and still refuses to pretend.
- The ProjectForge write path is reachable only from the ProjectForge Console.
  Cross-product generation from Workbench is deliberately not implemented.
