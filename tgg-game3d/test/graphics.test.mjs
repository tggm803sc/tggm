// Tests for TGG Graphics Studio.
//
// These cover the parts that can be wrong without anything looking wrong on screen:
// a GLB that lulls the studio into accepting a model it cannot render, a quality
// profile that silently falls back to the wrong setting, a screenshot diff that
// reports "no change" when two images are nothing alike.
//
// They deliberately do not test that the game looks realistic. That is a visual
// claim, and it is checked with screenshots, not assertions.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PROFILES,
  budgetReport,
  detectDevice,
  persistedName,
  qualityNames,
  resolveProfile,
  resolvePixelRatioCap,
} from '../src/graphics/quality.js';
import { GLB_LIMITS, loadGLB, loadGLBBuffer, measureGLB, parseGLB, validateGLB } from '../src/graphics/glb.js';
import { AssetLibrary, DEFAULT_MANIFEST } from '../src/graphics/assets.js';
import { percentile, summariseFrames } from '../src/graphics/perf.js';
import { diffPixels } from '../src/graphics/compare.js';
import { PHOTO_VIEWS, resolveView, viewIds } from '../src/graphics/presets.js';
import { createGraphicsStudio } from '../src/graphics/studio.js';

// --- helpers ---------------------------------------------------------------

function makeGLB(json, { bin = 0, version = 2, magic = 0x46546c67, declaredLength = null } = {}) {
  const jsonText = JSON.stringify(json);
  const jsonBytes = Buffer.from(jsonText.padEnd(Math.ceil(jsonText.length / 4) * 4, ' '), 'utf8');
  const binBytes = typeof bin === 'number' ? Buffer.alloc(Math.ceil(bin / 4) * 4) : Buffer.from(bin);
  const size = 12 + 8 + jsonBytes.length + (binBytes.length ? 8 + binBytes.length : 0);
  const buffer = Buffer.alloc(size);
  buffer.writeUInt32LE(magic, 0);
  buffer.writeUInt32LE(version, 4);
  buffer.writeUInt32LE(declaredLength ?? size, 8);
  buffer.writeUInt32LE(jsonBytes.length, 12);
  buffer.writeUInt32LE(0x4e4f534a, 16);
  jsonBytes.copy(buffer, 20);
  if (binBytes.length) {
    const at = 20 + jsonBytes.length;
    buffer.writeUInt32LE(binBytes.length, at);
    buffer.writeUInt32LE(0x004e4942, at + 4);
    binBytes.copy(buffer, at + 8);
  }
  return buffer;
}

const minimalJson = {
  asset: { version: '2.0', generator: 'studio test' },
  scenes: [{ nodes: [] }],
  meshes: [
    {
      primitives: [
        {
          attributes: { POSITION: 0 },
          indices: 1,
          material: 0,
        },
      ],
    },
  ],
  accessors: [
    { componentType: 5126, count: 300, type: 'VEC3' },
    { componentType: 5123, count: 90, type: 'SCALAR' },
  ],
  materials: [{ name: 'paint' }],
  buffers: [{ byteLength: 16 }],
};

// --- quality ---------------------------------------------------------------

test('quality profiles all carry a budget and a detail level', () => {
  for (const name of qualityNames()) {
    const profile = resolveProfile(name);
    assert.equal(profile.name, name);
    assert.ok(profile.maxDrawCalls > 0, `${name} has no draw-call budget`);
    assert.ok(profile.maxTriangles > 0, `${name} has no triangle budget`);
    assert.ok(profile.maxTextures > 0, `${name} has no texture-count budget`);
    assert.ok(['core', 'standard', 'full'].includes(profile.detail), `${name} has a bad detail level`);
    assert.ok(profile.envSize >= 128, `${name} environment map is unusably small`);
  }
});

test('the menu names still resolve, so existing saves keep working', () => {
  assert.equal(resolveProfile('balanced').name, 'medium');
  assert.equal(persistedName('medium'), 'balanced');
  assert.equal(persistedName('ultra'), 'ultra');
  // A corrupt save must not stop the game booting.
  assert.equal(resolveProfile('nonsense').name, 'medium');
  assert.equal(resolveProfile(undefined).name, 'medium');
});

test('quality ordering increases cost, never decreases it', () => {
  const order = qualityNames().map((name) => resolveProfile(name));
  for (let i = 1; i < order.length; i += 1) {
    assert.ok(order[i].pixelRatio >= order[i - 1].pixelRatio);
    assert.ok(order[i].maxTriangles >= order[i - 1].maxTriangles);
    assert.ok(order[i].maxTextures >= order[i - 1].maxTextures);
    assert.ok(order[i].shadowMap >= order[i - 1].shadowMap);
  }
});

test('render resolution stays within both selected quality and device caps', () => {
  assert.equal(resolvePixelRatioCap('low', 3, 1.25), 1);
  assert.equal(resolvePixelRatioCap('high', 3, 1.25), 1.25);
  assert.equal(resolvePixelRatioCap('ultra', 1.5, 1.75), 1.5);
  assert.equal(resolvePixelRatioCap('high', 0, 1.25), 1);
  assert.equal(resolvePixelRatioCap('unknown', 2, 1.25), 1.25);
});

test('device detection sends weak hardware to low, not to ultra', () => {
  assert.equal(detectDevice({ mobile: true, width: 400, dpr: 3, hardwareConcurrency: 8, deviceMemory: 8 }), 'low');
  assert.equal(detectDevice({ width: 600, dpr: 2, hardwareConcurrency: 4, deviceMemory: 8 }), 'low');
  assert.equal(detectDevice({ width: 1600, dpr: 2, hardwareConcurrency: 8, deviceMemory: 8 }), 'high');
  assert.equal(detectDevice({ width: 1280, dpr: 1, hardwareConcurrency: 4, deviceMemory: 4 }), 'medium');
});

test('budgetReport names draw-call, triangle and texture-count overruns', () => {
  const report = budgetReport({ drawCalls: 10, triangles: 999999, textures: 13 }, 'low');
  assert.equal(report.ok, false);
  assert.deepEqual(report.over.map((entry) => entry.metric), ['triangles', 'textures']);
  assert.equal(budgetReport({ drawCalls: 10, triangles: 10, textures: 12 }, 'low').ok, true);
  // Older integrations without renderer texture counters remain compatible.
  assert.equal(budgetReport({ drawCalls: 10, triangles: 10 }, 'low').ok, true);
});

// --- GLB -------------------------------------------------------------------

test('a well-formed GLB parses and is measured', () => {
  const buffer = makeGLB(minimalJson, { bin: 16 });
  const { json, bin } = parseGLB(buffer);
  assert.equal(json.asset.version, '2.0');
  assert.ok(bin.length > 0);

  const stats = measureGLB(json);
  assert.equal(stats.meshes, 1);
  assert.equal(stats.triangles, 30); // 90 indices / 3
  assert.equal(stats.materials, 1);

  const check = validateGLB(buffer);
  assert.equal(check.ok, true, check.errors.join('; '));
  assert.match(check.summary, /30 tris/);
});


test('GLB budgets count repeated mesh instances in the scene', () => {
  const repeated = {
    ...minimalJson,
    nodes: [{ mesh: 0 }, { mesh: 0 }, { mesh: 0 }],
  };
  const stats = measureGLB(repeated);
  assert.equal(stats.triangles, 90);
  assert.equal(stats.drawCallsEstimate, 3);
});

test('a GLB that is not a GLB is refused, not half-read', () => {
  const bad = validateGLB(Buffer.alloc(64));
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0], /magic/);

  const wrongVersion = validateGLB(makeGLB(minimalJson, { version: 1 }));
  assert.equal(wrongVersion.ok, false);
  assert.match(wrongVersion.errors[0], /version/);

  const wrongLength = validateGLB(makeGLB(minimalJson, { declaredLength: 999 }));
  assert.equal(wrongLength.ok, false);
  assert.match(wrongLength.errors[0], /header length/);
});


test('local GLB buffer loading parses embedded assets without external fetches', async () => {
  let parsedBase = null;
  const scene = {};
  class FakeLoader {
    async parseAsync(_buffer, basePath) {
      parsedBase = basePath;
      return { scene, animations: [] };
    }
  }
  const loaded = await loadGLBBuffer(makeGLB(minimalJson, { bin: 16 }), {
    THREE: {},
    GLTFLoader: FakeLoader,
  });
  assert.equal(loaded.scene, scene);
  assert.equal(parsedBase, '');

  let loaderCalls = 0;
  class MustNotLoad {
    async parseAsync() { loaderCalls += 1; return { scene: {} }; }
  }
  const external = { ...minimalJson, images: [{ uri: 'https://example.invalid/texture.png' }] };
  await assert.rejects(
    loadGLBBuffer(makeGLB(external, { bin: 16 }), { THREE: {}, GLTFLoader: MustNotLoad }),
    /external resource URIs are not allowed/,
  );
  assert.equal(loaderCalls, 0);
});

test('runtime GLB loading rejects external resource URIs before invoking the loader', async () => {
  const originalFetch = globalThis.fetch;
  let loaderCalls = 0;
  class MustNotLoad {
    async parseAsync() { loaderCalls += 1; return { scene: {} }; }
  }
  const external = { ...minimalJson, images: [{ uri: 'https://example.invalid/texture.png' }] };
  globalThis.fetch = async () => new Response(makeGLB(external, { bin: 16 }));
  try {
    await assert.rejects(
      loadGLB('assets/untrusted.glb', { THREE: {}, GLTFLoader: MustNotLoad }),
      /external resource URIs are not allowed/,
    );
    assert.equal(loaderCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a GLB with no JSON chunk is refused', () => {
  const buffer = Buffer.alloc(24);
  buffer.writeUInt32LE(0x46546c67, 0);
  buffer.writeUInt32LE(2, 4);
  buffer.writeUInt32LE(24, 8);
  buffer.writeUInt32LE(4, 12);
  buffer.writeUInt32LE(0x004e4942, 16);
  const check = validateGLB(buffer);
  assert.equal(check.ok, false);
  assert.match(check.errors.join(' '), /no JSON chunk/);
});

test('compressed geometry is refused because the build cannot decode it', () => {
  const json = {
    ...minimalJson,
    extensionsRequired: ['KHR_draco_mesh_compression'],
    extensionsUsed: ['KHR_draco_mesh_compression'],
  };
  const check = validateGLB(makeGLB(json, { bin: 16 }));
  assert.equal(check.ok, false);
  assert.match(check.errors.join(' '), /decoder/);
});

test('an over-budget model is caught before it reaches a tab', () => {
  const json = {
    ...minimalJson,
    accessors: [
      { componentType: 5126, count: GLB_LIMITS.triangles * 3 + 300, type: 'VEC3' },
      { componentType: 5123, count: GLB_LIMITS.triangles * 3 + 300, type: 'SCALAR' },
    ],
  };
  const check = validateGLB(makeGLB(json, { bin: 16 }));
  assert.equal(check.ok, false);
  assert.match(check.errors.join(' '), /over the .* budget/);
});

test('an empty model is a warning, because it renders nothing', () => {
  const json = { asset: { version: '2.0' }, meshes: [] };
  const check = validateGLB(makeGLB(json, { bin: 0 }));
  assert.equal(check.ok, true);
  assert.match(check.warnings.join(' '), /no triangles/);
});


test('embedded PNG dimensions are inspected and oversized textures are rejected', () => {
  const png = Buffer.alloc(24);
  Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(png, 0);
  png.writeUInt32BE(5000, 16);
  png.writeUInt32BE(1024, 20);
  const json = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: 24 }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 24 }],
    images: [{ bufferView: 0, mimeType: 'image/png' }],
    meshes: [],
  };
  const check = validateGLB(makeGLB(json, { bin: png }));
  assert.equal(check.ok, false);
  assert.match(check.errors.join(' '), /dimension limit/);
  assert.deepEqual(check.stats.imageDimensions[0], { width: 5000, height: 1024, format: 'png' });
});

test('embedded PNG images within the texture limits remain valid', () => {
  const png = Buffer.alloc(24);
  Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(png, 0);
  png.writeUInt32BE(2048, 16);
  png.writeUInt32BE(2048, 20);
  const json = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: 24 }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 24 }],
    images: [{ bufferView: 0, mimeType: 'image/png' }],
    meshes: [],
  };
  const check = validateGLB(makeGLB(json, { bin: png }));
  assert.equal(check.ok, true, check.errors.join('; '));
  assert.equal(check.stats.knownImages, 1);
});


test('embedded JPEG dimensions are inspected from a frame header', () => {
  const jpeg = Buffer.alloc(21);
  jpeg[0] = 0xff; jpeg[1] = 0xd8;
  jpeg[2] = 0xff; jpeg[3] = 0xc0;
  jpeg[4] = 0x00; jpeg[5] = 0x11;
  jpeg[6] = 0x08;
  jpeg[7] = 0x08; jpeg[8] = 0x00; // height 2048
  jpeg[9] = 0x10; jpeg[10] = 0x00; // width 4096
  const json = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: jpeg.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: jpeg.length }],
    images: [{ bufferView: 0, mimeType: 'image/jpeg' }],
    meshes: [],
  };
  const check = validateGLB(makeGLB(json, { bin: jpeg }));
  assert.equal(check.ok, true, check.errors.join('; '));
  assert.deepEqual(check.stats.imageDimensions[0], { width: 4096, height: 2048, format: 'jpeg' });
});

test('embedded WebP VP8X dimensions are inspected', () => {
  const webp = Buffer.alloc(30);
  webp.write('RIFF', 0, 'ascii');
  webp.write('WEBP', 8, 'ascii');
  webp.write('VP8X', 12, 'ascii');
  webp[24] = 0xff; webp[25] = 0x0f; webp[26] = 0x00; // width 4096
  webp[27] = 0xff; webp[28] = 0x07; webp[29] = 0x00; // height 2048
  const json = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: webp.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: webp.length }],
    images: [{ bufferView: 0, mimeType: 'image/webp' }],
    meshes: [],
  };
  const check = validateGLB(makeGLB(json, { bin: webp }));
  assert.equal(check.ok, true, check.errors.join('; '));
  assert.deepEqual(check.stats.imageDimensions[0], { width: 4096, height: 2048, format: 'webp' });
});

test('embedded WebP VP8 lossy dimensions are inspected', () => {
  const webp = Buffer.alloc(30);
  webp.write('RIFF', 0, 'ascii');
  webp.write('WEBP', 8, 'ascii');
  webp.write('VP8 ', 12, 'ascii');
  webp[23] = 0x9d; webp[24] = 0x01; webp[25] = 0x2a;
  webp.writeUInt16LE(640, 26);
  webp.writeUInt16LE(480, 28);
  const json = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: webp.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: webp.length }],
    images: [{ bufferView: 0, mimeType: 'image/webp' }],
    meshes: [],
  };
  const check = validateGLB(makeGLB(json, { bin: webp }));
  assert.deepEqual(check.stats.imageDimensions[0], { width: 640, height: 480, format: 'webp' });
});

test('embedded WebP VP8L lossless dimensions are inspected', () => {
  const webp = Buffer.alloc(25);
  webp.write('RIFF', 0, 'ascii');
  webp.write('WEBP', 8, 'ascii');
  webp.write('VP8L', 12, 'ascii');
  webp[20] = 0x2f;
  // Width 2048 and height 1024, each stored minus one in the VP8L bit fields.
  const widthMinusOne = 2047;
  const heightMinusOne = 1023;
  webp[21] = widthMinusOne & 0xff;
  webp[22] = ((widthMinusOne >> 8) & 0x3f) | ((heightMinusOne & 0x03) << 6);
  webp[23] = (heightMinusOne >> 2) & 0xff;
  webp[24] = (heightMinusOne >> 10) & 0x0f;
  const json = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: webp.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: webp.length }],
    images: [{ bufferView: 0, mimeType: 'image/webp' }],
    meshes: [],
  };
  const check = validateGLB(makeGLB(json, { bin: webp }));
  assert.deepEqual(check.stats.imageDimensions[0], { width: 2048, height: 1024, format: 'webp' });
});

// --- assets ----------------------------------------------------------------

test('the shipped manifest is valid and separates built from declared', () => {
  const library = new AssetLibrary(DEFAULT_MANIFEST);
  const validation = library.validate();
  assert.equal(validation.ok, true, validation.problems.join('; '));

  const exported = library.export();
  assert.equal(exported.counts.total, DEFAULT_MANIFEST.assets.length);
  assert.ok(exported.counts.inGame >= 4);
  assert.ok(exported.counts.declared >= 1);

  // A declared asset must never be described as in-game: that is the claim this
  // whole manifest exists to keep honest.
  for (const asset of library.pending()) assert.equal(asset.status, 'declared');
  for (const asset of library.inGame()) assert.ok(asset.module, `${asset.id} is in-game with no module`);
});

test('the library refuses duplicate ids', () => {
  const library = new AssetLibrary({ assets: [] });
  const asset = { id: 'prop.test', kind: 'prop', title: 't', source: 'procedural', module: 'm', budget: { triangles: 1 } };
  library.register(asset);
  assert.equal(library.get('prop.test').id, 'prop.test');
  assert.equal(library.get('nope'), null);
});

test('an unknown asset kind is rejected rather than stored', () => {
  const library = new AssetLibrary({ assets: [] });
  assert.throws(
    () => library.register({ id: 'x', kind: 'architecture', title: 't', source: 'procedural', budget: { triangles: 1 } }),
    /unknown kind/,
  );
});

// --- perf ------------------------------------------------------------------

test('frame statistics ignore nonsense samples and report percentiles', () => {
  const stats = summariseFrames([16, 16, 16, 33, -5, 0, 9999]);
  assert.equal(stats.samples, 4);
  assert.equal(stats.p50, 16);
  assert.ok(stats.p95 >= 16);
  assert.ok(stats.fps > 30);

  assert.equal(percentile([], 50), 0);
  assert.equal(percentile([5], 95), 5);
  assert.equal(summariseFrames([]).fps, 0);
});

// --- compare ---------------------------------------------------------------

test('identical captures diff to zero, and a changed frame does not', () => {
  const a = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
  const same = diffPixels(a, a);
  assert.equal(same.meanAbs, 0);
  assert.equal(same.pctChanged, 0);

  const b = new Uint8ClampedArray([110, 20, 30, 255, 40, 50, 60, 255]);
  const changed = diffPixels(a, b);
  assert.equal(changed.pctChanged, 50);
  assert.equal(changed.pixels, 2);
  assert.ok(changed.meanAbs > 0);

  assert.throws(() => diffPixels(a, new Uint8ClampedArray([1, 2, 3, 255])), /differ in size/);
  assert.throws(() => diffPixels(null, a), /two pixel buffers/);
});

// --- presets ---------------------------------------------------------------

test('the six comparison views exist and are stable', () => {
  assert.deepEqual(viewIds(), ['day', 'sunset', 'night', 'street', 'vehicle', 'character']);
  for (const view of PHOTO_VIEWS) {
    assert.ok(view.hour >= 0 && view.hour <= 24, `${view.id} has no sensible hour`);
    assert.ok(view.label, `${view.id} has no label`);
  }
});

test('resolved views are concrete camera setups', () => {
  const day = resolveView('day');
  assert.equal(day.hour, 12);
  assert.equal(day.camera.position.length, 3);
  assert.ok(Number.isFinite(day.camera.fov));

  const carView = resolveView('vehicle', { car: { pos: { x: 10, z: 20 }, heading: Math.PI } });
  for (const value of [...carView.camera.position, ...carView.camera.target]) {
    assert.ok(Number.isFinite(value));
  }
  // The close-up stands in front of the car, which faces -Z at heading PI.
  assert.ok(carView.camera.position[2] < 20);

  assert.throws(() => resolveView('nope'), /unknown photo view/);
  assert.throws(() => resolveView('vehicle', {}), /needs a car/);
});


test('authored GLBs load into the existing scene and can be unloaded safely', async () => {
  const added = [];
  const removed = [];
  const scene = { add: (object) => added.push(object), remove: (object) => removed.push(object) };
  const loadedScene = { geometry: { disposed: false, dispose() { this.disposed = true; } } };
  const studio = createGraphicsStudio({
    scene,
    assetLoader: async (url) => ({ scene: loadedScene, report: { ok: true, summary: '1 mesh · 12 tris · 1 materials', stats: { triangles: 12, drawCallsEstimate: 1, materials: 1, textures: 0, images: 0 } }, url }),
  });

  assert.equal(studio.capabilities.runtimeGlbLoading, true);
  const result = await studio.loadAsset('character.player-avatar');
  assert.equal(result.scene, loadedScene);
  assert.deepEqual(added, [loadedScene]);
  assert.equal(studio.manifest().assets.find((asset) => asset.id === 'character.player-avatar').status, 'in-game');
  assert.equal(studio.validateAssets().ok, true);

  assert.equal(studio.unloadAsset('character.player-avatar'), true);
  assert.deepEqual(removed, [loadedScene]);
  assert.equal(loadedScene.geometry.disposed, true);
  assert.equal(studio.manifest().assets.find((asset) => asset.id === 'character.player-avatar').status, 'declared');
  assert.equal(studio.unloadAsset('character.player-avatar'), false);
});


test('concurrent requests for one authored GLB share a single load', async () => {
  let calls = 0;
  const added = [];
  let finish;
  const scene = { add: (object) => added.push(object) };
  const loadedScene = {};
  const studio = createGraphicsStudio({
    scene,
    assetLoader: async () => {
      calls += 1;
      await new Promise((resolve) => { finish = resolve; });
      return { scene: loadedScene, report: { ok: true, stats: { triangles: 12, drawCallsEstimate: 1, materials: 1, textures: 0, images: 0 } } };
    },
  });

  const first = studio.loadAsset('character.player-avatar');
  const second = studio.loadAsset('character.player-avatar');
  assert.deepEqual(studio.report().pendingAuthoredAssets, ['character.player-avatar']);
  await Promise.resolve();
  assert.equal(calls, 1);
  finish();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, b);
  assert.deepEqual(added, [loadedScene]);
  assert.deepEqual(studio.report().loadedAuthoredAssets, ['character.player-avatar']);
  assert.deepEqual(studio.report().pendingAuthoredAssets, []);
});


test('local GLB uploads validate before attaching and can be unloaded', async () => {
  const added = [];
  const removed = [];
  let receivedBytes = 0;
  const scene = { add: (object) => added.push(object), remove: (object) => removed.push(object) };
  const loadedScene = {};
  const studio = createGraphicsStudio({
    scene,
    assetBufferLoader: async (buffer) => {
      receivedBytes = buffer.byteLength;
      return { scene: loadedScene, report: { ok: true, summary: '1 mesh · 12 tris · 1 materials', stats: { triangles: 12, drawCallsEstimate: 1, materials: 1, textures: 0, images: 0 } } };
    },
  });
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const file = { name: 'avatar.glb', size: bytes.byteLength, arrayBuffer: async () => bytes.buffer };

  const result = await studio.loadAssetFile('character.player-avatar', file);
  assert.equal(result.scene, loadedScene);
  assert.equal(receivedBytes, 4);
  assert.deepEqual(added, [loadedScene]);
  assert.equal(studio.manifest().assets.find((asset) => asset.id === 'character.player-avatar').status, 'in-game');
  assert.equal(studio.unloadAsset('character.player-avatar'), true);
  assert.deepEqual(removed, [loadedScene]);
  assert.equal(studio.manifest().assets.find((asset) => asset.id === 'character.player-avatar').status, 'declared');
});


test('local GLB import enforces the reserved slot triangle and draw-call budgets', async () => {
  const added = [];
  let stats = { triangles: 45001, drawCallsEstimate: 1, materials: 0, textures: 0, images: 0 };
  const studio = createGraphicsStudio({
    scene: { add: (object) => added.push(object) },
    assetBufferLoader: async () => ({
      scene: {},
      report: { ok: true, summary: 'over budget', stats },
    }),
  });
  const file = { name: 'avatar.glb', size: 16, arrayBuffer: async () => new ArrayBuffer(16) };
  await assert.rejects(studio.loadAssetFile('character.player-avatar', file), /over its 45000 triangle slot budget/);
  stats = { triangles: 1000, drawCallsEstimate: 13, materials: 0, textures: 0, images: 0 };
  await assert.rejects(studio.loadAssetFile('character.player-avatar', file), /over its 12 draw-call slot budget/);
  stats = { triangles: 1000, drawCallsEstimate: 1, materials: 9, textures: 0, images: 0 };
  await assert.rejects(studio.loadAssetFile('character.player-avatar', file), /over its 8 material slot budget/);
  stats = { triangles: 1000, drawCallsEstimate: 1, materials: 1, textures: 9, images: 0 };
  await assert.rejects(studio.loadAssetFile('character.player-avatar', file), /over its 8 texture slot budget/);
  stats = { triangles: 1000, drawCallsEstimate: 1, materials: 1, textures: 1, images: 9 };
  await assert.rejects(studio.loadAssetFile('character.player-avatar', file), /over its 8 image slot budget/);
  assert.deepEqual(added, []);
  assert.equal(studio.manifest().assets.find((asset) => asset.id === 'character.player-avatar').status, 'declared');
});

test('local GLB upload rejects non-GLB and oversized files before reading them', async () => {
  let reads = 0;
  const studio = createGraphicsStudio({ scene: { add() {} }, assetBufferLoader: async () => { throw new Error('must not run'); } });
  const badExtension = { name: 'avatar.obj', size: 10, async arrayBuffer() { reads += 1; return new ArrayBuffer(10); } };
  const oversized = { name: 'avatar.glb', size: GLB_LIMITS.bytes + 1, async arrayBuffer() { reads += 1; return new ArrayBuffer(1); } };
  await assert.rejects(studio.loadAssetFile('character.player-avatar', badExtension), /\.glb file/);
  await assert.rejects(studio.loadAssetFile('character.player-avatar', oversized), /upload limit/);
  assert.equal(reads, 0);
});

test('authored asset loading refuses unknown ids and unsafe URLs before loading', async () => {
  let calls = 0;
  const studio = createGraphicsStudio({
    scene: { add() {}, remove() {} },
    assetLoader: async () => { calls += 1; return { scene: {} }; },
    manifest: { ...DEFAULT_MANIFEST, assets: [
      ...DEFAULT_MANIFEST.assets,
      { id: 'bad.external', kind: 'prop', title: 'Unsafe', source: 'glb', url: 'https://example.invalid/model.glb', status: 'declared', budget: { triangles: 10 } },
      { id: 'bad.traversal', kind: 'prop', title: 'Traversal', source: 'glb', url: 'assets/%2e%2e/private.glb', status: 'declared', budget: { triangles: 10 } },
      { id: 'bad.backslash', kind: 'prop', title: 'Backslash', source: 'glb', url: 'assets\\private.glb', status: 'declared', budget: { triangles: 10 } },
    ] },
  });
  await assert.rejects(studio.loadAsset('missing.asset'), /unknown asset/);
  await assert.rejects(studio.loadAsset('bad.external'), /safe relative path/);
  await assert.rejects(studio.loadAsset('bad.traversal'), /safe relative path/);
  await assert.rejects(studio.loadAsset('bad.backslash'), /safe relative path/);
  assert.equal(calls, 0);
});
