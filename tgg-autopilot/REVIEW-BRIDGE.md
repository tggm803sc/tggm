# TGG Review Bridge
Small, offline handoff for #720. It consumes the existing Auto Next evidence filter (#731) and existing TGG Shipper (#849) outputs; it does not collect evidence, rebuild their reviews, write to the queue, or grant approval.

```sh
node tgg-autopilot/v1/draft-evidence-filter-review-bridge.mjs <pinned-head> <pinned-main-base> <pinned-tested-merge> < packet.json
```

Use three independently verified full lowercase Git SHAs. Supply `candidate`, `autoNext`, and `shipper` with `repository: "tggm803sc/tggm"`, `number: 720`, `target: "main"`, `head`, `base`, and `testedMerge` matching all pins. Candidate also supplies `currentMain` and `open: true`. Attach the existing Auto Next and Shipper outputs as their respective `report` values. The caller must obtain receipt context from a trusted collector; a JSON wrapper cannot prove identity, provenance, or the actual check run.

Matrix can supply an evidence receipt to the existing Auto Next path and Superstar can inspect it there. This bridge does not obtain or infer an independent human approval from those roles. Bonnie gets a single advisory result: preserve a hold if either existing gate does, otherwise point to the existing protected review. No second queue or external communications. An already-merged/live Shipper report does not become a new release handoff.

Status `hold` exits 1, `handoff-only` exits 0, malformed/oversized input exits 2. No tool calls, approvals, merge, publish, or installations.
