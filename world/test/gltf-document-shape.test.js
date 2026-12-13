import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { setupStudio } from '../test-support/studio-harness.js';
import { parseGLTFAsset } from '../src/assets/io.js';
import { view } from '../src/core/scene.js';

function binaryContainer(doc) {
  const json = Buffer.from(JSON.stringify(doc));
  const size = Math.ceil(json.length / 4) * 4;
  const glb = Buffer.alloc(20 + size, 0x20);
  glb.writeUInt32LE(0x46546c67, 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(size, 12);
  glb.writeUInt32LE(0x4e4f534a, 16);
  json.copy(glb, 20);
  return glb;
}

const malformed = [
  [[], 'The glTF JSON must be an object.'],
  [{ asset: null }, 'asset must be an object'],
  [{ nodes: {} }, 'nodes must be an array.'],
  [{ nodes: [null] }, 'nodes[0] must be an object.'],
  [{ scenes: [{ nodes: {} }] }, 'scenes[0].nodes must be an array.'],
  [{ meshes: [{ primitives: [null] }] }, 'meshes[0].primitives[0] must be an object.'],
  [{ meshes: [{ primitives: [{ attributes: [] }] }] }, 'meshes[0].primitives[0].attributes must be an object.'],
  [{ skins: [{ joints: false }] }, 'skins[0].joints must be an array.'],
  [{ animations: [{ samplers: [null] }] }, 'animations[0].samplers[0] must be an object.'],
  [{ animations: [{ channels: {} }] }, 'animations[0].channels must be an array.'],
  [{ buffers: [{ uri: {} }] }, 'buffers[0].uri must be a string.'],
];
for (const [body, expected] of malformed) {
  test(`editor rejects malformed JSON and GLB: ${expected}`, async () => {
    const { char } = setupStudio();
    const doc = Array.isArray(body) ? body : { asset: { version: '2.0' }, ...body };
    for (const [container, input] of [['gltf', JSON.stringify(doc)], ['glb', binaryContainer(doc)]]) {
      const result = await parseGLTFAsset(input);
      assert.equal(result.ok, false);
      assert.equal(result.validation.ok, false);
      assert.equal(result.validation.container, container);
      assert(result.message.startsWith(expected), result.message);
      assert.deepEqual(view.world.children, [char.group]);
    }
  });
}

test('the editor still imports an existing GLB with its animation', async () => {
  setupStudio();
  const glb = await readFile(new URL('../test-support/assets/BoxAnimated.glb', import.meta.url));
  const result = await parseGLTFAsset(glb, { attach: false });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.validation.stats.version, '2.0');
  assert.equal(result.validation.stats.animations, 1);
});
