/**
 * Headless draw-call measurement for the three heaviest authored scenes.
 *
 * One mesh is one draw call for static geometry; an InstancedMesh is one call
 * and a merged batch is one call. The script builds each scene without a DOM,
 * so the real-geography layer is skipped (it is async and browser-only) and the
 * numbers are the authored scene's own.
 *
 *   node scripts/measure-scene-draws.mjs
 */
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';

function count(root) {
  let meshes = 0;
  let instanced = 0;
  let named = 0;
  let triangles = 0;
  root.traverse((node) => {
    if (!node.isMesh) return;
    meshes += 1;
    if (node.isInstancedMesh) instanced += 1;
    if (node.name) named += 1;
    const geometry = node.geometry;
    const index = geometry?.getIndex?.();
    const position = geometry?.getAttribute?.('position');
    triangles += Math.round((index ? index.count : position?.count || 0) / 3);
  });
  return { meshes, instanced, named, triangles };
}

for (const [label, build] of [
  ['family-home', () => buildFamilyHome({ settings: { dynamicLights: 5 } })],
  ['apartments', () => buildApartments({ settings: { dynamicLights: 5 } })],
  ['corridor', () => buildCorridor({ settings: { quality: 'high' } })],
]) {
  const scene = build();
  console.log(JSON.stringify({
    scene: label,
    batching: scene.batching || null,
    ...count(scene.root),
  }));
}
