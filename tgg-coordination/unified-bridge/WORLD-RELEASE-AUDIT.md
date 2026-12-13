# TGG World candidate audit

Use the read-only TGG Coordination bridge before the release reviewer handoff, not as a substitute for approval. It does not need a model, shell runner, database, server deployment, or write access.

From the official repository, with Node 20 or later:

    node tgg-coordination/unified-bridge/check-world-release.mjs 433 route
    node tgg-coordination/unified-bridge/check-world-release.mjs 433 route reviewed-evidence.json
    node --test tgg-coordination/unified-bridge/world-release-readiness.test.mjs

Choose the lane as operator input (never from PR comments): world requires a same-build visual review, route also requires the full normal-control Moving Day touch round trip, and android-performance additionally requires physical Android frame timings. For walking/mobile performance work, use android-performance. Keep the reviewer-owned evidence record outside the candidate branch. Use the exact head, latest main, and candidate merge SHAs from the first report; a new head, base, or candidate invalidates that evidence.

    {
      "repository": "tggm803sc/tggm",
      "pullRequest": 433,
      "head": "FULL_PR_HEAD_SHA",
      "base": "FULL_MAIN_SHA",
      "candidate": "FULL_MERGE_CANDIDATE_SHA",
      "gates": {
        "visual": { "status": "passed", "kind": "same-build-visual", "artifact": "https://example.invalid/visual" },
        "moving-day-touch": { "status": "passed", "kind": "normal-controls-touch", "artifact": "https://example.invalid/route" },
        "physical-android": { "status": "passed", "kind": "physical-android-frame-timing", "artifact": "https://example.invalid/android" }
      }
    }

Replace the examples with reviewed evidence. Include the input type, exact build and route in the route artifact; staged positions, debug movement, or a route ending before the agreed final destination do not qualify. Include device model and frame data in the physical Android artifact; emulation never qualifies. The audit checks attribution and declaration shape; it does not fetch, authenticate, publish, or interpret these links.

The audit reads official GitHub PR state, main ancestry, current relevant CI attempts/jobs, and exact candidate artifact names. GitHub can omit the PR association for some runs; in that case CI still needs the matching head, source branch and app/beta artifact named with the candidate merge SHA. This is an operational snapshot, not a security attestation for arbitrary changes to the workflow. Inspect workflow changes separately. All GitHub protections and required approvals still apply. Use an optional read-only GH_TOKEN through the process environment if anonymous reads reach GitHub's limit.

Exit codes: 0 ready for maintainer review only, 1 blocked with a concrete next action, 2 invalid input or incomplete API audit. This module never opens or approves a PR, reruns a job, merges, deploys, or declares hardware acceptance based on a CI report. Studio Cloud assignment queue integration is a later step.
