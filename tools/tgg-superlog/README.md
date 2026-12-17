# TGG Superlog Bot

A local, read-only reviewer for one operator-supplied CI log or audit JSONL export. Keep using the existing Auto Next queue; this pilot does not change it, post comments, rerun CI, inspect running services, or make release decisions.

```sh
node tools/tgg-superlog/superlog.mjs ci /path/to/job.log FULL_EXPECTED_SHA FULL_OBSERVED_SHA
node tools/tgg-superlog/superlog.mjs audit /path/to/audit.jsonl
node --test tools/tgg-superlog/superlog.test.mjs
```

Supply both full CI revisions from trusted GitHub run metadata, not from the log. A match compares those supplied values; it is not independent proof of a commit, test pass, or approval. The report distinguishes setup, artifact, assertion, mixed, stale, and missing evidence signals. All findings are advisory. Audit mode counts a fixed allowlist of event names in the `event` field; unknown or malformed entries are counted as ignored. If the audit export uses a different schema, confirm an adapter before use.

The reader accepts one regular file, reads at most the last 5 MiB, discards a partial first line when truncated, and ignores overlong lines. Output consists of fixed enum names, counts, and flags, never raw lines, paths, credentials, or audit data fields. It does not send logs anywhere, persist report files, change Model Cloud audit retention, or install a service. Use synthetic fixtures for shareable evidence.
