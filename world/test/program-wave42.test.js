/**
 * Wave 42 — W5-35 terrain collision tags.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TERRAIN_COLLISION_VERSION,
  TERRAIN_GAME_TAG,
  collectTerrainCollision,
  terrainCollisionTag,
} from '../src/game/terrain-collision.js';
import { buildGameExportManifest, manifestScriptTag } from '../src/game/export-manifest.js';

function node(name, userData = {}) {
  return { name, userData, children: [] };
}

function rootOf(...children) {
  return {
    name: 'root',
    userData: {},
    children,
    traverse(fn) {
      const walk = (entry) => {
        fn(entry);
        (entry.children || []).forEach(walk);
      };
      walk(this);
    },
  };
}

test('terrain is recognised from its heightfield metadata or its tag', () => {
  const meta = terrainCollisionTag(node('Hills', {
    terrain: { size: 24, segments: 64, preset: 'hills' },
  }));
  assert.deepEqual(meta, {
    name: 'Hills',
    walkable: true,
    maxSlopeDeg: 45,
    size: 24,
    segments: 64,
    preset: 'hills',
    surface: { material: null, layers: 0 },
    lod: { levels: 0, active: null },
  });

  assert.equal(
    terrainCollisionTag(node('Flat', { gameTag: TERRAIN_GAME_TAG })).walkable,
    true,
    'a tagged terrain node needs no heightfield metadata',
  );
  assert.equal(terrainCollisionTag(node('Crate', { gameTag: 'pickup' })), null);
  assert.equal(terrainCollisionTag(node('Plain')), null);
  assert.equal(terrainCollisionTag(null), null);
});

test('a tag falls back to the object id and drops malformed metadata', () => {
  assert.equal(
    terrainCollisionTag(node('Steep', { terrain: { maxSlopeDeg: 30 } })).maxSlopeDeg,
    30,
    'a per-terrain limit is honoured',
  );
  const meta = terrainCollisionTag(node('', {
    id: 'terrain-7',
    terrain: { size: '24', segments: null, preset: ` ${'x'.repeat(80)} ` },
  }));
  assert.equal(meta.name, 'terrain-7');
  assert.equal(meta.size, null);
  assert.equal(meta.segments, null);
  assert.equal(meta.preset.length, 32);
});

test('collecting walks the scene and keeps terrain surfaces in order', () => {
  const nested = node('Nested', { terrain: { size: 12, segments: 32, preset: 'dunes' } });
  const root = rootOf(
    node('Crate', { gameTag: 'pickup' }),
    node('Hills', { terrain: { size: 24, segments: 64, preset: 'hills' } }),
    { ...node('Group'), children: [nested] },
  );
  const entries = collectTerrainCollision(root);
  assert.deepEqual(entries.map((entry) => entry.name), ['Hills', 'Nested']);
  assert.deepEqual(entries.map((entry) => entry.size), [24, 12]);
  assert.equal(collectTerrainCollision(null).length, 0);
  assert.equal(collectTerrainCollision({}).length, 0);
});

test('the game manifest lists collision surfaces and defaults to none', () => {
  const terrain = [terrainCollisionTag(node('Hills', { terrain: { size: 24, segments: 64, preset: 'hills' } }))];
  const manifest = buildGameExportManifest({ terrainCollision: terrain });
  assert.deepEqual(manifest.collision, {
    version: TERRAIN_COLLISION_VERSION,
    terrain,
    water: { version: 1, enabled: false, height: null, opacity: null },
  });
  assert.deepEqual(buildGameExportManifest().collision, {
    version: TERRAIN_COLLISION_VERSION,
    terrain: [],
    water: { version: 1, enabled: false, height: null, opacity: null },
  });

  const tag = manifestScriptTag(manifest);
  const inner = tag.slice(tag.indexOf('>') + 1, tag.lastIndexOf('</script>'));
  assert.equal(JSON.parse(inner).collision.terrain[0].name, 'Hills');
});
