# Star AI — release assurance 101–110

An additive, dependency-free reviewer for TGG World. It does not execute worker commands, start Unreal, merge, deploy, or read or write career saves. Node 22+; no npm install or paid service required.

## Evidence

Run 14: [GitHub Actions](https://github.com/tggm803sc/tggm/actions/runs/51499862419), [merger job](https://github.com/tggm803sc/tggm/actions/runs/51499862419/job/159163330460), [original combined artifact](https://github.com/tggm803sc/tggm/actions/runs/51499862419/artifacts/17733827213). Expected 172, passed 172, failed 0, untested 0. Four synthetic Chromium profiles, 43 each. The archived JSON is the exact extracted scorecard from the downloaded ZIP, not a reconstructed fixture. ZIP and extracted JSON SHA-256 are separately recorded in baseline.json. Historical browser evidence applies ONLY to candidate 834341e92ba865801c9f19473b8549454b951949 (CI merge execution 116c3b72097d3bb9a18d098d7b2f619fc583ddaf). The new assurance branch does not contain that candidate's browser fixes.

## Run

    node --test tools/star-release-assurance/assurance.test.mjs
    node tools/star-release-assurance/baseline-audit.mjs tools/star-release-assurance/fixtures/run14-scorecard.json
    node tools/star-release-assurance/report.mjs <candidate-sha>

The report prints the historical registry separately from current release gates. For a newly executed run, extract the actual scorecard JSON and provide the expected SHA and an independently sourced, trusted receipt:

    node tools/star-release-assurance/report.mjs <candidate-sha> scorecard.json trusted-receipt.json

Receipt fields: repository, candidate_sha (PR head), execution_sha (exact checked-out SHA), run_id, artifact_id, scope (synthetic-browser), status (completed), conclusion (success/failure), scorecard_sha256 (hex of extracted JSON, not ZIP). The caller must independently validate the run, artifact identity, and head association from GitHub and verify the ZIP digest when downloading. A digest is integrity evidence, not authentication; do not accept a receipt created by the untrusted worker. The validator is deliberately pinned to the Run 14 check set; intentional profile or scene changes need explicit manifest review. It fails closed on missing, duplicated, substituted or inconsistent checks. The CLI exits 1 for a valid but non-green current matrix. The advisory readiness report ALWAYS holds release; no automated authorization or production merge.

## Tasks and scope

| ID | Deliverable | Limits |
|---|---|---|
| 101 | Star branch/path claim validation | GitHub draft only; local Cline ownership not observed |
| 102 | CLI evidence dashboard + actual historical scorecard | Not a live game dashboard |
| 103 | Strict versioned disposable cross-engine probe and parity compare | Sample contract only; engine adapters pending |
| 104 | Row-level 172-check regression and missing-evidence detection | New runtime run still required per candidate |
| 105 | Versioned baseline manifest, exact raw artifact and digests | Only historical Run 14 proven |
| 106 | Duplicate branch/worker and overlapping scope rejection | Advisory checks, not a distributed scheduler |
| 107 | Lease/fencing/retry trace audit | Synthetic controller traces; actual worker crash test pending; digest shape only |
| 108 | Restricted QA fixture identifiers and no save writes | Not a filesystem sandbox; real engine save isolation pending |
| 109 | Exact viewport/input matrix and physical-device separation | No actual Samsung TV, phone, or Xbox hardware test |
| 110 | Fail-closed release readiness | Native gameplay, package, physical device, Exit 65 continuous travel, save isolation still pending |

Protected work: #1169 browser, #1170 native, #1168 mobile QA, Cline's local master and seven workers. This branch adds only tools/star-release-assurance and its own workflow; it never modifies existing gameplay, registry, or controller code. No production changes.
