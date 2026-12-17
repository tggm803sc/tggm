# TGG PR Stack

An advisory map for one same-repository stack: trunk → lower PR → higher PR.
It reads a snapshot from standard input and emits blockers per layer. It does
not fetch GitHub itself, create/retarget PRs, rebase, post, approve or merge.
It works on ordinary dependent PRs without opting into GitHub's native stack feature.

```bash
node tgg-forge/packages/merge-intelligence/stack/cli.mjs < snapshot.json
node tgg-forge/packages/merge-intelligence/stack/cli.mjs --json < snapshot.json
```

PowerShell: `Get-Content -Raw snapshot.json | node tgg-forge/packages/merge-intelligence/stack/cli.mjs`

Snapshot fields:

- `schema: "tgg.pr-stack.v1"`, `repository: "owner/repo"`, and
  `trunk: { branch, sha }` from the current trunk ref.
- A `layers` array in any order. Each layer contains the PR `number`,
  `headRepo`, `baseRepo`, `head`, `base`, full `headSha`, full `baseSha`,
  `draft`, and `state` (open, closed, or merged).
- Each layer carries `requiredChecks` (the configured names) and `checks`
  (records with `name`, `headSha`, `baseSha`, and `status`: pass, fail, pending,
  skipped, neutral, or cancelled). Do not guess a tested base or required
  checks. Omit unverified evidence; missing and ambiguous evidence block.
- Each layer carries `review: { state, headSha? }`. The states are approved,
  required, changes_requested, or unknown. Set approved only when an
  authorized source confirms independent review of that exact head.

Exit codes: `0` means no blockers in the supplied snapshot, not merge
authorization. `2` means one or more blockers; `1` means invalid input.
Refresh after a lower layer lands: its successor remains blocked until its
new base and matching evidence are supplied. No branch protection or policy
is replaced by this report.
