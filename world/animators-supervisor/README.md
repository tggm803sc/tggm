# TGG Animators Supervisor

**Version:** 0.1.0 MVP  
**Status:** Production-control prototype; local-first; runtime adapters not yet connected.

TGG Animators Supervisor is the animation department production-control surface for TGG World, TGG Creative Universe, Graphics Studio and cinematic work. It tracks shots, character continuity, clip metadata, retarget profiles, review gates and delivery evidence.

## Existing systems reused

- \`world/src/anim/clips.js\` — eight existing procedural clips: Idle, Walk, Run, Wave, Dance, Cheer, Jump and Stretch.
- \`world/src/anim/timeline.js\` — editable keyframe timeline and clip player.
- \`world/src/anim/mocap.js\` — browser motion-capture workflow; camera/model availability is reported by the existing tool.
- \`world/src/character/retarget.js\` — TGG, Mixamo, Unreal Mannequin and Blender Rigify retarget profiles.
- \`docs/TGG-VFX-SUPERVISOR.md\` — parent visual-production department, including animation/mocap integration.

The catalog in this release is an explicit snapshot of existing capabilities. It is not a live connection to the runtime and does not claim a shot has been rendered or tested in Unreal/Three.js.

## MVP workspaces

1. Overview and production queue.
2. Shot tracking for dialogue, locomotion, interaction, performance, cinematic, vehicle and mocap work.
3. Existing animation clip catalog and a local Motion Take Library.
4. Rig/retarget profile visibility.
5. Eight review gates: identity/rig integrity, timing/silhouette, contacts, continuity, retarget compatibility, runtime evidence, PC/Android performance, provenance.
6. JSON report export and local browser persistence.

## Approval policy

A shot cannot be approved until every review gate is true and four evidence references are supplied (review capture, runtime build ID, performance report and source commit). This MVP records references only; it does not upload or independently verify the referenced files. The UI does not fabricate review evidence; this MVP intentionally fails closed. Local storage is a convenience for this device, not shared production storage.

## Integration roadmap

- **TGG FLOW:** durable shot/task workflow, assignment, checkpoints, retries, review events and approvals. Connector remains unconfigured until a real TGG FLOW API/worker contract is available.
- **TGG World browser:** read-only clip catalog and preview adapter using the existing timeline/player.
- **Unreal:** separate native adapter for Sequencer/Animation Blueprint/retarget validation. No Unreal plugin is claimed in this MVP.
- **Motion take handoff:** in the existing Animation Timeline, open **Motion take receipt** on an already-baked camera or imported-video take and copy the small JSON. In Animators Supervisor, paste it under **Motion Take Library** and optionally link it to the chosen review shot. The receipt keeps a clip ID, source category, TGG rig profile, timing and skeletal track/key counts, not the original filename, actor label, footage, keyframes or facial data. This neither opens a camera nor starts capture, and does not independently certify playback, rig fit or approval. Actual motion files continue to live in the original project; no secondary capture implementation.
- **Graphics/VFX:** synchronize character, camera, effects and audio cues at shot level.
- **PC and Android:** validate frame pacing and asset budgets against real target runtimes before delivery.

No runtime Gemini, mandatory provider API key, new renderer, rig replacement or gameplay/save mutation is introduced.

## Run and test

Open \`index.html\` in a modern browser or serve this folder with any static HTTP server. Run tests with:

\`\`\`sh
node --test tgg-animators-supervisor/test/*.test.mjs
\`\`\`


## Department map

The supervisor coordinates 12 specialist groups: animation direction, character performance, gameplay animation, cinematics, rigging/technical animation, motion capture, facial/dialogue, locomotion/traversal, interaction/props, crowd/background, retarget/engine integration, and animation QA/continuity.

The 10-workspace roadmap distinguishes the active MVP (dashboard, shot planner, clip snapshot, rig-profile inventory, continuity checklist and evidence-reference delivery) from planned performance scrubbing, mocap take review, facial/dialogue review and live gameplay runtime adapters. A workspace marked planned is not advertised as implemented.
