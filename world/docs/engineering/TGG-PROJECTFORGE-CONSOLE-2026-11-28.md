# TGG ProjectForge — Console increment

**Date:** 2026-11-28  
**Baseline:** `9b87521`  
**Code:** `a8bb458`  
**Review:** `5fdabdc`  
**Scope:** Phase 1 of the ProjectForge platform brief — a working console over the existing engine.

## What shipped

`projectforge.html` plus three modules in `src/projectforge/`:

| Module | Role |
| --- | --- |
| `console-model.js` | Pure helpers: template recommendation, preview document assembly, read-only command console, path ordering |
| `console.js` | The console UI and its delegation to `ProjectForgeWorkspace` |
| `console.css` | Console styling, dark navy with electric-blue and violet accents |

`vite.config.js` gains `projectforge: 'projectforge.html'` as a build input. No existing page, service, store, template, router, validator or audit module was modified.

## Views

- **Dashboard** — projects, file and generation counts, audit record count, structural check per project.
- **New project** — name, description, deterministic template recommendation with its reason, template override, reference image listing.
- **Code workspace** — file explorer, editor, live structural check, save and rebuild, re-render from template, command console.
- **Preview** — desktop and mobile widths, static projects inlined into a sandboxed frame.
- **History** — every version of a file with its mode, receipt id and content hash, and revert-as-a-new-version.
- **Export** — audited export, export hash, JSON download.
- **Settings** — project identity, owner and role, audit chain verification, model registry, boundaries.

## Where the truth is enforced

The console adds no generation, storage, validation or audit code. Every write goes through `ProjectForgeWorkspace`, so:

- a generated project still writes one receipt per file with `model`, `provider` and `usage` set to `null`;
- a save is a selective rebuild of one file;
- a revert appends a new version instead of rewriting history;
- an export appends a `projectforge.export` audit decision;
- a denial or a failure is still one `permission.denied` or one failure record.

The console states its limits in the page:

- **No model.** The description is the project summary and drives the template suggestion; nothing is generated from the words.
- **No bundler or execution.** React projects are listed with their entry files and a reason, never a fake page. Static projects are inlined from their stored files into a sandboxed iframe.
- **No process.** The command console answers `help`, `ls`, `cat`, `history`, `validate`, `project` and `clear` from the project store.
- **No accounts, sharing, integrations or deployment.** Settings names them as absent rather than simulating them.

Reference images selected in the wizard are listed by name, type and size and are never uploaded or analysed.

## Verification

```
node --test test/projectforge-console.test.js                     # 5 passed
node --test test/projectforge-console.test.js test/engineering*.test.js \
  test/venueos.test.js test/projectforge.test.js                  # 103 passed / 0 failed
npm test                                                          # 1170 passed / 0 failed
npm run build                                                     # exit 0, 5.69 s at a8bb458, 5.79 s at 5fdabdc
```

The five console tests pin the parts that would otherwise drift: template recommendation, preview inlining, the refusal for React and for a project without `index.html`, path ordering plus `ls`/`cat`/`project` output, and `validate` reporting with unknown-command handling.

### Browser run

On the chat dev-server preview origin, in a real browser:

1. the empty-state dashboard rendered with no console errors;
2. creating "Harbour Notes" from a plain-English description wrote 4 files with 4 receipts;
3. the description suggested `react-vite` and said why;
4. the preview inlined `styles.css` and `app.js` into a 1623-character sandboxed document, and the frame rendered the project name, summary and a working **Add item** button;
5. saving an edited `app.js` recorded `v2` with mode `manual` and 0 impacted files;
6. `ls` in the console listed `app.js v2` and the rest at `v1`;
7. history showed `v2 manual current` and `v1 template` with a Restore action.

Second pass, covering the paths the first run skipped:

8. export produced `harbour-notes-projectforge.json` — 3357 bytes, 4 files, keys `format`, `version`, `exportedAt`, `project`, `fileCount`, `files`, `exportHash`, `projectId` — and the `exportHash` `78ca3316…b2ff` matched the value shown in the page;
9. restoring `v1` wrote `v3` with mode `revert`, kept `v2` and `v1`, removed the edited comment from the current content and reported the new version;
10. creating a second project and switching the picker changed the breadcrumb, the file list and the open editor to the other project;
11. at 440 px the dashboard, code workspace and preview had no horizontal overflow (`scrollWidth` 425 against 440), the hero stacked, the rail became a horizontal nav and the editor stayed 399 px wide;
12. at 1440 px the rail was a full-height column, the metrics used four columns and `scrollWidth` equalled the viewport.

The download itself was not saved through the browser's download shelf: the anchor's `download` name and its blob payload were inspected in-page. Touch gestures and Android hardware behaviour were not exercised.

## Review fixes

Reading the console again with fresh eyes found defects the first browser run did not reach:

- **A populated store looked empty on load.** `projectId` started null, so the page showed the “create the first project” hero even with projects stored. It now selects the first project, and the empty state only appears when the store is actually empty.
- **The wizard lost its contents.** Any re-render — including the one on submit — rebuilt the fields from scratch. Name, description, template choice and the reference list now live in state and survive.
- **`validate` could lie.** When the command console computed the report itself it had no top-level verdict and printed “passed” regardless. It now derives the verdict from the files that were checked; both branches are pinned by tests.
- **Repeated store reads.** The code workspace re-read the whole snapshot once per file. One snapshot per paint now serves the view.
- **Shared file selection.** History and the editor used the same `path`, so browsing versions silently moved the editor. History has its own selection and a picker instead of a button per file.
- **Mobile tables.** Hidden columns left orphaned cells and the nav showed a scrollbar. Mobile rows now reduce to the two meaningful columns, the header row is hidden, and the nav scrollbar is suppressed.
- **Same-named projects** are disambiguated in the picker with a template and id suffix.

## Deliberately not built

Phases 2–12 of the brief — AI generation, dependency installation, isolated execution, visual prototyping, databases, sharing and testing, workspaces, integrations, deployment, business and revenue — are not part of this increment and are not claimed. The console is the surface they will attach to.

## Delivery

Nothing pushed. Nothing deployed. TGG Flow remains frozen and unimported.
