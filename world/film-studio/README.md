# TGG Film Production Supervisor Suite

**Version:** 0.1.0 foundation  
**Status:** Local-first production-control MVP; model, workflow, storage and render adapters are not connected.

The suite establishes two distinct AI-supervised departments under a shared film project record:

- **Digital Production Supervisor:** production command across development, financing, pre-production, principal photography, post-production, delivery, marketing and distribution.
- **Concept Designer Supervisor:** visual development from story brief to approved design package, including world, environment, character, costume, creature, prop, vehicle, set, storyboard, previs, color script, key art and VFX concepts.

The existing TGG Animators Supervisor is a separate connected department workspace. The existing VFX Supervisor remains the VFX department authority.

## Production scale profiles

- **Micro-budget:** minimal locations, compact crew, tightly scoped script and multi-hat staffing.
- **Independent feature:** lean department heads, controlled company moves, realistic post reserve and contingency.
- **Mid-budget studio:** expanded crew, dedicated department staffing and parallel second-unit / post workflows.
- **Tentpole:** multiple units, complex stage/location logistics, specialist safety, large VFX and global delivery.

The tier changes suggested department staffing only. It does not generate a quote or promise a production schedule.

## Five-phase lifecycle and control gates

1. **Development & financing:** IP/chain of title, screenplay, script coverage, audience positioning, packaging, budget top sheet, financing, completion strategy and greenlight.
2. **Pre-production:** script breakdown, stripboard, casting, crew, locations, permits, releases, production design, storyboards, shot lists, previs, camera tests, schedule, call sheets and safety plans.
3. **Principal photography:** AD schedule, daily reports, camera/sound reports, script continuity, stunt/intimacy/specialist safety, second unit, DIT, checksum verification, 3-2-1 backups, cost reports and pickups.
4. **Post-production:** editorial, picture lock, VFX turnovers, ADR, Foley, sound design/mix, score/music rights, color, mastering, captions, subtitles and QC.
5. **Delivery, marketing & distribution:** DCP, ProRes/archive masters, M&E, accessibility/localization, key art, trailer, EPK, festival/sales strategy, exhibitor/distributor outreach, release windows and final delivery sign-off.

## Departments

Executive/development; production management; direction; writing/story; casting/talent; camera; lighting/grip; production sound; production design; costume/HMU; locations/logistics; stunts/safety; animation/VFX; editorial; sound/music; finishing/delivery; marketing/distribution.

The production dashboard shows a department/role map and a lean vs dedicated staffing suggestion. Real people, availability, contracts, union rules, labor compliance, payroll, insurance, bids and permits must be entered and confirmed by authorized production personnel.

## Concept design workflow

Brief → script/sequence reference → research/reference provenance → visual exploration → art direction review → production feasibility → budget/schedule impact → rights clearance → department approval → technical design handoff.

Concept approval requires all eight manual gates: story brief, continuity, visual clarity, practical feasibility, budget impact, rights/provenance, technical delivery specification and authorized approver. At least one deliverable reference and approver identity are required. A reference is not uploaded or independently verified by this MVP.

## Budget model

The local estimator reserves a configurable 10% contingency and 25% post-production reserve, then allocates the remaining planning pool across phases using editable code weights. This is a planning model only, not a line-item budget, financing model, tax-incentive estimate, union quote or investment recommendation. Replace every estimate with actual bids, rates, legal terms and approved finance records.

## AI and integrations

The local copilot foundation is deterministic: it structures project phases, departments, role plans, review gates and budget allocations. It does not claim to generate original images, read scripts, negotiate contracts, forecast box office, or make autonomous creative approvals.

Planned adapters:
- **TGG Model Cloud:** script analysis, breakdown suggestions, creative ideation and schedule-risk explanations, with model/provider provenance and human review.
- **TGG FLOW:** durable task assignment, dependencies, checkpoints, retries, approvals, audit events and notifications.
- **Concept/Graphics Studio:** image generation, boards, reference pinning, asset conversion and approved handoff.
- **TGG Animators Supervisor:** character performance, animation review, mocap and shot continuity.
- **TGG VFX Supervisor:** shot-based VFX, assets, compositing, simulation, render and QC.
- **Unreal / browser runtime:** distinct delivery targets; do not merge renderers or treat one preview as proof for the other.
- **Shared storage:** versioned source artifacts, checksums, permissions and durable project records.

No runtime Gemini, mandatory provider API key, external model account, fake crew booking, fake legal clearance, fake finance approval or box-office guarantee is introduced.

## Run and test

Build with the existing Creative Universe Vite project. Run the domain tests with:

```sh
node --test world/film-studio/test/*.test.mjs
```


## Storyboard and previs planner

The Concept Designer Supervisor now stores sequence shot cards with story beat, shot size, camera movement, lens, duration, actor / subject blocking, visual direction, practical/digital/hybrid strategy and VFX needs. It can assemble a structured prompt package for a future connected image runtime. This is prompt preparation only: no image is generated until a real Model Cloud image adapter is installed, healthy and connected.
