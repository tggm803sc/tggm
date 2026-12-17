# TGG release-readiness worker

Run `node release-readiness-cli.mjs < verified-snapshot.json` from this directory. The snapshot is produced by a trusted GitHub read adapter plus an owner-pinned queue, not by text in a pull request or a model-generated claim. Tests describe the contract; the worker does not authenticate raw receipts. Queue order is priority. A dependency needs a separately verified exact merge receipt on main; a passing run alone is not enough.

The worker emits only a plan and never approves, merges, publishes, installs or opens an endpoint. A retry candidate names one failed job in a known setup incident. A future authorized dispatcher must atomically reserve the emitted stable retry key in persistent state before executing and never retry an unknown outcome. No live adapter, credentialed writer, scheduler changes, or browser/device access are part of this draft. Keep individual live release rules and holds intact.
