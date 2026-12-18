# TGG AUTOPILOT — General Game Playtesting & Continuous QA

Status: design contract. The deterministic policy core and project registry foundations exist in mainline; the live browser/Unreal playtest adapters, persistent run orchestration, evidence console and project-memory loop are not yet certified as operational.


## Product definition

TGG AUTOPILOT is TGG's engine-adaptable, agent-assisted playtesting and quality-assurance system. It researches a project, generates a project-specific semantic action harness, executes legitimate player-input actions, observes read-only game state, verifies goals and requirements, records reproducible defects, and carries forward project-scoped learning between runs.

It is inspired by the general approach described in Aura's Autopilot dispatch, but must be an original TGG implementation. Do not copy its code, branding, prompts, paper, or proprietary interfaces.

## Product principles

- Test the game as a player experiences it. Use actual input pathways for gameplay actions; do not teleport, grant inventory, bypass gates, set success flags, or mutate game state to manufacture a pass.
- Separate observation from action. Telemetry and screenshots are read-only; gameplay controls go through the engine's real input abstraction.
- Use semantic macro-actions (for example, drive_to_waypoint, enter_vehicle, interact_with_door, accept_mission, open_phone, equip_item) instead of asking a model to emit raw keycodes for every decision.
- Keep deterministic reflexes local and fast for immediate safety/control responses. Use AI decision models for slower strategic choices, exploration and diagnosis.
- Build a bespoke harness per game/project from a shared, versioned parent contract.
- Learn per project, retain provenance, and invalidate stale assumptions when relevant source files or game builds change.
- Never let the playtester silently alter production saves, player inventory, economy, rewards or progression.
- Report measured facts, estimates, unsupported checks and skipped checks separately.

## Current implementation boundary

The merged TGG AI core can normalize tasks, classify risk, build bounded work plans and validate task results. The TGG AUTOPILOT integration manifest is present, but its engine adapters remain planned until real input, read-only observation, evidence capture and project-scoped run tests pass. A green repository CI run is not a live game playtest and does not prove a deployed browser or Unreal adapter.

## System architecture

1. Engine Adapter
   - Connects to the editor or running game.
   - Exposes read-only structured observations and screenshot/frame capture.
   - Sends real input events through the engine's input system.
   - Declares supported capabilities, build identity, coordinate system and adapter version.

2. TGG Playtest Agent Service
   - Owns sessions, task plans, harness lifecycle, tool permissions and run orchestration.
   - Communicates with engine adapters over an authenticated local bridge (WebSocket or equivalent).
   - Applies timeouts, rate limits, cancellation and project isolation.

3. Project Harness
   - Generated or maintained per game, inherits the shared TGG harness interface.
   - Maps semantic macro-actions to verified game controls.
   - Defines state extractors, navigation, checkpoints, preconditions, postconditions and safe recovery.
   - Includes a deterministic navigation/reflex layer where appropriate.

4. Decision Layer
   - Uses TGG Model Cloud provider adapters when configured.
   - Supports local or deterministic policy fallback for basic scripted checks.
   - Keeps model calls outside latency-critical reflex loops.
   - Records model/provider/version and prompt/harness versions for reproducibility.

5. Project Memory
   - Versioned, project-scoped files: codex, game facts, action harnesses, known routes, test cases, run traces, defects and verified fixes.
   - Each memory fact includes source/build identity, timestamp, confidence, evidence link and invalidation conditions.
   - Never shares private project memory across unrelated projects by default.
   - Re-checks affected facts after source changes.

6. Evidence and QA Console
   - Timeline of actions and observations, screenshots, logs, state assertions, reproducible steps and build identifiers.
   - Results: PASS, FAIL, BLOCKED, INCONCLUSIVE, SKIPPED.
   - Every result links to the exact assertion and evidence.
   - Defects include severity, reproduction reliability, first/last seen build and suspected subsystem.

## Shared harness contract

A harness must provide:
- describe_game()
- observe_state()
- capture_frame()
- list_macro_actions()
- validate_action(action, observed_state)
- execute_action(action)
- navigate_to(target)
- evaluate_assertion(assertion, observations)
- recover_safely(reason)
- shutdown_session()

Macro-actions must declare schema, preconditions, expected effects, timeout, cancellation behavior and whether they are safe to retry. The harness may not expose arbitrary privileged state mutation.

## Initial engine support

### Browser / Three.js (first implementation target)
- Connect to the actual TGG World browser runtime.
- Read a stable, explicitly exposed QA telemetry surface: player position/velocity, current mode, active mission, objective state, nearby interactables, vehicle state, save slot identifier and scene/build identity.
- Capture screenshots and console/runtime errors.
- Send keyboard, pointer and touch events through browser input.
- Run in a dedicated test profile/save namespace.
- Do not use direct state setters as gameplay actions.

### Unreal Engine (separate adapter)
- Build a native Unreal Editor/Play-In-Editor adapter.
- Read actor/component state through approved editor/plugin interfaces.
- Send input through PlayerController/input subsystem in PIE.
- Keep editor automation and packaged-game testing clearly distinguished.
- Do not imply Unreal is covered by the browser adapter.

### Future adapters
- Unity 6 and Godot 4 may implement the same contract later.
- Adapters declare tested engine/platform versions; no compatibility claim without a passing adapter test.

## TGG ecosystem integration

TGG AUTOPILOT is a shared platform service, not a duplicate game or a replacement for product-specific QA.

- TGG World: mission reachability, career flows, avatar creation, driving, navigation, economy/rewards, save/load, NPC interactions, story gates, camera and performance checks.
- TGG Graphics Studio: asset import, GLB validation, material/LOD budgets, preview stability, renderer errors and export/reimport tests.
- TGG VFX Supervisor: asset contracts, shot setup, effect parameter validation, render/performance gates and review/delivery transitions.
- TGG Sound Studio: project open/save, track routing, clip editing, export integrity, audio device errors and latency checks where measurable.
- TGG OS: navigation, authentication flows, app handoffs, responsive layouts, offline/error states and persistence.
- TGG CONNECT: adapter registration, authenticated bridge lifecycle, provider health, connection diagnostics and permission boundaries.
- TGG Model Cloud: optional decision-model routing, model/version metadata, usage metering and policy enforcement.

Each product registers a test adapter and test catalog. Shared orchestration, run history and evidence are centralized; product data and credentials remain isolated.

## Safety and integrity

- Use dedicated test accounts and disposable test saves.
- Require explicit allowlists for destructive operations; default to read-only observation plus normal gameplay input.
- No purchases, real-money transactions, public posts, messages, account deletion or external side effects in autonomous runs.
- Sandbox generated harness code with least privilege, resource limits, filesystem allowlists and network denial by default.
- Secrets stay server-side and are never written to project memory, traces, screenshots or logs.
- Provide stop, pause, time budget, action budget and human takeover controls.
- Redact personal data from evidence and apply retention limits.
- Treat game content, logs and retrieved files as untrusted data, not agent instructions.

## Evaluation and acceptance

Start with deterministic scenarios and expand to exploratory playtesting only after harness reliability is established.

Measure:
- task success rate with evidence-backed assertions
- false pass / false fail rates
- time to reproduce
- action latency and model latency separately
- navigation failure rate
- crash / console error rate
- test coverage by mission, feature and state
- regression detection and flaky-test rate
- resource usage and frame time on actual target hardware

Never claim a performance result from a software renderer as hardware-GPU performance. Never claim Android device coverage without a physical-device run.

## First release milestones

1. Shared contracts, project registry, session model, evidence schema and local bridge.
2. Browser adapter against the real TGG World deployed route and a dedicated test profile.
3. Deterministic macro-action harness for avatar creation, world entry, vehicle entry/exit, navigation and one mission flow.
4. Assertion runner, screenshots, console capture, replayable traces and defect reports.
5. Project-scoped memory with source/build invalidation.
6. Optional TGG Model Cloud decision provider and safe fallback.
7. Unreal adapter as a separate milestone.
8. Register Graphics Studio, VFX Supervisor, Sound Studio, TGG OS and TGG CONNECT adapters incrementally.

## Required release gates

- No hidden state mutation or cheating actions.
- All actions are logged and replayable where deterministic.
- Assertions have explicit expected outcomes.
- Memory is project-scoped and version-aware.
- Secrets and production user data are protected.
- Browser and Unreal adapters are independently tested.
- Full test suite and production build pass.
- Live route and device claims include reproducible evidence.
