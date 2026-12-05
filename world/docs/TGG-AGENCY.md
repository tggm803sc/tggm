# TGG AI Production Agency

The agency turns the existing TGG AI Director into a full production company: a
hierarchical organization of 1,107 registered agent configurations, fifty
departments, eight reusable production pipelines, a dispatcher that assigns
real work, and a headquarters that shows the actual state of every project.

It is a separate module (`src/agency/`) with its own storage key
(`tgg-agency:hq:v1`) and project namespaces. It does not read or write TGG World
career saves, the TGG World production project, the studio scene, the TGG Game
Building App, the Creative Universe or any release artifact. TGG World's
fourteen director departments and its sixteen-stage pipeline are unchanged; the
Agency HQ is a second surface reached from the TGG World main menu.

## Organization

| Level | Population | Role |
| --- | --- | --- |
| 1 | 7 | Executive command: CEO, CTO, CCO, COO, Executive Producer, CQO, CRO |
| 2 | 50 | Department directors, one per department |
| 3 | 150 | Team leads: design, build and quality per department |
| 4 | 900 | Specialists: six tracks × three tiers per department |
| 5 | 8 pipelines | Research, design, asset, code, test, integration, documentation, delivery |

1,107 agent configurations in total. A configuration is a role definition, not
a running model session. Every entry carries:

- a unique id, name, title and department;
- a manager and the reporting chain up to the CEO;
- capabilities, skills, responsibility and instructions;
- required inputs, output format and outputs;
- measurable completion criteria;
- execution limits (concurrent tasks, minutes per task);
- provider/model label, runtime status, work history, quality score and usage.

The registry is generated deterministically from the department table, so ids
survive reloads and tasks can always be traced back to an owner.

## Departments

The fifty departments requested for the agency exist in
`src/agency/departments.js`: executive and project management; game, gameplay,
web, app, backend, frontend, AI, automation, hardware, mobile, cloud, database
and security engineering; 3D, character, animation, environment and world
building; UI/UX, graphic and brand design; music, audio engineering and sound
design; film, editing, cinematography and VFX; storytelling, scriptwriting,
dialogue, mission, level and narrative design; research; product; QA, automated
testing, performance and accessibility; documentation; marketing, advertising,
social, sales, business development and customer support; and release
management.

Each department records a mandate, capabilities, inputs, outputs, review
criteria, specialist tracks and the executive it reports to. Adding a department
is one object in that table; the roster, org chart, directory and dispatcher all
read from it.

## Production workflow

`src/agency/workflow.js` runs the project lifecycle:

1. **Intake.** A project is created with a name, kind, client and brief. The
   brief is analysed into goals, constraints and deliverables without inventing
   content.
2. **Plan.** A factory template creates eight work packages — research, design,
   build, test, review, integration, documentation and delivery — plus an asset
   package when the factory requires one. Each names a department, a required
   skill set, write paths, task-specific instructions, acceptance criteria and
   dependencies. The asset stage depends on research, not design, so design and
   asset can run in parallel while build waits for both.
3. **Staff.** The dispatcher matches required skills to the closest available
   agent, preferring specialists over leads and directors. Every selected agent
   is reserved for that project only, so a second project cannot staff the same
   specialist. Each department team records a manager, and a separate reviewer
   is assigned, never the author.
4. **Dispatch.** Ready tasks are released in dependency order, up to the
   concurrency limit. The owner accepts the assignment, and every delivered
   handoff addressed to the task is accepted before work starts. Two tasks that
   write the same file cannot run at once, and every write path is prefixed with
   the project namespace.
5. **Execute.** In the default local mode the deterministic engine produces a
   real artifact from the brief and the task contract, with five acceptance
   checks. It records zero model calls and zero cost because it is not a
   language model. In provider mode the assigned agent makes a real model call
   through the configured adapter, and only a parsed, non-empty result becomes
   an artifact. Code projects use deterministic, runnable scaffolds for the
   build stage and execute their generated test suite locally.
6. **Review.** A different agent records one of three decisions: approve,
   request-revision or reject. Provider mode makes a second, independent model
   call as reviewer. Approval requires the artifact checks to pass, and a code
   artifact must carry a passing executed test report. Returned work goes back
   to its owner with the reviewer's notes, a preserved artifact version and a
   revision count; only approval completes the task and releases its handoffs.
7. **Integrate.** Integration refuses while any task is incomplete or any
   artifact lacks an approved review. It writes a manifest of paths, revisions
   and quality scores.
8. **Deliver.** Delivery records the version, gate evidence, handover and a
   rollback note.

The workflow also supports manual dispatch, per-task execution, checkpoints,
explicit assignment and acceptance, reassignment of blocked or failed work,
project cancellation and resumption, and a blocked-task monitor that names the
real reason (missing owner, dependency, rejected handoff or provider).

### Teams, handoffs and independent review

Planning records a team structure on `project.team`: a coordinating manager
(the integration department's director), one team per department with its own
manager, members, task ids and task kinds, and an isolation statement. Each task
carries `instructions`, `inputs`, `outputFormat`, `acceptance`, `writes`,
`assignedBy`, `assignedAt`, `acceptedAt` and `handoffIds`.

When an independent review approves a task, `deliverHandoffs` creates a handoff
for every dependent task in the same project. A handoff records:

- the producing and receiving task and agent, plus both departments;
- the real artifact id, path, revision, quality and file count;
- the required inputs, the receiving task's instructions, acceptance criteria
  and expected outputs;
- the review that passed it (reviewer, decision, notes);
- its own state: `delivered`, `accepted` or `rejected`, with timestamps and the
  accepting agent.

The receiving task's `inputs` gains the artifact path and it cannot dispatch
while it has a rejected handoff. Dispatch accepts every delivered handoff and
records that in the audit log. Integration additionally requires an accepted
handoff on every dependency edge, so a project cannot be delivered merely
because tasks share an order.

Artifact paths have one owning task. `recordExecution` refuses to write a path
already owned by another task in the same project and fails that stage as an
explicit `artifact-conflict`, so two agents cannot silently overwrite the same
deliverable. Revisions append to `task.artifacts`; nothing overwrites an earlier
version.

Project teams are isolated by reservation, not by convention: a new plan
excludes any agent still assigned, working, waiting, reviewing, blocked or
failed on another project. Cancelling a project releases its open tasks and
agents but keeps completed artifacts. Resuming re-staffs the stopped tasks from
available agents with the same skills.

### Client operations

`src/agency/clients.js` is the next connected module. It owns its own state and
storage key (`tgg-agency:clients:v1`) and never mutates an agency project.
Client records cover intake and onboarding, requirements and scope, estimate and
quote line items with computed contingency, client approvals, change requests,
milestones and progress, invoice records with payment status, delivery and
handoff recorded from a real agency delivery, and support tickets.

Every financial or external step needs an explicit authorization naming an
actor: quote approval, change approval, invoice send, invoice paid, delivery
handoff and client contact. Without it the state change is refused and an
`authorization-refused` audit entry is written. Authorizations record
`externalEffect: 'none'`; `prepareExternalAction` states plainly that no email,
message or payment integration is connected and nothing was sent. Invoice status
transitions are validated (draft → sent → paid, void from draft or sent), and
nothing ever charges money.

### Honesty rules

### Provider execution

`src/agency/provider.js` builds on the existing AI settings (`app.ai`, stored at
`tggcu:ai:v1`) and the existing `src/ai/` error and retry primitives. It exposes
a common adapter interface for Google AI Studio, TGG AI (OpenAI-compatible) and
a server proxy, plus the local engine as a separate, non-model adapter.

- Route resolution reports `configured` only when the route has the credential
  and URL it requires. Nothing is invented for an unconfigured provider.
- Provider mode is opt-in per run (`execution.mode: 'provider'`). Local remains
  the default and never reports model calls, tokens or cost.
- Each task can select its own model; that model is sent in the real provider
  request and recorded on the task, artifact and usage ledger. Request size,
  response size, HTTP status, request id, attempts and elapsed time are stored
  as execution evidence.
- Calls use structured prompts and strict output parsing, per-call timeouts,
  bounded retries with backoff, cancellation and a per-run budget in model
  calls. Failures become `failed` tasks with a real error code; the project is
  not advanced and no artifact is written.
- Tokens are recorded from the provider's `usage` block. Estimated cost is
  recorded only when the provider returns it or both per-1M-token prices are
  configured; otherwise the call is counted in `costUnknownCalls`.
- API keys are read from the settings object and never copied into agency
  state, prompts, artifacts or logs. Error text is redacted before display.
- A provider task with no parsed result is never marked complete. Review is a
  second model call by a different reviewer, never the author.

### Code scaffolds and executed tests

Code projects (`web`, `game`, `app`, `mobile`, `desktop`, `backend`) no longer
deliver a markdown description as their build. `src/agency/scaffold.js` writes a
deterministic, namespaced scaffold (`src/`, `test/`, README, plus a mobile
manifest or desktop package metadata) and a generated `test/scaffold.test.js`. The test stage runs that suite in an isolated
JavaScript scope with browser and network globals shadowed, under
`node --test` semantics, and records the per-test results, duration and runner
on the task. A failing suite blocks review, and integration checks that every
code file stays inside the project namespace and that an executed test report
exists.

### Project factories

`src/agency/factories.js` defines ten reusable production templates. A factory
is a stage-to-department map plus a deliverable contract; it does not invent
work or claim a result. `planProject` resolves the factory for the project kind,
creates its tasks in dependency order, and assigns registered specialists in
each named department. Agents left working, blocked or failed on another
project are excluded from a new plan.

| Factory | Kind | Build department | Stages | Output |
| --- | --- | --- | --- | --- |
| Game Development | `game` | game-development | 9 (asset included) | runnable game scaffold, tests, asset manifest |
| Website Development | `web` | web-development | 8 | runnable website scaffold, tests, guide |
| Mobile App | `mobile` (legacy `app`) | mobile-development | 9 | PWA shell, manifest, tests, asset manifest |
| Desktop Software | `desktop` | app-development | 8 | desktop UI shell, package metadata, tests |
| Backend Systems | `backend` | backend-engineering | 9 | Node service, contract tests, data manifest |
| Music Production | `music` | music-production | 9 | session, mix checks, release package |
| Video and Film | `film` | film-production | 9 | story, shot plan, edit and delivery package |
| 3D Modeling and Animation | `3d` | 3d-modeling | 9 | topology, animation, budget and export manifest |
| Graphic Design and Branding | `brand` | graphic-design | 9 | positioning, identity rules and asset kit |
| Client Projects | `client` | project-management | 9 | discovery, proposal, acceptance and support handover |

Each project stores `plan.factory`, the full department list, parallel stage
groups and a `team` record with the coordinating manager, department teams,
selected author and reviewer agent ids. Writes stay inside the project
namespace; the asset stage writes `assets/manifest.md`, and non-code factories
deliver deterministic production documents rather than pretending to render
media files.

### Honesty rules

- A task is not complete because it was created; it completes only after an
  artifact exists and a different agent approves it.
- An external provider executes only when it is configured and the run is in
  provider mode. An unconfigured provider stays disabled, and a failed call
  leaves the task failed with no artifact rather than inventing a result.
- Local artifacts are labelled `(local engine)` and describe themselves as
  computed documents, not AI writing. Local usage shows `modelCalls: 0` and
  `costUsd: 0`.
- Every state change appends to the audit log; every project keeps its own
  namespace, tasks, evidence and checkpoints.

## Headquarters

The HQ (`src/agency/ui/hq.js`) is reachable from the TGG World main menu as
**Agency HQ** and has fifteen sections:

- **Command** — portfolio statistics, execution mode, provider status and
  settings, budget and concurrency, factory catalogue, project intake, recent
  activity, resets.
- **Organization** — executive chart and 50 department hierarchies with 150
  leads and their specialist counts.
- **Departments** — searchable directory of all fifty departments.
- **Agent roster** — search and filter across 1,107 configurations; click any
  agent to read its instructions, inputs, outputs, criteria, limits and work
  history.
- **Projects** — project cards with progress, quality, manager, team count and
  handoff status, full task table with dependencies and reviewers, integration
  manifest and delivery record.
- **Teams & handoffs** — the coordinating manager, every department team and its
  members, a dependency table with inbound handoff status, the handoff ledger,
  independent review decisions, artifact versions with provider/model/latency/
  token/cost evidence, blocked work and resume.
- **Clients** — intake and onboarding, requirements, estimate and quote builder,
  change requests, milestones, invoice records and payment status, delivery
  handoff, support tickets, authorization records and the client audit log. One
  authorization block gates the financial and external actions.
- **Task board** — assigned / working / reviewing / completed / blocked columns
  with run, approve, revision, reject and reassign actions.
- **Pipelines** — the eight reusable production systems and their steps.
- **Asset library** — every artifact revision with its checks and full content.
- **Reviews** — pending decisions and the full review record.
- **Test results** — every acceptance check and executed scaffold suite with
  pass/fail.
- **Budget & usage** — engine runs, model calls, tokens, estimated cost,
  unknown-cost calls, per-model and per-provider usage, call budget and
  concurrency limit.
- **Blocked** — blocked and failed tasks with reasons and dependencies.
- **Audit log** — the event history and saved checkpoints.

The interface is responsive: three-column tabs on phones, single-column roster,
horizontally contained tables and board, and 44 px minimum tab targets.

## Verification

- `test/agency.test.js` — registry, workflow, orchestration and persistence.
- `test/agency-scaffold.test.js` — 9 tests covering the six code layouts,
  namespaced paths, generated test files, the isolated runner, failing-test
  detection, latest-artifact lookup and markdown export.
- `test/agency-provider.test.js` — 15 tests covering route resolution, real
  success with tokens, cost, request/response and timing evidence, review,
  task-specific model selection, secret echo, auth, rate-limit, timeout,
  cancellation, budget and malformed-output failures, a full provider run,
  review rejection, scaffolding and the failing-suite gate. Provider success
  and failure paths use an injected fake `fetch`; no real provider credential
  exists in this environment.
- `test/agency-factories.test.js` — 7 tests covering the ten templates, unique
  kinds and valid departments, legacy `app`, per-factory plans and dependencies,
  specialist assignment, all ten brief-to-delivery runs, namespace isolation,
  blocked-agent avoidance and the client department mix.
- `test/agency-teams.test.js` — 19 tests covering team managers and members,
  task contracts, cross-project staffing isolation, dependency gating, explicit
  handoffs with the real artifact reference, parallel design/asset dispatch,
  handoff rejection and reopening, artifact overwrite refusal, all three review
  decisions, preserved revisions, integration gating, explicit assignment and
  acceptance, cancellation and resumption, simultaneous projects, and reload
  persistence of teams, handoffs and review decisions, and reviewer ownership:
  approving or cancelling a project never releases a reviewer that still owns
  another task.
- `test/agency-clients.test.js` — 13 tests covering intake and onboarding,
  requirements and scope, estimates and quotes, authorization refusal and
  approval, change requests, milestones and progress, invoice transitions and
  payment records, delivery handoff against a real delivered project, project
  mismatch refusal, support tickets, external-action honesty, and isolated
  client persistence.
- Full suite: `npm test` → **731/731** passing; build exit 0
  (`world-C-3fxemT.js` 574.05 kB / 185.42 kB gzip, `main-D-wJfMeW.js`
  1,159.26 kB / 397.16 kB gzip).
- Browser (cloud Chrome, rebuilt preview): the code example produced a
  delivered `web` project with 8/8 tasks, five namespaced files
  (`src/core.js`, `src/app.js`, `src/index.html`, `src/styles.css`,
  `test/scaffold.test.js`), 4/4 executed tests in both the build artifact and
  the test stage, an integration manifest whose five checks all passed, and
  0 model calls / $0.00. No console errors.
- Provider failure path in the same browser: TGG AI was saved with a deliberately
  unreachable base URL. Provider mode started the document example; the research
  call failed with `api.network: Failed to fetch` after 3 attempts, left
  `research` failed with 0 artifacts, kept the other seven tasks assigned, and
  the project stayed `in-production`. Usage recorded 0 model calls, 1 failure and
  3 provider attempts. The test key never appeared in agency state and was
  cleared afterwards. No uncaught errors.
- Factory browser pass (fresh agency state, cloud Chrome): the Command tab
  rendered ten factory cards. Each was selected through the real intake form
  and run to delivery. All **10/10 projects delivered**, with 8–9 tasks each,
  9–10 selected agents, 8–9 departments, 26 generated code files across the five
  code factories, executed suites (`4/4` web/mobile/desktop, `4/4` game,
  `3/3` backend), an `assets/manifest.md` for the eight asset factories, passing
  integration checks and 0 model calls / 88 local runs. No console errors.
- Provider status in that browser: TGG AI remained **not configured** after the
  test key was cleared. No live model call was attempted, and no successful
  provider call is claimed.
- Handoff browser pass (fresh agency state, cloud Chrome): a `game` project was
  created through the real intake form and run to delivery — 9/9 tasks, 9
  department teams, a named coordinating manager, 9 assigned roles, **9/9
  handoffs accepted**, 9 local artifacts, 0 model artifacts / 0 calls, passing
  integration checks and $0.00. The Teams & handoffs tab rendered dependency,
  handoff, review and execution-evidence tables (36 rows), with `local` engines
  and no provider/model claim. No console errors.
- Client browser pass in the same session: Crown Records was created from the
  form and linked to the delivered project. Onboarding required a checklist and
  completed; requirements, a 2 × $1,500 estimate with 10% contingency ($3,300),
  a draft quote, authorization refusal and then approval, one approved change
  request, one completed milestone, `INV-0001` created → sent → paid (each gated
  by authorization), a resolved support ticket and a delivery record were all
  exercised through the UI. Five authorization records were written, all with
  `externalEffect: none`; no message or charge was performed.
- Persistence: reload restored the delivered project, all 9 accepted handoffs,
  the department teams and review decisions from `tgg-agency:hq:v1`, and the
  client stage, quote, invoice, authorizations and audit from
  `tgg-agency:clients:v1`.

## Limitations

- No real provider credential exists in this development environment. Provider
  success and failure behavior is verified with an injected fake `fetch`, plus a
  real browser run against an unreachable endpoint; it has not been exercised
  against a live model.
- Generated code scaffolds are small, deterministic applications (a board or
  counter with a unit-tested core), not arbitrary model-written software. In
  provider mode the model writes documents and reviews; the code build and test
  stages stay deterministic so their results are executable evidence.
- The mobile scaffold is an installable web-app shell, not a native Android or
  iOS package; the desktop scaffold is a UI shell with package metadata, not a
  signed installer. No store packaging is performed.
- Music, film, 3D and brand factories deliver structured production documents
  and an asset manifest. They do not render audio, video, meshes or logos.
- Handoffs are structured records with real artifact references and review
  evidence. They are not free-text conversations between running agents, and
  agents do not message each other outside the workflow.
- Artifacts are stored inside the agency state in `localStorage`; large projects
  will hit browser storage limits. There is no server-side database.
- Review is automated against the artifact's own checks. Human sign-off is still
  required before release, and the UI says so.
- No physical Android or iOS device has been used; mobile verification is a
  browser viewport check.
- The agency does not publish, deploy or release anything.

## Backlog

- [x] Agent registry with 1,107 role configurations and a five-level hierarchy.
- [x] Fifty departments with mandates, inputs, outputs and review criteria.
- [x] Agent management fields: owner, manager, skills, status, priority,
      dependencies, inputs, artifacts, history, quality, provider, limits and
      usage.
- [x] Project intake, analysis, planning, staffing and eight-package pipeline.
- [x] Dispatcher with skill matching, dependency order, concurrency limits,
      write-conflict prevention, provider gating and reassignment.
- [x] Review gate, rejection and correction, integration manifest, delivery
      record and checkpoints.
- [x] HQ dashboard with command, org chart, departments, roster, profiles,
      projects, board, pipelines, assets, reviews, tests, budget, blocked and
      audit views.
- [x] Tests for every subsystem and a full brief-to-delivery run.
- [x] External provider adapters, opt-in provider mode, structured prompts and
      parsing, timeouts, retries, cancellation, failure recovery, secret
      redaction, token tracking and conditional cost accounting.
- [x] Runnable code scaffolds with executed tests and a passing-suite gate.
- [x] Ten project factories with stage-specific departments, asset packages,
      team records and code layouts for mobile and desktop.
- [x] Department teams with named managers, reserved specialists and isolated
      staffing across projects.
- [x] Explicit task assignment, acceptance, completion, rejection,
      revision and reassignment with a full audit trail.
- [x] Structured handoffs carrying the real artifact reference, instructions,
      required inputs and acceptance criteria, with dependency and overwrite
      protection.
- [x] Independent review with approve, request-revision and reject decisions,
      preserved artifact versions and review history.
- [x] Client operations: intake, scope, estimates, quotes, approvals, change
      requests, milestones, invoice records, delivery handoff and support
      tickets behind explicit authorization.
- [ ] Live-provider verification with a real credential and a second reviewer
      model.
- [ ] Cross-project dependency support and scheduled work queues.
- [ ] Artifact diffing between revisions and a restore action.
- [ ] Connect an email, e-signature or payment provider to client operations
      (currently records and authorization only; nothing is sent or charged).
- [ ] Server-side persistence for projects larger than browser storage.
- [ ] Human review UI with comments on individual artifact sections.

## Files

| File | Purpose |
| --- | --- |
| `src/agency/departments.js` | Executives, fifty departments, lead tracks, reporting map |
| `src/agency/roster.js` | Registry generation, validation, skill search, org chart, pipelines |
| `src/agency/factories.js` | Ten production templates: stage departments and deliverables |
| `src/agency/workflow.js` | Intake, teams, assignment, handoffs, dispatch, execution, review, cancellation, integration, delivery |
| `src/agency/clients.js` | Client intake, scope, estimates, quotes, approvals, milestones, invoices, delivery handoff, tickets, authorization |
| `src/agency/provider.js` | Provider routes, adapters, prompts, execution, review, usage, cancellation |
| `src/agency/scaffold.js` | Runnable code layouts, generated tests and the isolated test runner |
| `src/agency/store.js` | Versioned persistence and corrupt-state refusal |
| `src/agency/ui/hq.js` | Headquarters interface |
| `src/agency/ui/agency.css` | Responsive agency styles |
| `test/agency.test.js` | Registry, workflow, orchestration and persistence tests |
| `test/agency-provider.test.js` | Provider success, failure, review, usage and redaction tests |
| `test/agency-scaffold.test.js` | Scaffold generation, isolation and executed-test tests |
| `test/agency-factories.test.js` | Factory catalogue, plans, delivery and isolation tests |
| `test/agency-teams.test.js` | Teams, handoffs, review decisions, cancellation and isolation tests |
| `test/agency-clients.test.js` | Client operations, authorization gates and persistence tests |
