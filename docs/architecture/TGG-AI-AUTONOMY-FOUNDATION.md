# TGG AI Autonomy Foundation

## Product goal

TGG AI is the persistent coordinator and builder for the TGG ecosystem. It should reduce repeated prompting by waking on schedules and project events, checking the shared task registry, planning bounded batches, dispatching specialist agents, validating outputs, and reporting verified progress.

It is an orchestration product, not a claim that a model can run indefinitely inside a chat session.

## First delivery boundary

The initial implementation in `src/world/ai/tgg-ai-core.js` is a deterministic policy layer:
- classifies work by risk;
- supports observe, recommend, build and release autonomy levels;
- plans bounded batches and respects dependencies;
- surfaces actions outside the current permission level for approval;
- marks agent-reported completion as unverified until independent QA.

It does not yet include a model, persistent database, scheduler, browser, shell, GitHub credentials, or always-on worker. Those are separate adapters and deployment tasks.

## Agent departments

| Agent | Responsibility |
| --- | --- |
| Coordinator | Project registry, priorities, dependencies, work allocation |
| World Builder | TGG World gameplay, missions, systems and runtime integration |
| Character / Graphics | Character Factory, assets, materials, lighting and performance |
| Creative | Story Bible, audio, VFX and production pipeline |
| Engineering | Source changes, integration and migrations |
| QA | Unit, integration, browser, mobile and regression evidence |
| Release | Build artifacts, deployment readiness and rollback plan |

Agents share one project registry and one task history. They do not create competing copies of the same project or override Story Bible canon.

## Autonomy and approvals

- Observe: inspect project state and report.
- Recommend: draft plans, issues and changes for review.
- Build: edit scoped branches, run tests and open draft pull requests.
- Release: prepare release candidates and deployments only when the deployment action has been explicitly approved.

Always require explicit approval for destructive changes, deleting data, changing permissions, spending money, exposing secrets, merging protected changes, or production deployment. Never put secrets in prompts, logs or generated files.

## Persistent runtime architecture

1. **Task registry** — projects, canonical repositories, branches, task status, dependencies and ownership.
2. **Event intake** — scheduled ticks, GitHub webhooks, failed CI, issue/PR updates and user requests.
3. **Planner** — deterministic bounded work plan from the policy core.
4. **Model gateway** — provider-neutral interface; local/rule-based fallback for non-model tasks. No mandatory Gemini runtime and no mandatory external API key for the policy core.
5. **Tool adapters** — scoped GitHub, file, test, build, browser and asset operations.
6. **Evidence store** — commit SHAs, test runs, logs, screenshots, build hashes and deployment receipts.
7. **Supervisor** — retries with limits, conflict detection, pause switch, budget ceilings and approval queue.
8. **Android-first command center** — status, approvals, pause/resume, project selection and concise daily report; desktop remains supported.

## First integration sequence

1. Verify the existing Character Factory Batch A on GitHub CI.
2. Add the policy core and tests.
3. Connect a persistent task store and scheduler.
4. Add read-only GitHub event intake and repository registry.
5. Add scoped branch-based code execution and CI evidence.
6. Add Android-friendly approval/report UI.
7. Add optional deployment adapter with explicit release approval.

## Definition of done for the autonomous loop

A scheduled run can resume after process restart, select a bounded set of eligible tasks, respect dependencies and permissions, write auditable evidence, retry safely, pause on repeated failure, and report what is actually verified. No agent may mark its own output as independently QA-verified.
