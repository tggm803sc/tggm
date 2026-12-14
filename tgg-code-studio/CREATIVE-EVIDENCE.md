# Code Studio V1 — Read-only Chester and Higgsfield creative evidence bridge

**Separate draft stacked on [Code Studio #643](https://github.com/tggm803sc/tggm/pull/643)**. Does not modify #643 or connect a worker. Preserves the existing Plan, Diff Preview, Terminal/Test Receipt, Owner Gate controls and adds a fifth **Creative Evidence** tab to their offline HTML.

## Exact immutable provenance

- [Chester #644](https://github.com/tggm803sc/tggm/pull/644) exact `472b6b5138fa4e438cbb75c3a68f913a441ef0e7`; run [#49242704391](https://github.com/tggm803sc/tggm/actions/runs/49242704391), artifact #16729967251 whose downloaded ZIP SHA-256 is `d10d2f88533d45c048f4661ca95b03bfa47d86b1930abe3219fd0ff9cb6c2566`. Real matched static render A/B measurements: **252→241 (11 saved) handoff**, **336→289 (47 saved) frontage**, **0% pixel differences**. Both failed the strict **215-call** gate. The separately running normal-touch acceptance is **not presumed passed**.
- [Keyless Higgsfield #645](https://github.com/tggm803sc/tggm/pull/645) exact `c5c36458f26089057c69de70aa76ccd8748a27de`; run [#49244146323](https://github.com/tggm803sc/tggm/actions/runs/49244146323), completed success **9/9** tests and browser play/scrub, artifact #16729788997 containing a keyless offline Canvas storyboard, three source-backed SVG shot stills, shot list and camera-path manifests. No AI-generated video claimed.

The bridge uses only fixed GitHub GET endpoints, verifies the PR head SHA equals the pinned run SHA, verifies immutable artifact metadata, filters real #644 patch paths and redacts likely credentials. A changed PR head or missing artifact blocks the status rather than silently showing a stale success. It **does not download executable PR code or open external URLs from user payloads**.

## Hosted acceptance

An exact-head read-only `pull_request` workflow checks existing Code Studio and Autopilot negative regression suites plus dedicated bridge tests and emits an offline HTML `index.html`, `creative-evidence.json`, and `owner-review-packet.json`. No external media APIs are called.

## Hard stops

No CONNECT credentials, Higgsfield provider service, Ollama or The-Studio is started. No arbitrary terminal, code writing, PR merge, deployment, live-save edits, spending, unsafe preview URLs, owner self-approval, or Safe Recovery exit. This is a review panel; future approved runtime wiring remains separate.
