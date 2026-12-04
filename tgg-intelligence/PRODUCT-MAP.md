# TGG Visual Intelligence — Product Map

This is the intended feature catalog, not a claim that every capability is already implemented.

## Navigation and understanding
- Fuzzy file/path search by project, extension and recent activity.
- Symbol/reference search and definition, declaration, implementation, base/derived and related-file navigation.
- Project outlines, dependency/include/import graphs and call-path views.
- TODO/FIXME/BUG bookmarks and navigation history.
- Read/write/declaration highlighting only where language analysis can prove the distinction.

## Safe editing and refactoring
- **Implemented first preview slice (PR follow-up):** read-only patch preview against the exact current TGG Source branch head. It reads authoritative base file contents, rejects stale base SHAs, validates paths, blocks sensitive paths and binary content, bounds file/count/size/diff work, and returns per-file hashes and bounded diffs. It never writes or applies a patch.
- **Implemented approval primitive:** short-lived HMAC-signed envelopes bind an approver to one repository, dedicated `tgg/patch/*` branch, exact base SHA and canonical per-file patch digest.
- **Implemented durable ledger (PR #114):** TGG Projects persists approvals and consumes each nonce once against the exact target and patch digest.
- **Controlled apply (current slice):** internal-authenticated endpoints checkpoint first, recheck the base branch, create a dedicated patch branch, consume the nonce, compare-and-commit, and open a draft pull request. They never merge or deploy.
- Rename with a preview of every affected location.
- Extract method/function; introduce variable or constant.
- Move implementation between header/source where supported.
- Generate declarations, implementations, interface stubs, constructors and enum cases.
- Add includes/imports only after resolving the intended symbol.
- Project-aware snippets, templates and formatting.
- Every transformation produces a patch, validation plan and rollback point. Ambiguous transformations remain suggestions only.

## Code Doctor
- Normalize compiler, linter, test and runtime logs into diagnostics.
- **Implemented first slice (PR #111):** deterministic read-only parsing of supplied GCC/Clang-style, MSVC, TypeScript, Java, Kotlin, Go, Python traceback and common test-runner diagnostics; duplicate grouping; bounded locations; cautious low/medium-confidence pattern hints; secret redaction; input and output bounds. Exposed through TGG Agent — `POST /v1/agent/visual-intelligence/code-doctor/analyze`. It analyzes caller-supplied text only and does not execute builds/tests or contact model providers.
- Group repeated failures and rank likely root causes.
- Detect memory/lifetime, nullability, concurrency, injection, secret-leakage and performance risks.
- Presets: TGG Default, C++ Safety, Unreal, Web, Android, Performance and Custom.
- Explain confidence, affected files, remediation and suppressions.

## Debug Desk
- Parse crash reports and text stack traces.
- Resolve symbols only when matching PDB/dSYM/build artifacts are available.
- Correlate crashes to exact builds/commits only with evidence.
- Compare memory/performance captures and identify regressions.
- Never invent source locations when symbols are missing.

## Builder and generation
- Generate code, tests, docs, config and project scaffolds from TGG templates.
- Unreal C++ reflection macros, RPC pairs and module/build guidance.
- HLSL/GLSL/WGSL shader scaffolds with available-toolchain validation.
- JavaScript/TypeScript, Node, React/Next, Python, shell and Android/Kotlin scaffolds.
- Tests generated from explicit behavior and existing project conventions.

## Asset Intelligence
- Inspect GLB/glTF hierarchy, meshes, triangle counts, materials, textures, animations, skins and bounds.
- Check platform budgets and flag missing textures, invalid references, oversized images and unsupported extensions.
- Generate optimized derivatives as separate artifacts; preserve originals.
- Connect metadata to Graphics Studio and TGG World without merging their runtime boundaries.

## AI Desk
- **Ask:** explain code, architecture, logs and assets with scoped context.
- **Plan:** propose bounded work with touched paths, risks and checks.
- **Edit:** generate a patch, show its diff and require approval.
- **Review:** inspect branches/patches for correctness, regressions and policy violations.
- **Test:** run only named, allowlisted checks.
- **Delegate:** send scoped tasks to authorized CONNECT adapters and require evidence.

Provider modes are optional: local model runtime, user-authorized provider accounts, or deterministic no-model mode. An adapter registration does not prove an account is connected.

## Interaction model
- Command palette for search and actions.
- Project Lens for branch, health, changes, tests and checkpoints.
- Editor companion for context and diagnostics.
- Diff review for changed files, risks, validation and approve/reject.
- Android command center for status, logs and approvals; heavy indexing/build work belongs on desktop/local runners.


## Navigator implementation note
The first Navigator slice is a read-only exact-text search endpoint routed through TGG Agent to the existing TGG Source Git search API. It returns repository path/line/text evidence and does not build a duplicate index. The next slice adds deterministic fuzzy path ranking over the authoritative TGG Source tree (exact path/basename, prefix, substring and subsequence matches), with extension filtering and bounded results. It remains read-only and does not persist a duplicate index. Incremental indexing and symbol-aware navigation remain later phases.
