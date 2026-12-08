# TGG Projects

TGG Projects is the TGG-owned project registry, durable checkpoint ledger and unified project dashboard.

It tracks TGG Source, TGG CONNECT, TRU GO GETTA WORLD, TGG Runtime, TGG Cloud, TGG CI, TGG Creator OS, TGG Game Studio, TGG VFX, TGG Avatar Maker, TGG Recording Studio, TGG Higgsfield and TGG App.

## Capabilities
- canonical project registry
- durable snapshots, assets and source-service events
- sealed Save Everything manifests and latest-save pointers
- SHA-256 verification for saved repository bundles
- signed patch approvals persisted in the existing Projects data root
- exact-target, one-time approval nonce consumption with durable atomic writes
- Source, CONNECT, Higgsfield and CI dashboard bridges

Default port: `10020`; default data root: `/data/tgg-projects`.

Start the complete local TGG platform with `npm run tgg:platform:start`. This starts Projects, Source and Deploy together, builds TGG OS/Hub and browser TGG World as separate releases, then runs live API certification.

The local launcher binds Projects to loopback. Its current REST API is a trusted-local service, not a public multi-user endpoint; do not expose it directly to the internet before the TGG identity and authorization gateway is complete.

## Patch approval ledger

The internal `/v1/patch-approvals` API verifies short-lived HMAC approval envelopes and stores the verified approval in the existing Projects data root (`patch-approvals/`). A nonce is consumed once against the exact repository, dedicated `tgg/patch/*` branch, base SHA and patch digest. The write is serialized with an exclusive lock and atomically persisted. Replays, expired approvals and target drift are rejected.

Enable the API only inside the trusted TGG service network by configuring both `TGG_PATCH_APPROVAL_SECRET` (at least 32 bytes; shared with the TGG Agent approval issuer) and `TGG_PROJECTS_INTERNAL_TOKEN` (at least 32 bytes; bearer credential for internal callers). If either is absent, the endpoints remain unavailable. Never expose these credentials to browser clients or commit their values. This ledger does not itself apply patches; the future apply worker must re-read the Source branch head, create a Projects checkpoint, consume the approval immediately before writing to a dedicated patch branch, run targeted checks, and record rollback evidence.

### Project progress

`GET /v1/progress` uses the same internal bearer authorization as `GET /v1/projects`.
It lists every registered project and calculates completion from the milestones in
`progress-plan.json`. Each plan defines its scope. Verified milestones link to the
successful GitHub Actions run reviewed when the evidence was recorded, with its
commit and verification timestamp. Review the run's conclusion and commit before
adding evidence. A milestone without evidence is pending or blocked, depending on
whether a blocker is recorded. Projects without a milestone plan return null
completion. The endpoint reports recorded evidence as of its listed revisions.

All currently registered projects have a scoped verification plan. Percentages measure
those milestones at the recorded revisions. A successful candidate or CI fixture
qualifies only for the milestone it exercised. Record target-environment checks and
operator acceptance as separate milestones.
