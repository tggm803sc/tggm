# TGG Review Suite — ONE TGG OS

TGG-owned, free-first pull-request review inspired by CodeRabbit, Qodo, GitHub/Cursor review bots, Greptile, Kilo, Kodus/PR-Agent, Graphite, Macroscope, and the security-first tools in the supplied references.

**No new API keys, paid review subscriptions, external LLM uploads, or local Windows execution.** The implementation runs on disposable GitHub-hosted Actions with repository **contents: read**. It does **not** claim to reproduce commercial models' autonomous reasoning.

## Six TGG roles, one coordinated PR report

| TGG role | Purpose | Current implementation |
| --- | --- | --- |
| **TGG Review** | Diff-level code quality | Added-line signals and changed-file summary |
| **TGG Govern** | Qodo-style policy/standards | Sensitive path alerts, dangerous workflow trigger and permission patterns |
| **TGG Trace** | Greptile/Macroscope-style context | Changed-domain grouping and bounded impact view (not semantic repo-wide indexing) |
| **TGG Shield** | Aikido/security-style findings | High-signal patterns for shell piping, dynamic evaluation, TLS disabling and probable embedded secrets |
| **TGG Triage** | Graphite/CodeRabbit-style prioritization | Deterministic risk score and P0–P3 sorting from observed changes |
| **TGG Verify** | Sandbox/CI recommendation | Test recommendations by changed area; reviewer negative tests executed on disposable hosted runner |

**TGG Fix** is a future owner-gated integration with the separately drafted TGG Native Coding Agents (#592), not an auto-fix capability of this suite.

This first version deliberately stops short of AI multi-file semantic reasoning, confirmed CVE detection, exploitability verification, generated human-journey tests, private/local model inference, or auto-commenting on PRs.

## Workflow and evidence

The new workflow **TGG PR Review Suite** runs on GitHub pull requests targeting main. It has two steps/jobs: first run negative tests for the reviewer itself; then collect a git diff between the exact PR base/head commits without executing arbitrary user-supplied scripts in the review job.

The review generates a short **GitHub Actions step summary**, plus redacted `review.json` and `review.md` evidence, uploaded as a seven-day `tgg-pr-review-evidence` artifact. The report contains file paths, line numbers, stable finding rule IDs, remediation guidance, and suggested checks. It **never emits raw source lines or suspect credential values** in the report.

The rule engine classifies matches inside fully closed JavaScript/TypeScript string or regex literals as **informational observations**, separate from the actionable findings and P0–P3 triage score. It does **not** blanket-exclude test files: executable `eval(...)`, TLS bypasses, credential assignments and shell execution in test code are still reported. An Actions-workflow change always retains an owner-review risk floor (P2), even when all other matches are inert examples. Both JSON and Markdown preserve the classified observations and their paths and line numbers, without writing raw source contents.

The classifier is deliberately conservative: incomplete/multiline syntax and interpolated templates are **not** automatically classified as inert. These are heuristics, not a JavaScript AST or proof of safety. The classification can be fooled by unusual syntax and requires human review.

The rules flag possible problems for human review. A green review job is **not** proof that the PR is secure, safe, compliant or functionally correct. Large or unsafe diffs fail closed for explicit manual inspection. Reviewer CI does not approve, patch, push, merge, deploy, or interact with live saves or protected branches.

The workflow only starts reviewing all main-bound PRs **after an independently approved merge of this draft onto main**. No permission is granted to create PR comments or commit suggested fixes. Protected PRs #522, #531 and #537 are outside this feature, as are active draft PRs #588, #589, #592, #594 and The-Studio Safe Recovery Mode.

## Manual review policy

1. Read the **TGG Review Suite** Actions summary and seven-day JSON/Markdown artifacts.
2. Check the priority score, *partial review* flag, sensitive modules and high-severity heuristics.
3. Verify every finding against the actual code before claiming a real vulnerability; false positives are expected.
4. Run the relevant project's normal CI; do not assume reviewer tests validate application behavior.
5. Require an independent reviewer and explicit owner authorization before any merge, release or activation.

## Negative tests

The hosted tests use built-in Node test runner, no libraries or tokens:

~~~sh
node --check tgg-review/engine.mjs
node --check tgg-review/cli.mjs
node --test tgg-review/engine.test.mjs
~~~

The tests check path traversal refusal, diff line locations, risky additions, excluded removed lines, sensitive-change governance, per-area test suggestions, partial-review honesty, and that suspected secret values are never reproduced. The expanded cases also exercise inert regex definitions, negative test fixture strings, actual executable unsafe operations inside tests, shell commands passed to execution APIs, and governance priority floors.

**TGG FIRST. FREE FIRST. GITHUB FIRST. ONE TGG OS.**

## TGG Review Guide (offline)

The existing CLI now emits `review-guide.json` and `review-guide.md` beside the original findings. Read risk-first chapters and see source, test/fixture, and generated/lock files without suppressing findings. Partial coverage stays visible. The guide does not contain source diffs or infer function moves.

Optionally pass `--previous <earlier-review.json>` from an earlier review against the **same base**. This compares exact finding locations with the previous receipt; it does not skip scanning the current diff, infer persistence across line moves, or confirm a fix. No comments, patches, model calls, or approval are produced.
