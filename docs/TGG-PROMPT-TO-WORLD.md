# TGG Prompt-to-World — deterministic scene task compiler

Part of the existing Game Studio World Workstation. Open **Build / Buy & room design → Open disposable 3D furnishing editor → TGG Prompt-to-World · disposable scene compiler**. The same Family House review, original catalog renderer, editor history, checkout and scene exporter are reused; no second application, production save, model provider or network request.

Example:

    living room with side table and floor lamp; floor oak; wall sage; budget $400

This compiles a **proposed** two-piece layout from existing catalog IDs and whole-unit finishes, searches the requested authored furnishing pocket deterministically, verifies real scene colliders and interaction approaches through the canonical room validator, and checks the disposable available budget. A correct plan renders the real authored procedural models in an **unapplied** 3D preview. The editor draft and history are unchanged before explicit Apply.

## Supported prompt grammar

One command, up to 240 characters:

    [build] <pocket> with <pieces>; [floor <finish>]; [wall <finish>]; [swatch <existing-id>]; [budget $<whole-dollars>]

Colon instead of "with" is accepted. Pocket aliases: living room, living entry, bedroom desk, bedroom door, kitchen nook, kitchen wall. Pieces separated by commas or "and"; optional small counts, up to four additional pieces. Use common catalog aliases (chair, studio stool, side table, sofa, fridge, TV, area rug, floor lamp, monitor stand, framed art), exact real catalog IDs, or the existing recording workspace / lounge corner / minimal room vocabulary. Finishes and swatches must match the existing definitions (e.g., oak, sage, warm-white, meridian-teal). The floor/wall finish is a **whole-unit material choice**, not new paint geometry. Budget is the explicit limit or remaining disposable funds, whichever is lower.

Unsupported or negative/destructive clauses, unknown objects, incompatible swatches, missing collision data, insufficient funds and impossible arrangements refuse the entire proposal. No partial placement occurs. No terrain sculpting, new mesh synthesis, NPC AI generation, physics simulation, external APIs, arbitrary code or story edits are inferred from a description.

## Edit / preview / stage

- The proposed room JSON is editable: positions, rotations, compatible swatches and existing whole-unit finishes can be changed.
- The original staged furnishings are immutable within this tool; additions retain their compiled catalog IDs and instance IDs, stay within the selected pocket and pass the original collider/seat validator.
- Editing invalidates the old preview. **Validate edited prompt layout** regenerates the genuine detached preview only if all checks pass.
- **Apply prompt layout to disposable editor** uses the existing draft history (Undo/Redo) and existing budget authority. It does not purchase a live item, change a career, write a save, update a project file or launch Unreal. The ordinary editor's separate Apply remains local-memory-only in this disposable host, and close discards the session.
- Any change to the existing draft invalidates stale prompt layouts. No hidden auto-apply.
- Use the existing Live & Unreal review after staging to export a detached scene JSON/SHA receipt. Native asset bindings remain HOLD. Source paths in the plan identify authored catalog/scene/renderer/finish definitions; they are provenance, not imported executable code.

Hosted acceptance uses the actual existing Game Studio browser route and disposable original Family House renderer. No general AI generation or physical/native certification.
