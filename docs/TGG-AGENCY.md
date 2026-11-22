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
2. **Plan.** Eight work packages are created: research, design, build, test,
   review, integration, documentation and delivery. Each names a department, a
   required skill set, write paths, acceptance criteria and dependencies.
3. **Staff.** The dispatcher matches required skills to the closest available
   agent, preferring specialists over leads and directors. A separate reviewer
   is assigned, never the author.
4. **Dispatch.** Ready tasks are released in dependency order, up to the
   concurrency limit. Two tasks that write the same file cannot run at once,
   and every write path is prefixed with the project namespace.
5. **Execute.** The local deterministic engine produces a real artifact from the
   brief and the task contract, with five acceptance checks. It records zero
   model calls and zero cost because it is not a language model.
6. **Review.** A different agent approves or returns the work. Approval requires
   the artifact checks to pass; returned work goes back to its owner with the
   reviewer's notes and a revision count.
7. **Integrate.** Integration refuses while any task is incomplete or any
   artifact lacks an approved review. It writes a manifest of paths, revisions
   and quality scores.
8. **Deliver.** Delivery records the version, gate evidence, handover and a
   rollback note.

The workflow also supports manual dispatch, per-task execution, checkpoints,
reassignment of blocked or failed work, and a blocked-task monitor that names the
real reason (missing owner, dependency or provider).

### Honesty rules

- A task is not complete because it was created; it completes only after an
  artifact exists and a different agent approves it.
- Only the local engine executes. External providers are listed as **not
  configured** and disabled; dispatch and execution stop rather than invent a
  model result. Usage shows `modelCalls: 0`.
- Local artifacts are labelled `(local engine)` and describe themselves as
  computed documents, not AI writing.
- Every state change appends to the audit log; every project keeps its own
  namespace, tasks, evidence and checkpoints.

## Headquarters

The HQ (`src/agency/ui/hq.js`) is reachable from the TGG World main menu as
**Agency HQ** and has thirteen sections:

- **Command** — portfolio statistics, executive mandates, project intake,
  provider status, recent activity, resets.
- **Organization** — executive chart and 50 department hierarchies with 150
  leads and their specialist counts.
- **Departments** — searchable directory of all fifty departments.
- **Agent roster** — search and filter across 1,107 configurations; click any
  agent to read its instructions, inputs, outputs, criteria, limits and work
  history.
- **Projects** — project cards with progress and quality, full task table,
  integration manifest, delivery record.
- **Task board** — assigned / working / reviewing / completed / blocked columns
  with run, approve, return and reassign actions.
- **Pipelines** — the eight reusable production systems and their steps.
- **Asset library** — every artifact revision with its checks and full content.
- **Reviews** — pending decisions and the full review record.
- **Test results** — every local acceptance check with pass/fail.
- **Budget & usage** — engine runs, model calls, cost, call budget and
  concurrency limit.
- **Blocked** — blocked and failed tasks with reasons and dependencies.
- **Audit log** — the event history and saved checkpoints.

The interface is responsive: three-column tabs on phones, single-column roster,
horizontally contained tables and board, and 44 px minimum tab targets.

## Verification

- `test/agency.test.js` — 20 tests covering the registry (counts, hierarchy,
  uniqueness, completeness), all fifty departments, skill matching, brief
  analysis, planning and dependencies, concurrency, file-conflict prevention,
  execution artifacts, self-review refusal, rejection and correction, approval
  evidence, provider gating, reassignment, executor failure, checkpoints, a full
  brief-to-delivery run, project isolation, the blocked monitor, persistence and
  corrupt-state refusal.
- Full suite: `npm test` → **658/658** passing; build exit 0
  (`world-CxQVvKti.js` 442.46 kB / 147.77 kB gzip).
- Browser (cloud Chrome, rebuilt preview): Agency HQ opens from the menu;
  running the example project produced 8 work packages, 8 artifacts at 100%,
  8 reviews, an integration manifest with 8 paths and a v0.1.0 delivery record,
  with 0 model calls. The asset library opened the delivery record content, the
  roster search returned 25 animation matches and an agent profile showed its
  instructions and criteria, all fifty department cards and 150 lead rows
  rendered, the test dashboard showed 40/40 passing checks, and the budget
  dashboard showed 8 local runs and 0 model calls. At a true 390 px viewport the
  page had no horizontal overflow; tables and the task board scroll inside their
  own containers.
- Persistence: reloading the page restored the project, its 8 completed tasks
  and 8 reviews from `tgg-agency:hq:v1`.

## Limitations

- The local engine writes real, structured documents from the brief. It does not
  write application code that runs, and it does not call a language model. A
  configured external provider is not wired into execution yet; the provider
  entry is intentionally disabled rather than simulated.
- There is no conversation or free-text handoff between agents. Handoffs are
  structured task records, which is what the workflow enforces.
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
- [ ] External provider execution with per-call cost accounting (requires a
      configured provider and explicit authorization).
- [ ] Cross-project dependency support and scheduled work queues.
- [ ] Artifact diffing between revisions and a restore action.
- [ ] Server-side persistence for projects larger than browser storage.
- [ ] Human review UI with comments on individual artifact sections.

## Files

| File | Purpose |
| --- | --- |
| `src/agency/departments.js` | Executives, fifty departments, lead tracks, reporting map |
| `src/agency/roster.js` | Registry generation, validation, skill search, org chart, pipelines |
| `src/agency/workflow.js` | Intake, planning, dispatch, execution, review, integration, delivery, checkpoints |
| `src/agency/store.js` | Versioned persistence and corrupt-state refusal |
| `src/agency/ui/hq.js` | Headquarters interface |
| `src/agency/ui/agency.css` | Responsive agency styles |
| `test/agency.test.js` | Registry, workflow, orchestration and persistence tests |
