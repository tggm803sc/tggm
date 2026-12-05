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
  assert.match(main, /import \{ detectDevice \} from '\.\/graphics\/quality\.js'/);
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
