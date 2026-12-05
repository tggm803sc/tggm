/**
 * One-off measurement: how many static draw calls the built district actually
 * has, and how many of them are meshes sharing a material.
 *
 * Draw calls are a hardware-independent counter: this number is the same on a
 * 4090 and on a software rasteriser. Running it in Node keeps `renderer.info`
 * out of the picture and answers the only question that matters for the merge
 * work: where are 1,423 calls coming from?
 */
import { installDom } from '../test/fixtures/headless-dom.js';
import { buildDistrict } from '../src/world/game/city.js';
import { MIDTOWN_DISTRICT, HARBORLINE_DISTRICT } from '../src/world/data/district-config.js';
import { summariseMergeCandidates } from '../src/world/game/render-budget.js';

const dom = installDom();
const settings = { propDensity: 1, dynamicLights: 5, anisotropy: 8, detail: 'high' };

for (const [name, district] of [['midtown', MIDTOWN_DISTRICT], ['harborline', HARBORLINE_DISTRICT]]) {
  const scene = buildDistrict({ district, settings, quality: 'pc' });
  const root = scene.root || scene.group || scene.scene || scene;
  const summary = summariseMergeCandidates(root, { limit: 6 });
  let meshes = 0;
  let lights = 0;
  let triangles = 0;
  const materials = new Set();
  // Shadow-pass casters, as a proxy: meshes whose origin falls inside the
  // old 70 m box versus the new 44 m box, measured from the spawn point.
  const inBox = { 70: 0, 44: 0 };
  const point = { x: 0, z: 0 };
  root.updateMatrixWorld?.(true);
  root.traverse?.((node) => {
    if (!node.isMesh) return;
    const p = node.getWorldPosition?.(new node.position.constructor());
    if (!p) return;
    for (const extent of [70, 44]) {
      if (Math.abs(p.x - point.x) <= extent && Math.abs(p.z - point.z) <= extent) inBox[extent] += 1;
    }
  });
  root.traverse?.((node) => {
    if (node.isLight) lights += 1;
    if (!node.isMesh) return;
    meshes += 1;
    if (node.material) materials.add(node.material.uuid);
    const geometry = node.geometry;
    const index = geometry?.getIndex?.();
    const position = geometry?.getAttribute?.('position');
    triangles += Math.round((index ? index.count : position?.count || 0) / 3);
  });
  console.log(JSON.stringify({
    district: name,
    meshes,
    triangles,
    lights,
    uniqueMaterials: materials.size,
    shadowCastersWithin: inBox,
    meshesPerMaterial: Math.round((meshes / Math.max(1, materials.size)) * 100) / 100,
    staticMeshes: summary.meshes,
    instanced: summary.instanced,
    skinned: summary.skinned,
    mergeableMeshes: summary.mergeable,
    groups: summary.groups,
  }, null, 2));
}
dom.restore();
