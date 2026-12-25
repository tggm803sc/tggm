# TGG AI Game Studio Academy 2027

**TGG FIRST. FREE FIRST. GITHUB FIRST.** An original seven-week project-based studio program for indie developers, engineers and technical designers. Start today; use the single official TGG World game, not an imitation or a separate replacement. No enrollment or course fee.

## The virtual studio

Juicy owns creative direction and releases. Director scopes GDD and acceptance; Narrative retrieves the Story Bible; Level Architect builds bounded scene proposals; QA challenges rules and traversability; Reviewer checks evidence and requires owner review. Dev crew and in-game NPC logic are distinct. Reuse TGG FLOW and the Autonomous Development Suite draft #1182 for eventual dispatch; this lab does not enqueue real jobs, install a service, or edit either branch. No paid fallback, personal save access, unattended process recovery, production merge or deploy.

The fourteen original labs are in [curriculum.json](curriculum.json). Each week produces a project deliverable: design brief, crew contract, canon-grounded content package, NPC/level prototype, art/narrative review, adversarial QA packet, and a verified capstone. Use existing Family House native QA as a separate physical movement capstone; the active canon's protagonist Local and cargo/Maya order must remain intact.

## Free working first lab

From the existing repository root, with Node 20+:

```sh
node tgg-autopilot/academy/crew.mjs
node --test tgg-autopilot/academy/crew.test.mjs
```

The CLI reads the real canonical JSON, retrieves the cargo gate and creates three structured artifacts (quest metadata, dialogue brief, abstract layout), runs eight deterministic checks, demonstrates perception/utility/memory expiry, and emits an owner-review-only packet with source SHA-256. It does **not** claim real engine geometry, playable native gameplay, actual model inference or final dialogue.

Optional, explicitly requested local inference, when Ollama is running and the model already exists:

```sh
node tgg-autopilot/academy/crew.mjs --ollama-model tgg-studio-coder:latest
```

The three fixed local-only calls make bounded draft suggestions; their text is unreviewed, never executable, and never automatically accepted as canon or imported into an engine. No remote fallback or credentials. If the server is unavailable, fail rather than pay. Tests mock inference transport; live Ollama remains unverified.

## Final-project evidence

Every feature stays in an isolated branch/worktree; record exact SHA, tests, native run/map/asset hashes, physical input proof where required, and separate save/continue results. No automatic release approval. Do not turn hosted source tests into physical-game claims. Connect the reviewed packet to existing FLOW/Auto Suite only after their own integration and worker safety gates pass. No changes to current live World, production deployments or personal saves.
