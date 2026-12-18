import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const city = await readFile(new URL('../src/city.js', import.meta.url), 'utf8');
const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const studio = await readFile(new URL('../src/graphics/studio.js', import.meta.url), 'utf8');

test('city adds facade depth and rooftop equipment with instancing', () => {
  assert.match(city, /const pilasters = new THREE\.InstancedMesh/);
  assert.match(city, /buildings\.length \* 4/);
  assert.match(city, /const rooftopPlant = new THREE\.InstancedMesh/);
  assert.match(city, /rooftopBuildings\.length \* 2/);
  assert.match(city, /group\.add\(pilasters\)/);
  assert.match(city, /group\.add\(rooftopPlant\)/);
});

test('startup graphics tier follows device capability hints', () => {
  assert.match(main, /import \{ detectDevice, resolvePixelRatioCap \} from '\.\/graphics\/quality\.js'/);
  assert.match(main, /quality: detectDevice\(/);
  assert.match(main, /graphicsStudio\.setQuality\(graphicsStudio\.quality\(\)\.name\)/);
  assert.match(main, /hardwareConcurrency: navigator\.hardwareConcurrency/);
  assert.match(main, /deviceMemory: navigator\.deviceMemory/);
});

test('graphics studio does not claim reserved GLB assets are already in game', () => {
  assert.match(studio, /get authoredGlbAssetsInGame\(\)/);
  assert.match(studio, /assets\.inGame\(\)\.some/);
  assert.match(studio, /get authoredGlbAssetsPending\(\)/);
  assert.match(studio, /assets\.pending\(\)\.filter/);
});

test('high-rise windows use a high-resolution layered glass and metal-frame atlas', () => {
  const start = city.indexOf('function makeWindowTexture(random)');
  const end = city.indexOf('function makeGlowTexture()', start);
  const source = city.slice(start, end);
  assert.ok(source.includes('canvas.width = 512'));
  assert.ok(source.includes('canvas.height = 1024'));
  assert.ok(source.includes('ctx.createLinearGradient'));
  assert.ok(source.includes('ctx.strokeRect'));
  assert.ok(source.includes('central mullion'));
  assert.ok(source.includes('texture.anisotropy = 8'));
});

test('high-rise balconies and metal rails are batched instead of built per building', () => {
  assert.ok(city.includes('const balconySpots = []'));
  assert.ok(city.includes('new THREE.InstancedMesh(\n    new THREE.BoxGeometry(4.2, 0.2, 1.1)'));
  assert.ok(city.includes('new THREE.InstancedMesh(\n    new THREE.BoxGeometry(4.2, 0.14, 0.1)'));
  assert.ok(city.includes('balconyDecks.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('balconyRails.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('group.add(balconyDecks, balconyRails)'));
});

test('sidewalk trees are distributed by block and rendered in two instanced batches', () => {
  assert.ok(city.includes('const treeSpots = []'));
  assert.ok(city.includes('if (landmarkKeys.has'));
  assert.ok(city.includes('new THREE.InstancedMesh(\n    new THREE.CylinderGeometry(0.18, 0.28, 4.4, 8)'));
  assert.ok(city.includes('new THREE.InstancedMesh(\n    new THREE.SphereGeometry(2.8, 10, 8)'));
  assert.ok(city.includes('treeTrunks.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('treeCanopies.instanceMatrix.needsUpdate = true'));
  assert.ok(city.includes('group.add(treeTrunks, treeCanopies)'));
});
