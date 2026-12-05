# TGG Character Studio — Phase 3: Character Factory

Status: implementation specification  
Current implementation base: `main`  
Implementation branches are tracked through pull requests; see the current `world/` source tree.

## Goal

Make the green-coat character the visual reference for a reusable character-production system. The system must produce many distinct, believable people with interchangeable wardrobes and consistent game-ready rigs, without rebuilding every character by hand.

The green-coat reference is a **style and quality anchor**, not a rule that every generated person shares the same face, body, or outfit. Preserve the reference asset and its provenance; do not overwrite it or assume rights to redistribute it.

## Existing foundation to preserve

- `world/src/world/avatar-config.js`: canonical player appearance, face controls, expression and save-safe avatar configuration.
- `world/src/world/game/character-2026.js`: procedural character builder and face geometry.
- `world/src/world/game/identity-library.js`: identity metadata, asset resolution, shared rig/clip loading and figure creation.
- `world/src/world/game/character-catalog.js`: authored cast wardrobe, shared animation vocabulary and distance LOD.
- The current save/profile contract remains authoritative. Character generation must not alter career progression, cash, XP, reputation, relationships, missions or existing saves.
- The current IndexedDB world-asset delivery/library remains the route for approved generated assets. Do not create a second competing asset store.

## Product experience

Add a **Character Factory** entry to TGG Character Studio, with a phone-first layout and a full desktop layout.

The flow:
1. Select a reference/template: green-coat master, another approved library identity, or a blank base.
2. Choose a generation brief: role, age range, presentation, body proportions, face shape, skin-tone range, hairstyle, facial hair, wardrobe category and accessories.
3. Generate a small batch of distinct candidates.
4. Preview each candidate from front, side, back and a close face view.
5. Refine one candidate without losing its identity.
6. Apply one or more wardrobe sets while preserving the person's face and body identity.
7. Validate, approve and deliver the character to World Assets.
8. Assign approved characters to named story roles or the ambient city population.

Every generation receives a stable character ID and seed. Reopening or regenerating the same ID/seed must reproduce the same approved look unless the user explicitly chooses a variation.

## Identity and wardrobe separation

Represent a character as two linked but independently editable records:

- **Identity:** face, head shape, skin material parameters, body proportions, hair, facial hair, rig profile, expression profile and stable seed.
- **Wardrobe:** outfit ID, garment meshes, material/texture set, shoes, accessories, fit adjustments and clothing physics profile.

Changing a coat, shoes or accessories must not silently change the person's face, body, voice, animation identity or save identity. The green coat is one reusable wardrobe item and can be assigned to different characters where fit compatibility permits.

Use modular garments and shared skeletons where compatible. If an asset uses a different skeleton, it must pass a retargeting profile and validation before it can enter the shared cast.

## Realism quality targets

Prioritize the largest visible improvements in this order:

1. Distinct human silhouettes and facial proportions; avoid same-face syndrome.
2. Believable eyes, eyelids, brows, ears, nose, lips, teeth and facial expressions.
3. Natural hair silhouettes and strand/card quality appropriate to camera distance.
4. Skin shading with subtle roughness and normal detail; avoid wax, plastic and uniformly smooth surfaces.
5. Clothing with real folds, seams, layered thickness, fabric-specific roughness and correct fit.
6. Natural footwear, hands and accessories.
7. Animation quality: grounded walk/run cycles, weight shifts, idle variation, conversation gestures, turns and facial expression support.
8. Lighting/material response under Meridian daylight, night, indoor practical lights and wet-weather conditions.

Do not label the current procedural geometry or stylized CC0 samples as photorealistic. Use them as fallback/proxy assets while higher-quality licensed or original assets are developed.

## AI generation architecture

Create a provider-neutral generation interface rather than tying the game to one AI vendor or requiring a runtime API key.

Suggested stages:
- `briefToCharacterSpec`: convert a text brief and approved reference into a structured, validated character specification.
- `generateCharacterCandidates`: request candidate visuals/assets from an explicitly configured generation provider.
- `buildCharacterPackage`: normalize outputs into the TGG character package format.
- `rigAndRetargetCharacter`: attach or map a supported skeleton and animation profile.
- `validateCharacterPackage`: run technical, visual, provenance and budget checks.
- `deliverCharacterPackage`: send the approved package through the existing World Asset delivery and library pipeline.

Generation providers are optional. If no provider is configured or network access is unavailable, the Character Factory must still work using deterministic local presets, existing licensed assets and the procedural builder. Do not add a mandatory API key, runtime Gemini dependency, TinyFish dependency or cloud-only requirement.

AI must not invent asset licences, credits, source URLs or ownership claims. Every external asset needs explicit provenance and a compatible licence record. User-supplied reference images are not automatically redistribution rights.

## Character package contract

Each approved package should include:
- stable `characterId`, `version`, `seed` and display name;
- identity specification and wardrobe IDs;
- mesh/texture/material asset references;
- skeleton/rig profile and retargeting map;
- supported animation clips and expression capability;
- thumbnail and preview camera metadata;
- licence, creator/source and provenance;
- triangle, draw-call, texture-dimension and byte budgets;
- validation report and approval state.

Keep package bytes and metadata in the existing delivery store. Keep placement state separate. Never write character assets into career save data.

## Runtime and performance

Reuse the existing character LOD pipeline, but extend it only after measuring real generated assets:
- near: full approved mesh, materials, hair and supported facial detail;
- mid: reduced mesh/material complexity and simplified hair;
- far: lightweight crowd proxy or impostor;
- culled: do not render outside the visibility budget.

Initial budgets should be configurable by platform, not hard-coded into generated source. Measure actual draw calls, triangles, texture memory, package bytes and frame time on desktop and Android. Do not lower visual quality globally to make one oversized asset fit.

Share skeletons, animation clips and compatible materials where possible. Cache loaded character resources and dispose unused preview resources. Avoid loading an entire wardrobe or crowd into memory at once.

## QA and acceptance gates

A character cannot be marked ready until:
- its package schema and all referenced files validate;
- its licence/provenance fields are complete;
- it has no missing mesh, texture or material references;
- the rig passes bind-pose and animation checks;
- front/side/back previews render;
- wardrobe changes preserve identity;
- save/load and page reload preserve the approved character ID and selected outfit;
- the existing career save remains byte-for-byte unaffected by character-library operations;
- PC and narrow Android layouts remain usable;
- performance budgets are reported for the actual package.

Add deterministic tests for seed stability, identity/wardrobe separation, package validation, invalid provenance, rig compatibility, LOD selection, persistence and delivery rollback. Add browser proof for generating/selecting a candidate, changing clothing, delivering it, placing it through World Assets and restoring it after reload.

## Delivery sequence

**Batch A — Foundation:** package schema, deterministic seed/preset generator, identity/wardrobe separation, validation and tests.

**Batch B — Studio UI:** reference selection, batch candidates, preview angles, wardrobe browser, refine/regenerate and save.

**Batch C — Asset pipeline:** provider adapter interface, optional AI provider integration, package normalization, rig/retarget checks and delivery to existing World Assets.

**Batch D — Living City:** assign generated identities to story cast and population pools, preserve role-specific identities, add crowd LOD and prove Android/desktop performance.

**Batch E — Visual quality:** replace proxy/stylized assets progressively with licensed or original high-quality humans, PBR wardrobe, hair and animation. Do not block the entire game on one external generator.

## Non-regression boundaries

- Do not replace or mutate the green-coat master asset without an explicit approved version.
- Do not change mission logic, career progression, money, XP, relationships, vehicles or existing saves.
- Do not merge or deploy automatically from this feature branch.
- Do not claim photorealism, successful rigging, browser proof or Android performance until each is measured and documented.
- Keep Unreal TGG World separate from the browser/Three.js TGG Graphics Studio and its asset tools.
