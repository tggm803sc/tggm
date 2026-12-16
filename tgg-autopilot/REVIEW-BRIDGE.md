# TGG Review Bridge
Small, offline handoff for #720. It consumes the existing Auto Next evidence filter (#731) and existing TGG Shipper (#849) outputs; it does not collect evidence, rebuild their reviews, write to the queue, or grant approval.

```sh
node tgg-autopilot/v1/draft-evidence-filter-review-bridge.mjs <pinned-head> <pinned-main-base> <pinned-tested-merge> < packet.json
```

Use three independently verified full lowercase Git SHAs. Supply `candidate`, `autoNext`, and `shipper` with `repository: "tggm803sc/tggm"`, `number: 720`, `target: "main"`, `head`, `base`, and `testedMerge` matching all pins. Candidate also supplies `currentMain` and `open: true`. Attach the existing Auto Next and Shipper outputs as their respective `report` values. The caller must obtain receipt context from a trusted collector; a JSON wrapper cannot prove identity, provenance, or the actual check run.

Matrix can supply an evidence receipt to the existing Auto Next path and Superstar can inspect it there. This bridge does not obtain or infer an independent human approval from those roles. Bonnie gets a single advisory result: preserve a hold if either existing gate does, otherwise point to the existing protected review. No second queue or external communications. An already-merged/live Shipper report does not become a new release handoff.

Status `hold` exits 1, `handoff-only` exits 0, malformed/oversized input exits 2. No tool calls, approvals, merge, publish, or installations.

## Optional GitHub-hosted AI evidence lane

The default #720 pilot behavior is retained. Future PRs need an explicit `--pr NUMBER` and exact same-repository `main` pins, and closed/merged candidates do not become eligible again. The optional lane additionally takes `--ai-app APP_ID --ai-actor BOT_USER_ID` plus either `--ai-review` (requires authentic formal approval; only if GitHub allows that App to approve) or `--ai-check "CONFIGURED REQUIRED CHECK"` (requires exact-head completed-success check run from that App, not a comment). The actual GitHub App identity and required check name must come from a trusted operator policy, not contributor text. This program cannot prove the repository has enabled formal AI approval or configured the check; confirm through an authenticated repository adapter first.

Candidate records `authorId`, `contributorIds`, and `authoringAppIds`; the collector must obtain these from trusted authorship/provenance records. `aiEvidence` carries the exact same subject and pins including reviewed base/tested merge, verified out of band, plus matching `appId`, `actorId`, and `mode`. For formal review use `source: "github-pull-request-reviews"` and the complete actual REST `events` records (numeric review ID, user ID/type, commit ID, state and submission time); observed comments are never approval. For required check use `source: "github-required-check-run"` and the authenticated current REST `check` record (run ID, app.id, name, head_sha, status, conclusion); check freshness and repository required-check configuration in the collector. These wrapper fields alone establish nothing; do not synthesize undocumented fields, mark workflow jobs as App-backed without proof, or infer a tested base from the current branch. No bot or check is treated as a human.

A valid AI receipt can cover **only** the independent-human-approval absence in the two existing advisory reports for this opt-in lane. It cannot cover failed, pending, stale or missing product/evidence checks, changes requested, missing owner direction, or a release hold. Output remains advisory. It does not enforce GitHub merges, turn external input into authority, grant approval, or install/configure an App.

### Current connector limit

The current normalized review result can provide state and submission time but may omit its commit ID, numeric reviewer ID/type, and App association. The workflow-job connector does not expose an App-backed check-run identity or its head SHA. A workflow job, arbitrary status, or overview comment alone must hold. The adapter is not yet wired for these receipts.
