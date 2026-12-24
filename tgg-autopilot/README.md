# ONE TGG OS — TGG AUTOPILOT V1 (review-only GitHub Development Control Tower)

**Status: isolated draft, not merged/activated.** The initial implementation is a
deterministic orchestration and evidence-preparation *prototype*, not an
autonomous general-purpose code author or a running deployment.

## What is built

- `v1/policy.mjs`: bounded state machine and dependency queue inspired by
  [TGG Auto Next #533](https://github.com/tggm803sc/tggm/pull/533),
  branch-ownership fencing, maximum **two** repair proposals per defect,
  immutable benchmark gates and explicit denial of auto-approval.
- `v1/github-readonly.mjs`: read-only GitHub REST intake for exact-head
  [Chester PR #634](https://github.com/tggm803sc/tggm/pull/634) and
  [CONNECT PR #637](https://github.com/tggm803sc/tggm/pull/637). It reads
  PR metadata, runs, job/step conclusions and artifact metadata, not raw
  arbitrary GitHub code. Findings go stale if heads or runs do not match.
- `v1/chester-ab.mjs`: a strictly constrained Chester matched A/B capture
  contract: **same build SHA, same browser session, identical camera/vehicle
  pose, frozen identical traffic, identical graphics settings**, two 240-frame
  captures, and on/off instancing flags. It writes JSON diagnostics and invokes
  a real PNG diff adapter *before* applying the **215 draw-call** savings
  gate. A missing diff rejects acceptance.
- `v1/run.mjs`: read-only evidence intake, dependency-aware next-task proposals
  and a bounded Chester repair recipe. It **cannot patch or push** the Chester
  branch. No arbitrary command or untrusted issue-body execution is present.
- `v1/dashboard.mjs`: self-contained **offline mobile HTML** with WATCH,
  DIAGNOSE, AUTO FIX, AUTO TEST, REVIEW and AUTO NEXT status cards.
  Cards display evidence and proposals; they are **not operational controls**.
- `v1/control-tower.test.mjs`: negative tests for stale commits, wrong owners,
  duplicate queue entries, self-approval, retry exhaustion, degraded benchmark
  gates, unmatched A/B camera/traffic, artifact absence, missing PNG and
  evidence-before-failure behavior.
- `.github/workflows/tgg-autopilot-v1.yml`: draft-only `pull_request` trigger,
  exact checked-out PR SHA, **GitHub-hosted read-only permissions**, syntax,
  tests, evidence collector and 7-day `index.html` + JSON artifact.
  No workflow-dispatch writes, secrets uploads, merge or deployment steps.

## Reusing existing draft work rather than duplicating its ownership

| Source draft | Reused contract | What is NOT activated |
|---|---|---|
| [#533](https://github.com/tggm803sc/tggm/pull/533) | Auto Next dependency/lease and approval principles | A live CONNECT write-capable queue |
| [#592](https://github.com/tggm803sc/tggm/pull/592) | A bounded, allowlisted repair recipe rather than arbitrary LLM commands | Star's coding workers or their GitHub PR-dispatch |
| [#595](https://github.com/tggm803sc/tggm/pull/595) | Deterministic verify/govern/shield preflight and evidence-aware review | Star's full review modules and sign-off privileges |
| [#599](https://github.com/tggm803sc/tggm/pull/599) | One TGG OS offline, mobile-first Integration Hub pattern | Its separate branch or unmerged web UI |
| [#634](https://github.com/tggm803sc/tggm/pull/634) | Pinned known failure as first monitored defect | A fix, rerun, or claimed new performance speedup |

This standalone draft starts from `main`; it does **not** merge, copy,
edit or silently execute any upstream Star/Freebuff/other draft branch.
The integration is **contract-level** until reviewed, approved and
intentionally connected to their source packages.

## Chester first demonstration — precise claim

Verified GitHub evidence already shows Chester #634
`f5b9f87fa03ff5f6867b3510a5dfbbd692e9ea92`
run [#49236901401](https://github.com/tggm803sc/tggm/actions/runs/49236901401)
**failed at the draw-comparison step**, after the full normal-touch acceptance.
The previous baseline comparison was invalidated by unmatched traffic/camera
states (handoff 616 to 754 draws; frontage 486 to 480). The **216-to-1 grass
instancing structural transformation and 164 functional steps are not
performance proof**.

V1 monitors the exact run failure and prepares the constrained repair
*proposal*. Tests of the A/B comparator use **synthetic contracts** and must
not be described as new Chester rendered-frame measurements.

To actually repair #634: the owner or independently authorized bounded coder
must create a *separate isolated draft* stacked on the current verified #634
head and implement a real scene setup toggle with frozen traffic and
matched-camera capture. That browser adapter must supply real PNG diffs and
no benchmark threshold may be weakened. Re-run free hosted checks on the
exact new draft head. Full 164-step acceptance and hardware gates remain
separate.

## Local developer test (not required on The-Studio)

```bash
node --test tgg-autopilot/v1/control-tower.test.mjs
```

The hosted workflow uses this command on a disposable GitHub Ubuntu runner,
then reads GitHub REST using its short-lived, read-only `GITHUB_TOKEN`.
No cloud AI provider, external API subscription, personal account credential,
model inference or local machine access is required.

## Local advisory inputs (Review Guide #824, Spec Check #831, Deploy Blueprints #832)

`v1/draft-tool-advisories.mjs` runs the three unmerged tool drafts from files
already on disk. It does not fetch, copy, merge or retarget their branches.
Copy the committed template
[`v1/draft-tool-advisories.example.json`](v1/draft-tool-advisories.example.json)
to a local path, then replace the `REPLACE_WITH_...` values and the
`/absolute/path/to/local/...` paths with local paths.

- `expectedHead` and `baseHead` are the exact 40-hex commits for the draft.
  `cwd` is a local Git checkout that already contains both commits.
- `reviewGuide.cliPath` points to local `#824` or `#831` `tgg-review/cli.mjs`.
- `specCheck.scriptPath` points to local `#831` `tgg-review/spec-check.mjs`.
  Set `specSha256` from the reviewed spec (`node .../spec-check.mjs digest < reviewed-spec.json`).
  The example packet has no receipts, so Spec Check reports a hold. Add only
  real reviewed receipts. Add `artifactSha256` when a `build` requirement needs it.
- `deployBlueprint.scriptPath` points to local `#832` `tgg-deploy/blueprint-plan.mjs`.
  The example has no build receipts, so the plan is `HELD`. The plan is
  advisory and deploy-free; it never applies or promotes anything.

Run the adapter from the local checkout:

```bash
node tgg-autopilot/v1/draft-tool-advisories.mjs \
  ./tgg-advisories.local.json \
  ./tgg-advisories.local.output.json
```

Pass the output JSON into the existing read-only evidence filter as
`advisories`. The caller still supplies trusted GitHub evidence and owner
policy; advisory holds, stale receipts, approval claims or non-deploy-free
receipts never become an approval or deploy:

```js
import {readFileSync} from 'node:fs';
import {filterDraftEvidence} from './tgg-autopilot/v1/draft-evidence-filter.mjs';

const advisories = JSON.parse(readFileSync('./tgg-advisories.local.output.json', 'utf8'));
const result = filterDraftEvidence({
  expectedHead, pr, policy, checks, artifacts, reviews, advisories,
});
console.log(result.status, result.advisories.status, result.advisories.approved);
```

The adapter returns `advisoryOnly:true`, `deployFree:true`, `approved:false`
and `autoMerge:false`. Keep `#824` and `#831` local and unmerged until they
are retargeted off their old stack. No branch fetching or merging is done here.

## Hard stops

- `main`, protected draft branches, `star/*`, `freebuff/*`, and `dot/*`
  can only be **observed**. Only separately approved `codex/tgg-autopilot-*`
  drafts could ever receive future write capability, which is disabled in V1.
- No merge, publish, release, deploy, spending, secrets, restart, Studio
  startup, Safe Recovery exit, or live-save writes.
- No automated independent review/approval or rewriting acceptance thresholds.
- Maximum two attempted proposals for the same exact-head defect.
- No claim of Android/Samsung performance from headless SwiftShader.
- The AI repair executor, always-on service, physical-device tests and
  Chrome screenshot rendering are **not built or enabled here**. They require
  their own scoped design review and authorization.

**Next owner gate:** review the control tower's source and hosted CI evidence;
separately authorize a bounded Chester same-session A/B implementation draft.
