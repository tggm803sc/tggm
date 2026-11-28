# TGG ProjectForge — Console increment

**Date:** 2026-11-28  
**Baseline:** `9b87521`  
**Code:** `a8bb458`  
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
npm run build                                                     # exit 0, 5.69 s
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

Not exercised in the browser: the export download, revert, switching between projects, and the mobile viewport layout.

## Deliberately not built

Phases 2–12 of the brief — AI generation, dependency installation, isolated execution, visual prototyping, databases, sharing and testing, workspaces, integrations, deployment, business and revenue — are not part of this increment and are not claimed. The console is the surface they will attach to.

## Delivery

Nothing pushed. Nothing deployed. TGG Flow remains frozen and unimported.
