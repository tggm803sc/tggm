# TGG Workbench — Slice 3: skills library and tool adapter registry

Date: 2026-11-28 · Baseline `f43d037` · Implementation commit `b0425bd` ·
Search follow-up `ba65f66`

## What this increment is

Two pieces of work on the existing Workbench foundation, without replacing it:

1. **A persisted Skills Library.** A skill is a named definition with an
   append-only version history. Editing writes a new version and returns the
   skill to draft; validation checks the version as written; activation is a
   separate reviewer decision; rollback restores an earlier body *as a new
   version* rather than rewinding history. An agent is pinned to an exact
   version, and the pin is refused when the agent does not already declare the
   skill's capabilities.
2. **A tool adapter registry whose health checks report what they actually
   found.** Five adapters are declared — TGG ProjectForge, TGG DevSpaces,
   GitHub, local development execution and build/test services — each with its
   capabilities, operations, required permissions and approval policy. A probe
   looks for the host bridge that would supply the capability. None ships in this
   build, so every probe reports `unavailable` with the missing bridge named.

The slice-1 and slice-2 foundation is extended, not replaced: the store document
moves from version 2 to version 3 through a migration that keeps every workspace,
work order, checkpoint, agent, task and activity record. **No runtime, model call
or network call was added.** Execution is still refused at the single boundary in
`src/workbench/execution.js`.

## Composition

| Layer | File | Responsibility |
| --- | --- | --- |
| Adapter catalog | `src/workbench/adapters.js` (new) | five declarations, connection states, enable/disable/retire graph, the real `probeAdapter` |
| Contracts | `src/workbench/contracts.js` | skill and adapter shapes, skill status graph, `validateSkillVersion`, `checkSkillPin`, `normalizeCredentialReference`, store version 3, payload version 3 |
| Store | `src/workbench/store.js` | v2→v3 migration, skill versioning/validation/activation/rollback, pins, allow-lists, adapter lifecycle and probing |
| Service | `src/workbench/service.js` | audited mutations and three additive permission gates |
| View model | `src/workbench/workbench-model.js` | skill ordering and version labels, adapter tone/usable helpers, pin joins |
| Shell | `src/workbench/workbench.js` + `.css` | Skills library and Tool adapters sections, pin controls, allow-list on the agent form, responsive shell fix |
| Tests | `test/workbench-skills.test.js` (new) | 11 tests |

Shared change: three additive permission actions in `src/engineering/permissions.js`
— `workbench.skills.manage` (operator, admin), `workbench.skills.publish`
(reviewer, admin) and `workbench.adapters.manage` (admin). TGG Flow stays frozen
at `885da33`; ProjectForge, its Console and VenueOS are untouched.

## What the contract refuses

| Refusal | Code | Why it exists |
| --- | --- | --- |
| Validating a version with no capability | `skill_invalid` | a skill that grants nothing would still look like a capability |
| Naming a permission that is not an Engineering action | `skill_invalid` | a skill declares permissions; it never creates them |
| Activating an unvalidated version | `invalid_skill_transition` | activation is a decision about a specific version |
| Pinning a skill that is not active | `skill_not_active` | a draft or archived definition must not reach an agent |
| Pinning a capability the agent lacks | `skill_capability_unavailable` | an agent must not gain rights because a skill asks for them |
| Recording a token as a credential reference | `credential_reference_rejected` | a reference is a name the host resolves, never the secret |
| Testing an unconfigured or retired adapter | `adapter_not_configured`, `adapter_retired` | a probe with nothing behind it proves nothing |
| Moving an adapter out of retired | `invalid_adapter_transition` | retiring is permanent |

## Searching the library

The specification asked for search over the skills library and the first cut only
listed. `searchSkills` in `src/workbench/workbench-model.js` is a pure filter over
the name, the description and the capabilities the **current** version declares —
a capability dropped in a later version is no longer what the skill claims, so it
does not match. It is case-insensitive and whitespace tolerant, and an empty
query returns every skill unchanged.

The library view filters as you type. Each keystroke re-renders the page, so the
rebuilt input is re-focused with the caret at the end; without that, typing would
stop after one character. The panel title switches to `n of m shown`, and a query
that matches nothing explains what search covers instead of looking like an empty
library.

## Status ledger

| Area | Status | Evidence |
| --- | --- | --- |
| Store migration v2 → v3 | Complete | hand-built v2 document test; the browser's real slice-2 document loaded as v3 with agents and tasks intact |
| Skill create / version / validate / activate / deprecate / archive | Complete | unit tests; every step driven in the browser |
| Rollback as a new version | Complete | writes version 3 from version 1, leaves versions 1–2 untouched, returns the skill to validated |
| Skill → agent pin with version | Complete | pin accepted for a capable agent, refused for one missing `draft-notes`, both in the browser |
| Skill search by name, description and current capability | Complete | unit test over fixtures and over stored records; typed one character at a time in the browser |
| Adapter register / configure / test / enable / disable / retire | Complete | unit tests; register, configure, test, disable, enable exercised in the browser |
| Adapter health checks report real results | Complete | both registered adapters reported `unavailable` naming the missing bridge |
| Adapter reaching `tested` | Complete in code, not observed in the browser | covered by a unit test that supplies a bridge; no bridge exists in this build |
| Credential references without secrets | Complete | `host:…` accepted, four token shapes refused |
| Agent adapter allow-lists | Complete | validation and dedupe tested; empty list means none allowed |
| Audited skills and adapter changes | Complete | 61-record chain verified in the browser after the run |
| Execution, DevSpaces, GitHub, Build Studio, ProjectForge integration | Not started | unchanged by this slice |
| Windows host adapter, Android client | Not started | needs its own tested adapter |

## Checks actually run

| Check | Command | Result |
| --- | --- | --- |
| Workbench suites | `node --test test/workbench-*.test.js` | **39 tests, 0 failed**, exit 0 (27 before, 12 new) |
| Full suite | `npm test` | **1209 passed, 0 failed**, exit 0 (was 1197) |
| Production build | `npm run build` | exit 0, 5.43 s, `dist/assets/workbench-BoDKrMV0.js` 130.12 kB (32.99 kB gzip), `workbench-CwiL0UKz.css` 16.11 kB (3.85 kB gzip) |

The 12 new tests cover: a v2 document keeping its agents and tasks while loading
as v3 and not being rewritten during load; the full skill lifecycle including an
unchanged-version refusal and terminal archive; validation refusing an unknown
permission and an empty capability list; a pin refused for a missing capability
without widening the agent; operator authoring but not publishing, with the
denial audited; adapter registration, configuration, a real negative probe, a
passing probe with a supplied bridge, reconfiguration clearing the old result,
and retire; a bridge without authorization; four credential shapes refused; an
allow-list naming only declared adapters; an export carrying skills and adapters
and still verifying after tamper; and stored pins to a missing skill or beyond
its current version rejected at load. The twelfth covers search over both
hand-built fixtures and records the store actually produced, including the rule
that only the current version's capabilities count.

Two existing tests changed for the version bump only: the slice-1 migration test
now expects version 3, and the slice-1 export test now expects the two additive
count keys.

## Browser evidence

Chromium against the preview origin, with the real slice-2 document already in
the profile.

- **Migration:** after the first write the Settings panel read `DOCUMENT VERSION
  v3` with no load error, and still showed 2 agents and 3 tasks from slice 2.
- **Skills:** created "Release-note drafting" → `DRAFT V1`; Validate →
  `VALIDATED`; Activate → `ACTIVE`; pinned to "Harbour reviewer" → "Pinned
  “Release-note drafting” v1."; a second agent declaring only `read-brief` was
  refused with "Agent “Narrow tools” does not declare draft-notes; a skill cannot
  grant a capability the agent does not have."; a new version produced `DRAFT V2`
  with both versions listed; "Rollback to v1" produced `VALIDATED V3` with the
  version-1 instructions restored and three versions recorded.
- **Adapters:** registered TGG ProjectForge and TGG DevSpaces with
  `host:forge` / `host:devspaces`; both health checks reported `UNAVAILABLE` —
  "this build has no TGG_PROJECTFORGE_CONSOLE host bridge" and "no TGG_DEVSPACES
  host bridge"; disable and enable changed the status chip; reconfiguring
  ProjectForge cleared its previous test and returned it to `CONFIGURED`.
- **Search:** typing `draft` one character at a time kept focus in the input and
  narrowed the panel to `1 of 1 shown`; `draft-notes` matched the declared
  capability; `zzz-nothing` showed `No skill matches “zzz-nothing”` with the
  explanation that search covers name, description and current capabilities;
  clearing the field restored `1 of 100 recorded`.
- **Audit:** "CHAIN VERIFIED — 61 records" after the run.
- **Execution:** Agent Studio still reads `AVAILABLE NO` with both execution
  adapters "not connected".
- **Layout:** no horizontal overflow at 1440 px (document 1425) or 440 px
  (document 425) on either new section.

## Two defects found and fixed during the slice

1. **The register-adapter form submitted the wrong adapter.** The submit handler
   closed over the selection computed at render time, while the select changes
   without a render, so it registered the first available adapter instead of the
   chosen one. It now reads the live form value. The browser recorded the effect
   before the fix, which is how it was found.
2. **The rail was clipped instead of scrollable on a phone.** At ≤980 px the
   shell column was `1fr`, so the nav row's content widened the whole shell to
   1030 px inside a 440 px viewport and the nav's own scroller never scrolled —
   Settings was unreachable. It is now `minmax(0, 1fr)`, matching the desktop
   rule: the nav scrolls (401 px client, 1030 px content) and the last section is
   reachable.

## Limitations

- No adapter is connected and no execution path was opened. A health check that
  passes records that an interface answered; it does not enable execution.
- The `tested` adapter state is proven by unit test with a supplied bridge, not
  observed in the browser, because this build has no bridge to supply.
- Adapter probes check for a global host bridge; they do not perform network
  calls, so no real GitHub, ProjectForge or DevSpaces interaction is claimed.
- 440 px is a viewport emulation in Chromium, not an Android device test.
- Skill inputs and outputs are recorded and displayed but not validated against a
  schema.
- Import of an exported file is still not built; export remains one-way.

Nothing was pushed, merged or deployed. The working tree is clean at the
implementation commit plus this record.
