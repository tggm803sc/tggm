# TGG Visual Intelligence — Roadmap

## Phase 0 — Foundation
Product identity, feature map, architecture, security policy and integration map. No existing project boundary changes; no mandatory external API key.

## Phase 1 — Project Lens and diagnostics

**Implemented slice (PR #111):** a pure, read-only snapshot normalizer maps TGG Projects registry rows to TGG Source repository branch/revision evidence, normalizes explicit service health, marks missing evidence `unknown`, and recursively redacts credential-shaped fields/values. Deterministic Node tests cover linked/unlinked projects, missing health, and redaction. This is a library + test slice, not yet a live HTTP dashboard or connected runtime.
Read-only project registry and branch/revision overview; file/path search via existing source APIs; normalized build/test logs; service/adapter health; Android-friendly status and review views.

**Implemented Code Doctor slice (PR #111):** deterministic supplied-log parsing for GCC/Clang-style, MSVC, TypeScript, Java, Kotlin, Go, Python traceback and common test-runner errors; duplicate grouping, bounded evidence, secret redaction and cautious heuristic hints. Available through the TGG Agent analysis endpoint. No build/test command execution, automatic fixes or provider calls are included in this slice.

**Gate:** project-scope tests, offline/unknown-state tests, secret-redaction tests and deterministic API tests.

## Phase 2 — Navigator and incremental index

**Implemented slices (PR #111):** a read-only Navigator exact-text search delegates to TGG Source Git search and returns file/line evidence. A second slice adds deterministic fuzzy path ranking over the TGG Source tree, with exact/basename, prefix, substring and subsequence scoring plus extension filters and bounded results. Both reuse authoritative Source data and have unit/live integration coverage; neither persists a duplicate index. Symbol navigation and incremental indexing remain future work.
Content-hash file index; JS/TS and JSON/Markdown symbol providers first; C++/Unreal provider only after parser/toolchain verification; semantic definitions/references only where supported.

**Gate:** stale-result tests, large-fixture performance budget and rebuild-from-source test.

## Phase 3 — Safe Patch and Refactor

**Implemented first preview slice (follow-up PR):** a read-only patch planner verifies the requested base SHA against the current TGG Source branch head, reads exact base file contents, rejects stale revisions and unsafe paths, and returns bounded per-file diff/hash evidence. It does not apply, commit, or create branches. Source file reads now preserve exact trailing whitespace/newlines so patch evidence is reliable.

**Implemented durable approval ledger (PR #114):** TGG Projects verifies signed envelopes, persists approval records, and consumes nonces exactly once against the bound repository, patch branch, base SHA and digest.

**Controlled apply (current slice):** internal bearer-protected Agent endpoints issue approvals and apply them only to a dedicated `tgg/patch/<nonce>` branch. The orchestrator checkpoints first, rechecks the source branch twice, consumes the approval immediately before the write, uses Source compare-and-commit, and opens a draft pull request. It does not merge or deploy.
**Rollback slice (current follow-up):** TGG Source can delete only exact, unmerged `tgg/patch/*` branches after verifying the expected head and base SHA. The Agent rollback endpoint closes the matching unmerged pull request, deletes the isolated branch, and records a TGG Projects event. Apply failures also attempt safe cleanup of exact uncommitted branches. Merged branches, changed heads and mismatched pull targets are refused.

Next: targeted checks on draft PRs, artifact verification, crash recovery across the checkpoint/nonce/commit boundary, and end-to-end rollback certification. Supported-language rename/extract follows after the transaction path is proven.

**Gate:** stale revisions, path traversal, partial failures, denied permissions, rollback and no-op tests.

## Phase 4 — AI Desk and provider adapters
Ask, Plan, Edit and Review; local provider first when a compatible runtime is installed; optional user-authorized cloud adapters; visible provider and context-sharing controls.

**Gate:** offline deterministic mode works; no implicit provider call; model cannot approve or execute its own patch.

## Phase 5 — Unreal and Graphics intelligence
Unreal reflection/macros, module/build metadata, Blueprint cross-reference where supported, shader checks and GLB/glTF asset budgets; TGG World and Graphics Studio packs.

**Gate:** fixture projects, asset-budget tests, verified Unreal toolchain matrix and preserved browser/Unreal separation.

## Phase 6 — Debug Desk and Test Lab
Crash-log parsing, symbol artifact matching, test discovery, targeted runs, performance comparison and regression evidence.

**Gate:** no guessed symbol resolution; reproducible commands and bounded runner resources.

## Phase 7 — Ecosystem rollout
TGG OS / TGG Hub launch points; FreeBuff and Kilo as scoped CONNECT adapters only after reachable HTTPS and credentials are configured; desktop/Windows companion and Android review client; production deployment through existing TGG Deploy gates.

**Gate:** end-to-end approved patch → checks → checkpoint → verified artifact, plus recovery and rollback documentation.

## Global definition of done
Existing canonical checks pass or known failures are baselined; tests cover success/failure/denial/cancellation/outage; no secrets or unauthorized source leave project scope; no destructive action bypasses approval; completion claims have evidence; completed slices create a TGG Projects Save Everything checkpoint.
