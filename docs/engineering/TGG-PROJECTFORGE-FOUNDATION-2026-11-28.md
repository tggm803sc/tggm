# TGG ProjectForge — data foundation

**Date:** 2026-11-28
**Baseline:** `2d41958` (VenueOS foundation closed)
**Code commit:** `3a99e2a` (shared audit runner; foundation at `9a158e8`)
**Status:** local data foundation. No UI, no Flow workflow and no existing product was modified.

## What this adds

`src/projectforge/` is a new Engineering product behind its own namespace,
`engineering.projectforge`. It owns projects, their files and the provenance of
every generated version — nothing else.

- **Projects** — name, summary, template, status, generation identity.
- **Files** — relative path, ordered version history, current content.
- **Receipts** — one per generated file version.
- **Models** — a registry that states what can and cannot generate.

The shared Engineering layer gained two additive entries: the
`engineering.projectforge` namespace and the `projectforge` event-type prefix,
plus two permission actions. Existing namespaces, events and permissions are
unchanged, and the Flow runtime is not imported anywhere in this module.

## Data flow

```text
ProjectForgeWorkspace
  ├─ ProjectForgeStore        tgg-projectforge:v1 (projects, files, receipts)
  ├─ EngineeringEventLog      tgg-engineering-events:v1  (projectforge.* events)
  ├─ EngineeringAuditLog      tgg-engineering-audit:v1   (hash-chained)
  └─ EngineeringProjectRegistry
       project → engineering-tgg-projectforge-<slug>
```

Audit accounting matches the VenueOS policy exactly: an accepted action writes
one domain record carrying its permission allow in `details.policy`; a denied
action writes one `permission.denied`; an authorised action that fails before
its domain record writes one failure record; an identical repeat writes
nothing.

## Generation is real, and it says what it is

The only working generator is the **deterministic TGG template engine**:

- `static-site` — `index.html`, `styles.css`, `app.js`, `README.md`.
- `react-vite` — `package.json`, `index.html`, `src/main.jsx`, `src/App.jsx`,
  `src/styles.css`, `README.md`.

The same name and summary always produce the same bytes. Receipts for template
generation record `generationMode: 'template'`, `model: null`, `provider: null`
and `usage: null`. No token count, cost, model name or provider is invented.

The model registry lists three entries and only one is available:

| Model | Kind | Status | Reason |
| --- | --- | --- | --- |
| `tgg-native-template` | deterministic | **available** | TGG templates; not a language model |
| `tgg-local-endpoint` | language model | unavailable | no local inference endpoint configured |
| `google-ai-studio` | language model | unavailable | optional; no key or adapter connected |

Requesting an unavailable model throws `model_unavailable` with the real reason
and writes one failure record. There is no silent fallback to a different model.

## Selective rebuild, receipts and rollback

`rebuildFile` writes exactly one file:

- `content` supplied → `generationMode: 'manual'`, caller-attributed, `model:
  null` (no model produced the edit).
- no content, path exists in the project template → deterministic re-render,
  `generationMode: 'template'`.
- the remaining project files are untouched: same bytes, same version count.

The receipt records project, path, file version, previous version, generation
ID, mode, model/provider/usage (null unless genuinely reported), content SHA-256
and length, instructions, the files it imports, and the structural validation
result. `revertFile` restores an earlier version as a **new** version, so the
history is never rewritten.

Dependency impact is computed from real relative imports (`from`, `import`,
`import()` and `require()`), including transitive dependents, and is returned to
the caller without rewriting them.

## Validation and export

`validateSource` is a structural check, not a compiler: strict `JSON.parse` for
`.json`, and a delimiter/string/comment scan for JavaScript, TypeScript and CSS
that reports line and column. HTML, Markdown and text are deliberately skipped
and the result says `check: 'skipped'`. A deliberate missing brace is detected,
stored with its receipt (`validation.ok: false`), and clears after a corrected
rebuild.

`exportProject` returns portable JSON (`tgg-projectforge-export`, version 1)
with the project, every file's current content, versions, receipt IDs and an
export hash, plus an audit record. Credential-shaped paths (`.env`, `.env.*`,
`*.pem`, `*.key`, `id_rsa`, …) cannot be written in the first place, so there is
nothing secret in the store for an export to filter.

## Verification

```bash
node --test test/venueos.test.js test/projectforge.test.js   # 31 passed / 0 failed
node --test test/engineering*.test.js                        # 67 passed / 0 failed
npm test                                                     # 1165 passed / 0 failed
npm run build                                                # passed in 5.08 s
git diff --check                                             # clean
```

The 15 ProjectForge tests cover template determinism and receipt honesty, path
and secret guards, persistence and reload, single-file rebuild with untouched
siblings, syntax-error detection and correction, deterministic template
regeneration, revert history, unavailable-model failure auditing, export
contents and hash, viewer denial, generation idempotency, storage rollback,
corrupt workspace safety, audit reconciliation and namespace registration.

## Shared audit runner (`3a99e2a`)

VenueOS and ProjectForge had identical copies of the denial, failure and
audit-write logic. They now share `src/engineering/audited-action.js`:

- `runAuditedAction` authorises, writes one denial and throws, or runs the step
  and writes one failure record before rethrowing.
- `createAuditWriter` is the single audit write path; a failed write is reported
  through the product's `auditError` and never retried or queued.
- `auditPolicy` and `auditFailure` build the `details` block once.

The per-product fallback failure code is unified as `action_failed`; coded
errors such as `venueos_storage_failed`, `event_capacity_exceeded` and
`model_unavailable` are unchanged. Two unreachable branches were removed with
the refactor: the export-time secret filter (nothing secret can be stored) and
the revert duplicate branch (revert always allocates a fresh generation id).

## Not implemented

- No ProjectForge console, page or route. This is the data foundation only.
- No AI code generation: no provider adapter is connected and none is claimed.
- No `npm install`, build execution, test runner, preview server or browser
  preview. Validation is structural and says so.
- No ZIP archive writer; export is JSON containing real source files.
- No Git repository, commit or push integration.
- No Flow workflow for generation jobs; Flow stays frozen.
- No hosted authentication, multi-user identity or distributed storage.

## Boundaries

Local single-writer workspace, one JSON document, injectable storage. The audit
chain proves local integrity only, not authenticated identity. Receipts contain
no file content and no credentials; content lives in the version history and in
an export the caller explicitly requests. "Generated" here means "produced by a
deterministic TGG template or a caller-supplied edit", never "an AI wrote this".
