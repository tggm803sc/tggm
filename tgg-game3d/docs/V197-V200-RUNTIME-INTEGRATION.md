# TGG World V197–V200 Runtime Integration Contract

Status: integration design / not runtime-enabled.

## Canonical runtime boundary

The browser game is an ES-module Three.js application. Its current runtime is created in `tgg-game3d/src/main.js` and owns:
- `scene`: the active Three.js scene
- `camera` and `renderer`: the active view and renderer
- `car`: a `Car` instance; its world transform is `car.group.position`, while simulation coordinates are `car.pos`
- `traffic`: a `Traffic` instance; its visible vehicles are instanced meshes, not an array of per-vehicle Object3D groups
- `graphicsStudio`: the active graphics-quality and character integration surface

The V197–V200 authored scripts are classic IIFEs. They require global `window.THREE`, `window.TGG3D.scene`, `window.TGG3D.car.position`, and a per-vehicle `window.TGG3D.traffic[]` shape. The current app does not provide that global contract. Therefore the scripts must not be included or marked loaded as-is.

## Required adapter contract

A future ES-module adapter may expose a narrow compatibility view, but must not mutate gameplay-owned objects:
- `scene` maps to the live scene.
- `car` maps to the live `Car.group` for transform-only visual effects; simulation reads remain on the `Car` instance.
- `traffic` must remain explicitly unsupported as per-car Object3D instances until the instanced traffic API provides stable per-instance metadata. Do not fabricate an array or change traffic physics.
- district, time, weather, quality, and driving state must come from authoritative game state, not guessed DOM defaults.
- visual modules must receive explicit `apply(state, runtime)` calls from the render/update lifecycle; they must not install independent animation loops or scan the scene every frame.
- module installation must be idempotent and disposable; repeated boot/reload must not duplicate scene objects or lights.

## Porting order and acceptance gates

1. Port V197 grounding as an ES module using only the current `scene`, `Car.group`, and supported city anchors. Exclude traffic variety and avatar heuristics until explicit APIs exist.
2. Port V198 continuity with cloned/shared-material safety: never mutate materials shared with unrelated meshes without ownership or clone-on-write.
3. Port V199 atmosphere with reduced-motion and mobile quality gates; all effects must have a deterministic dispose path.
4. Port V200 lighting last, respecting the existing world-lighting envelope and avoiding redundant hemispheres/contact lights.
5. Add unit tests for idempotence, disposal, missing optional runtime surfaces, quality-tier budgets, and state transitions.
6. Run the existing build, full test suite, mobile smoke test, and visual smoke test. Only then update the runtime manifest from `authored` to `loaded`.

## Explicit non-goals

- No merge of the divergent `tgg-world-mega-1000x` branch.
- No changes to frozen production checkpoint `whole-world-consolidated-v135`.
- No replacement of the existing eight driving camera modes.
- No claim of Android device validation or live deployment from CI alone.

This contract intentionally records the safe integration boundary before implementation. It is not evidence that V197–V200 are active in the playable game.
