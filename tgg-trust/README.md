# TGG Trust Studio V1 — ONE TGG OS release candidate

**One main-targeted, isolated draft.** This branch is based on
[Star's TGG Review Suite #595](https://github.com/tggm803sc/tggm/pull/595)
at exact `84c1de9ab7b5679f15484ec29b7c877c03dd8d8e`, and is targeted
directly at `main`. Star's branch remains unchanged, with upstream
authorship and independent owner review required before consolidation.

## TGG-owned product families

| Family | What V1 really implements | Later separately-gated work |
| --- | --- | --- |
| **TGG Review** | Existing #595 six-role diff review (Review, Govern, Trace, Shield, Triage, Verify), exact source SHA, redacted actionable heuristics | LLM-backed cross-module semantic review with approved local Ollama, reviewed model provenance |
| **TGG Triage** | Deterministic P0–P3 source-linked queue, branch/owner gates and incomplete-coverage warnings | Reviewer assignment/scheduling based on separately approved team data |
| **TGG Trace** | Two-hop bounded static relative JS/TS import graph for likely change impact | TypeScript AST, call/data-flow, and service dependency graph |
| **TGG Shield** | Whole-repository deterministic static signals (code, secrets, workflow, IaC, cloud/container config); redacted reports | Real SAST/DAST and authenticated sandbox proof |
| **TGG Supply Chain** | npm lockfile package/version inventory, install-script/unusual-registry signals, internal SBOM-style JSON | Real OSV/CVE database lookup, license policy, signed SBOM, malware sandbox inspection |
| **TGG Verify** | Existing exact-head CI verification and recommended manual/browser checks | Approved disposable test-journey generator and recording |
| **TGG Fix** | Strictly allowlisted, source-hash-pinned single-line workflow permission *preview*, no writes | Owner-approved isolated fix branch + full test evidence; never self-approve |
| **TGG Trust Dashboard** | Offline interactive ten-panel HTML with risk, findings, dependency inventory, imported #595 report, proposed fixes and locked owner gate | Approved integrations with Code Studio #646 and Autopilot #641 |

This is **TGG's own implementation** inspired by capabilities discussed
for Aikido and CodeRabbit in the owner's supplied comparison material.
No proprietary vendor API or code is imported, and neither commercial
vendor's trademark is used as the product name.

## Evidence architecture

1. Hosted GitHub `pull_request` workflow is scoped to this RC's own
   `codex/*` head and `main` base. It checks out the **exact head SHA**
   and uses `contents: read` only; no third-party AI keys or
   model inference.
2. Reuses `tgg-review/cli.mjs` and `engine.mjs` unchanged from #595.
   These collect a bounded, redacted **actual PR diff** (not an
   imagined review); the new collector rejects a mismatched report SHA.
3. Walks `git ls-files` via fixed argv (never `shell:true`),
   safely reads bounded, eligible text files inside the checkout and
   rejects symlinks, large/binary files and secrets paths. No project
   scripts are run by the scanner; the workflow executes only this
   review tool's tested code in a disposable GitHub-hosted runner.
4. Builds `security-report.json`, `triage-queue.json`,
   `dependency-inventory.json`, `fix-previews.json`, `index.html`,
   `summary.md`, and inherited `review.json`/`review.md`, with a
   seven-day artifact retention.
5. Files larger than 256 KiB or combined 48 MiB are skipped and
   **coverage marked incomplete**. 5,000-file, 1,000-finding,
   6,000-inventory entry caps are also clearly reported.
6. Reports never include original source lines, raw secrets, token
   values or artifact-contained screenshots of credentials. File paths
   and line numbers identify exact code for independent reviewers.
7. The offline UI has a strict `connect-src 'none'` CSP and contains no
   network client, CDN, account sign-in, external LLM calls or
   click-to-approve/merge/execute action.

## Exclusions you must not misinterpret

- There is **no licensed CVE/advisory feed**: supply-chain signals
  are package inventory and risk indicators only. `0 CVEs` is NOT
  claimed.
- Install scripts are not automatically malware. The package inventory
  is NOT certified SPDX/CycloneDX or a complete transitive SBOM.
- Cross-file analysis only follows literal relative JS/TS imports,
  not actual runtime call/data flows.
- No code is sent to another security provider, but a private GitHub
  repository checked out on GitHub Actions remains subject to GitHub's
  normal processing/access model.
- No real cloud/IAM account, Docker container, Internet app, localhost
  service or production server is probed. No live pentest, confirmed
  exploit or post-merge monitoring.
- The `TGG Fix` recipe has no write permission. It can suggest
  replacing `permissions: write-all` with read-all on an exact source
  line, but that may break workflows that need writes. Human reviewers
  MUST examine the command before a later separately authorized edit.
- Passing a static scanner is not the same as a secure application;
  false positives and false negatives are expected.

## Release gate and ownership

This is one **release-candidate draft against main**, not a merge.
Existing Star Review Suite #595 remains untouched; do not close it as
superseded without agreement. No deployment, worker restart, safe-mode
exit, live-save changes, PR comments or owner approval are performed.
The protected #522/#531/#537/#606 and all other ownership tracks
are unchanged. Owner and independent security review plus exact-head
CI receipt are required before any main branch merge. The-Studio
remains offline in Safe Recovery Mode.

Future genuine runtime pentesting and CONNECT integration remain
blocked until separately authorized, with a verified disposable host,
approved test targets, and owner-approved security policy.
