# ONE TGG OS — integrated evidence hub and safe handoff queue

This branch connects the **five draft PR tracks** through a single GitHub-backed registry, typed handoff planner, CI verification gate, and downloadable HTML dashboard. **It does not merge any existing PR, deploy production, or activate an unmerged workflow.**

## Five linked tracks

| Source PR | Service | Shared integration interface | Remaining owner gate |
| --- | --- | --- | --- |
| [#602](https://github.com/tggm803sc/tggm/pull/602) | CONNECT Security and Worker Queue | Scoped worker queue and protected task evidence | Independent security review, relay setup and approval |
| [#592](https://github.com/tggm803sc/tggm/pull/592) | TGG Native Coding Agents | Issue-to-bounded-fix **preview** routing | Actions-created PR permission; separate owner activation |
| [#594](https://github.com/tggm803sc/tggm/pull/594) | TGG Fish Browser | Approved public-site **inspection** plan and evidence | Owner privacy review; workflow activation |
| [#595](https://github.com/tggm803sc/tggm/pull/595) | TGG Review Suite | GitHub PR risk, governance and verification evidence | Human finding review and owner activation |
| [#606](https://github.com/tggm803sc/tggm/pull/606) | TGG TV Renderer Lifecycle | Hosted Chromium context release and replacement-session controls | Native Samsung browser and remote acceptance |

## Integration that actually works now

1. GitHub Actions on this PR runs the **ONE TGG OS Integration** safety suite.
2. With GitHub's short-lived read-only token, the collector reads the five *current* PR heads, exact-head GitHub Actions workflow runs, and source contract files from GitHub. **The collector never uses a previously green SHA to clear a new commit.**
3. It checks that each PR is still an open draft with the intended branch and base. For CONNECT, it also requires the pinned combined revision `b6d16b6505df602110e55b304f8c8b15724dd330`. For TV, it requires `6d8919b940ead1735b3759cc0739f51c05be6bc9` on #606, which is stacked on #604 over #589 and protected #537.
4. It writes one `snapshot.json`, readable `summary.md`, offline `dashboard.html`, and `handoff-plans.json` as a seven-day GitHub Actions artifact.
5. Each route is **typed, read-only and preview-only**. It supplies the exact workflow filename and safe input schema for native-patch preview or public Fish inspection, and links other results via GitHub—not through a second, unauthorized task database.

These connections are **evidence and workflow contracts**, not live service-to-service network connections. No private CONNECT endpoint, credentials, source checkout on The-Studio, GitHub write token, local models, or mobile dashboard deployment is assumed.

### Preview a safe handoff

```sh
node tgg-one-os/plan.mjs --operation status
node tgg-one-os/plan.mjs --operation review-report --pr 606
node tgg-one-os/plan.mjs --operation native-preview --issue 600 --agent scout
node tgg-one-os/plan.mjs --operation fish-inspect --site mdn --path JavaScript
node tgg-one-os/plan.mjs --operation tv-evidence
node tgg-one-os/plan.mjs --operation connect-status
```

These commands generate **plans only**. No `workflow_dispatch`, branch write, task claim or private relay connection is attempted. User-provided shell commands, unapproved sites, arbitrary PR IDs, unsafe relative paths, unapproved workers, and automated merges fail closed.

## The handoff graph

```text
TGG Fish public evidence ------> TGG Review risk and governance evidence
                                       |
Freebuff TV telemetry --------> TGG Review ------> owner triage
                                       |
                                 approved issue recipe
                                       |
                               Native Agents preview
                                       |
                             owner-authorized draft PR
                                       |
                      CONNECT server-owned workflow verification
                                       |
                       independent human security/merge signoff
```

The final branch/PR-writing step is **not implemented or enabled** by this hub. It remains inside the separately reviewed native-agent and CONNECT interfaces with their own approval and authentication requirements. Nothing here bypasses those controls.

## Tests and limitations

```sh
node --check tgg-one-os/registry.mjs
node --check tgg-one-os/bridge.mjs
node --check tgg-one-os/collect.mjs
node --check tgg-one-os/plan.mjs
node --test tgg-one-os/bridge.test.mjs
```

Tests cover five PR identities, 24 exact-head workflow contracts, missing/running/failed/drifted checks, no owner approval from CI success alone, bounded native preview, public site path injection, forbidden PRs and operations, and offline dashboard HTML escaping.

**Still blocked until explicit owner action:** merging the individual reviewed drafts; configuring the private CONNECT master and scoped adapter credentials; enabling Actions-created PRs; activating default-branch dispatch workflows; Samsung hardware acceptance; deploying a unified mobile UI. CI evidence is not production readiness.

**Protected:** PRs #522, #531, #537; `main` (V135); existing production services, live saves, and The-Studio Safe Recovery Mode. No merge, publish, restart, or local execution performed.

**TGG FIRST. FREE FIRST. GITHUB FIRST. ONE TGG OS.**
