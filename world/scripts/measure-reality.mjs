/**
 * Hardware-independent measurement of the district and the reality layer.
 *
 * Usage:
 *   node scripts/measure-reality.mjs [pc-high|mobile-balanced|mobile-low]
 *
 * Draw calls, instances and triangles are counters: they are the same on a 4090
 * and on a software rasteriser, so this is the honest comparison between the
 * district before the Reality Engine and after it. Frame rate is *not* measured
 * here and must not be inferred from these numbers.
 */
import { installDom } from '../test/fixtures/headless-dom.js';
import { buildDistrict } from '../src/world/game/city.js';
import { MIDTOWN_DISTRICT } from '../src/world/data/district-config.js';

const quality = process.argv[2] || 'pc-high';
const dom = installDom();

const started = Date.now();
const scene = buildDistrict({
  district: MIDTOWN_DISTRICT,
  settings: { propDensity: 1, dynamicLights: 5, anisotropy: 8, detail: 'high' },
  quality,
  hour: 21,
  weather: { wetness: 0.7 },
});
const buildMs = Date.now() - started;

const root = scene.root;
let meshes = 0;
let instancedMeshes = 0;
let instances = 0;
let triangles = 0;
let lights = 0;
const materials = new Set();

root.updateMatrixWorld(true);
root.traverse((node) => {
  if (node.isLight) lights += 1;
  if (!node.isMesh) return;
  meshes += 1;
  if (node.isInstancedMesh) {
    instancedMeshes += 1;
    instances += node.count;
  }
  const geometry = node.geometry;
  const index = geometry?.getIndex?.();
  const position = geometry?.getAttribute?.('position');
  const per = Math.round((index ? index.count : position?.count || 0) / 3);
  triangles += per * (node.isInstancedMesh ? node.count : 1);
  const list = Array.isArray(node.material) ? node.material : [node.material];
  list.forEach((material) => material && materials.add(material.uuid));
});

const reality = scene.reality?.stats || null;
console.log(JSON.stringify({
  quality,
  buildMs,
  scene: {
    meshes,
    instancedMeshes,
    instances,
    triangles,
    lights,
    uniqueMaterials: materials.size,
  },
  reality,
  realityDrawCalls: reality?.drawCalls ?? 0,
  drawCallsWithoutReality: meshes - instancedMeshes,
}, null, 2));

dom.restore();
