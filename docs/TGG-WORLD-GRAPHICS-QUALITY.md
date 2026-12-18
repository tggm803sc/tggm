# TGG World — Graphics Quality Pass 01

**Status:** Implemented in the browser/Three.js Act I slice; Unreal integration remains a separate workstream. This is not a claim that the full 6 km Cordell design world is rendered in the browser build.

## Goals

- Make procedural city output reproducible across reloads and devices.
- Add visible material variation without multiplying draw calls or replacing the existing instanced-city renderer.
- Preserve the browser game as a distinct playable slice and keep Unreal TGG World as its own project.
- Keep the mobile adaptive pixel-ratio path intact.

## Implemented

1. `src/random.js` provides an isolated seeded pseudo-random generator. Each city build owns its generator, so scene creation order cannot alter the generated result.
2. Ground wear speckle, illuminated window placement/intensity, building footprints/heights, facade tint and rooftop accent selection all consume that deterministic stream.
3. Instanced buildings receive subtle cool/warm facade tints through `InstancedMesh.setColorAt`; the existing single instanced draw path is retained.
4. Node tests verify repeatability, generator independence and output bounds.

## Visual direction

Cordell stays neon-noir, but the city should read as a lived-in entertainment capital rather than a uniformly glowing toy city: charcoal concrete, blue-grey glass, warm occupied windows, restrained lime/crimson/gold brand accents, localized signage, believable street lighting and wet-road reflections where the renderer can afford them. Landmark signage remains legible; neon is an accent, not a blanket emissive treatment.

## Device quality policy

- **Mobile / balanced:** retain the current lower pixel-ratio cap and instanced geometry; prioritize stable input and frame pacing.
- **Desktop / high:** allow the current higher pixel-ratio cap; future additions should be gated behind measured GPU headroom.
- **Fallback:** adaptive pixel-ratio reduction remains the first response to sustained slow frames. Do not disable traffic, mission state or input to chase a visual target.

## Next production increments

- Add material maps (base colour, normal, roughness/metalness) for road, sidewalk, glass and landmark assets, with compressed texture variants.
- Add district-specific prop kits and silhouette variation; batch static props by material and spatial chunk.
- Add rain/wetness response and local reflection probes only behind device capability checks.
- Build a separate TGG Graphics Studio authoring pipeline for GLB/glTF, texture baking, LOD generation and asset certification. It must not become the game runtime or replace Unreal's asset pipeline.
- Bring the same art direction into Unreal through its own material instances, Nanite/Lumen or scalable fallbacks, and platform profiles after the Unreal project is inspected and built.

## Verification boundary

Run `npm test` and `npm run build` from `tgg-game3d`. Browser visuals still require an actual browser/device review; unit tests do not certify visual quality, GPU performance or Unreal rendering.


## Ambient simulation determinism — Pass 02

- Traffic cars and pedestrians now use their own seeded generator (`861307`), including junction turn decisions during play.
- The star field uses a separate seeded generator (`861308`), so sky generation cannot change traffic behavior.
- City geometry/material generation retains its own generator (`861306`). These independent streams prevent adding a new decorative random effect from silently changing vehicle or pedestrian spawns.
- This guarantees repeatable procedural setup and random decision sequences for a given simulation step sequence; it does **not** make physics frame-rate-independent or network multiplayer deterministic.


## Wet-night atmosphere — Pass 03

- The road plane now exposes a bounded wetness control that lowers roughness and adds restrained metalness; the current Act I night profile starts at 42% wetness.
- A lightweight rain streak field follows the player, using 220 streaks on small screens and 650 on larger screens. It is a single line-segment draw, not hundreds of individual meshes.
- Rain positions use their own deterministic seed (`861309`) and recycle above the player, so the effect stays local and bounded instead of simulating particles across the entire city.
- Rain is visual only in this pass: it does not change tire grip, braking distance, traffic behavior, mission timing, or audio. Those gameplay effects require a separate tuned handling/QA pass.
