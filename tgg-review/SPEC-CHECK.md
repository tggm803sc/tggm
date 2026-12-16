# TGG Spec Check
A free, offline, advisory gate for gameplay, build and recorded decisions. It verifies that the supplied receipt packet matches the selected spec and exact revision. It does **not** authenticate receipts, inspect the listed artifacts or source, run checks, approve changes, or merge. Reviewers must verify provenance separately. Do not generate a trusted pin from the same unreviewed input that you are checking.

```sh
node tgg-review/spec-check.mjs digest < reviewed-spec.json
node tgg-review/spec-check.mjs check <exact-git-sha> <reviewed-spec-sha256> [expected-artifact-sha256] < packet.json
```

The brackets indicate the optional artifact hash. Any `build` requirement requires the independently pinned artifact hash as well as the source revision. Status is `pass` only when every pinned requirement has a unique matching passing receipt. `hold` exits 1; malformed input exits 2. Every report has `approved: false`.

A spec has an ID and exact requirements. A packet contains that spec and one receipt for each requirement:

```json
{
  "spec": {
    "id": "tgg-beta",
    "requirements": [
      {"id":"g101","kind":"gameplay","check":"garage-resume"},
      {"id":"b202","kind":"build","check":"desktop-package-smoke"},
      {"id":"d303","kind":"decision","check":"scope-recorded"}
    ]
  },
  "evidence": []
}
```

Each receipt requires `id`, `kind`, `check`, `revision` (full lowercase 40-hex SHA), `status` (`pass`, `fail`, or `not-run`) and a local receipt identifier `ref`, not a path or URL. Build receipts also require the `artifactSha256` field. The empty example holds all three requirements. Use reviewed and verified receipts when available: this tool has no built-in test runner or decision maker. No provider or credit system is required.
