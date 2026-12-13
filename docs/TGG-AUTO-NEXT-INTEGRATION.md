# TGG Auto Next — integration contract (draft)

Status: proposed, not deployed. TGG World Samsung TV freeze tracked in PR #531. No production game/save changes.

## Existing services (reuse)
- TGG Hub: mobile front door; never hold GitHub or CONNECT master credentials in the browser.
- TGG CONNECT: durable task ledger, scoped adapters, lease/heartbeat, idempotency and audit. See `tgg-connect/README.md` and `tgg-connect/CHATGPT-MCP.md`.
- TGG Model Cloud: signed capability negotiation for optional AI assistance. No inference is assumed available.
- GitHub Actions: free hosted validation of branch-scoped code and test artifacts. Workflow execution is not autonomous code generation.

## Auto Next state machine
1. Operator requests an approved, scoped task batch via TGG ChatGPT / TGG Hub.
2. Planner reads task ledger and checks dependencies. It may propose the next batch but cannot grant approvals.
3. Registered worker claims one task with a lease, validates operation allowlist and project scope, and executes only its approved capability.
4. Worker records exact commit SHA, workflow run URL, test conclusion, logs/artifact identifiers, and evidence; mark succeeded only on positive checks.
5. On success, release the next already-authorized, dependency-ready task; on failure, timeout, ambiguous state or budget exhaustion, mark blocked and report. Never spin indefinitely.
6. Concurrency: one active mutating task per branch; deduplicate using stable project/operation/commit idempotency keys. Bounded retries only for safe transient failures.

## Initial TV repair queue (not yet executable)
1. Investigate PR #531 Samsung UN50DU6900DXZA browser freeze after Character Studio 04/05; memory, asset size, WebGL compatibility and frame diagnostics. Android waking/walking/driving reported passed; preserve Continue and vehicle saves.
2. Add Samsung-compatible lightweight TV rendering and a safe timeout/fallback; hosted regression checks.
3. Center TV D-pad instructions; keep Continue and Character Studio progression controls visible at TV viewport sizes; hosted checks.
4. Validate Samsung remote arrows, OK, hold OK, Back, walking, driving, Save and Continue using browser-level hosted tests, then request physical-device acceptance. Do not call physical acceptance passed until user tests.

## Security and release gates
- No merges, production/public deployments, live-save modifications, paid APIs or Studio PC execution without separate authorization.
- No public temporary tunnel for private saves or pairing; use HTTPS plus authentication for any future private preview.
- Store scoped credentials server-side only; never in browser, repo, URL, chat, logs or preview bundles.
- No task may grant its own approval or expand the worker's allowlist. Current CONNECT worker is bounded and defaults to `artifact.verify`; code-writing and new GitHub actions require separate implementation and security tests.
- Preserve PR #531 as draft; work on independent branches. Physical Android and TV tests are distinct from CI.

## Implementation checklist
- [ ] Expose authenticated, read-only CONNECT queue/status in TGG Hub mobile UI.
- [ ] Add scoped task submission with explicit approval prompts for sensitive operations.
- [ ] Add branch-scoped GitHub workflow adapter with least-privilege token and test-only operations.
- [ ] Add dependency-aware Auto Next dispatch and failure/budget/concurrency safeguards.
- [ ] Add tests for idempotency, duplicate webhook, stale lease, authorization denial, retries and failure stop.
- [ ] Validate on free hosted checks, then integrate with TGG ChatGPT custom MCP bridge where supported.
