# TGG AI PR Author (proposal-only)

This opt-in, offline CLI packages **one** existing Garage Code Worker receipt for human review. It does not run the worker or tests again, start an agent or model, contact GitHub, change protected refs, or submit/approve a PR.

The real worker receipt does not identify an exact committed head. Therefore require separately approved, digest-pinned owner authorization and independent evidence tied to the exact base/head, unique branch, nonempty bounded patch and complete named tests. The command also checks the existing checkout's local remote-tracking refs before and after inspecting immutable Git objects. The owner/verifier digest pins must be delivered separately through a trusted channel; they are an integrity binding, not a signature service or enforced identity. Cached refs and supplied evidence are not live GitHub facts: recheck GitHub head, base, and open PRs before any separately authorized remote action. Passing the synthetic test fixtures proves the policy, not a live author identity or the availability of independent real receipts.

```text
node world/scripts/tgg-ai-pr-author.mjs owner.json OWNER_SHA256 independent.json VERIFIER_SHA256 receipt.json garage.patch new-proposal.json
```

Policy: only tggm803sc/tggm; base dot/tgg-garage-code-worker; head dot/tgg-ai-author/tggm803sc/<task>; owner operation propose-draft-only. Records must have bounded validity and no unsupported fields. The independent record requires exact per-test head/outcome, observed Git heads, proof run/job/artifact checksums and no open PR for that branch. Output is structured review JSON with AI attribution in the body, not a GitHub account or verified author credential. A future actual remote action would need separate user opt-in and native GitHub identity; do not provide a PAT to this CLI.
