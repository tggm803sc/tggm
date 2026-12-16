# TGG Shipper (advisory pilot)

One read-only view over the existing Auto Reviewer release evidence, not a second queue or a release executor. Initial scope: public browser World releases targeting `main` in `tggm803sc/tggm`; no Android, Windows, private builds or new channels.

```sh
node tgg-review/release-evidence-shipper.mjs < release-snapshot.json
```

Supply `repository`, positive PR `number`, `currentMain`, `releaseHold`, and `evidence` (the existing Auto Reviewer #732 snapshot). An explicit `ship` receipt includes `repository`, `number`, `target`, `head`, `base` and the independently verified flags `explicit`, `current`, and `ownerVerified`. The human exact-revision review remains distinct; a ship instruction alone is not that review. Unknown release hold is treated as held.

Optional `merge` and `deployment` receipts carry the same subject fields. A merge additionally contains `commit`, `testedMerge`, and `verified`. A deployment contains the actual merged `commit`, `channel` of `github-pages`, `verified`, and `publicSmokePassed`. A successful staging check or a tested integration SHA is not by itself a public deploy or smoke like the actual merged SHA.

`ready-for-protected-review` is only a handoff to the existing protected checks, while `merged-not-live` and `live-verified` describe independently collected receipts. Nothing here authenticates the supplied data, calls GitHub, queues tasks, comments, approves, merges, deploys or starts a local device.
