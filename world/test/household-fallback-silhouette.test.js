import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { createHouseholdFallback, createHouseholdVisual, HOUSEHOLD_CAST } from '../src/world/game/household-cast.js';
import { disposeGroup } from '../src/world/game/meshes.js';

const shape = (model) => {
  let meshes = 0;
  let triangles = 0;
  model.traverse(node => {
    if (!node.isMesh) return;
    const copies = node.isInstancedMesh ? node.count : 1;
    meshes += 1;
    triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) * copies / 3;
  });
  const { x, y, z } = new THREE.Box3().setFromObject(model, true).getSize(new THREE.Vector3());
  assert.ok(x > 0.4 && y > 1.5 && z > 0.3, 'solid 3D geometry, not a card');
  return { width: x, height: y, meshes, triangles };
};

test('three Chester fallback silhouettes keep their own outfits and fit the mobile mesh budget', async () => {
  const home = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const figures = new Map();
  const measured = {};
  assert.equal(createHouseholdFallback('unknown'), null);
  try {
    for (const data of home.npcs) {
      const fallback = createHouseholdFallback(data.id, { detail: 'mobile' });
      const visual = createHouseholdVisual(data.id, {
        fallback,
        disposeFallback: disposeGroup,
        load: async () => { throw new Error('fixture: unable to load rig'); },
        retryDelay: async () => {},
      });
      figures.set(data.id, visual);
      visual.root.position.set(data.position.x, 0, data.position.z);
      assert.ok(fallback.userData.rig, 'mobile fallback remains animatable');
      assert.equal(fallback.name, 'studio-character-' + HOUSEHOLD_CAST[data.id].outfit);
      assert.equal(await visual.ready, false);
      assert.equal(visual.status, 'fallback');
      assert.equal(visual.root.children.length, 1);
      assert.equal(visual.fallback, fallback);
      assert.deepEqual(visual.root.position.toArray(), [data.position.x, 0, data.position.z]);
      measured[data.id] = shape(fallback);
    }
    assert.equal(figures.size, 3);
    const ray = measured['ray-stackhouse'];
    const denise = measured['denise-stackhouse'];
    const nia = measured['nia-stackhouse'];
    assert.ok(ray.height - denise.height > 0.10 && ray.width - denise.width > 0.10);
    assert.ok(denise.width - nia.width > 0.015);
    assert.equal(figures.get('nia-stackhouse').fallback.getObjectByName('studio-hair').children.length, 3, 'raised bun silhouette, not hanging locs');

    // Document the old three-character fallback before the change: 249 meshes,
    // 81,558 headless triangles. Browser-only instanced scalp cards are not
    // counted by this Node check; hair still draws one instanced pass each.
    const models = Object.values(measured);
    assert.ok(models.reduce((sum, model) => sum + model.meshes, 0) <= 249);
    assert.ok(models.reduce((sum, model) => sum + model.triangles, 0) <= 81_558);
  } finally {
    for (const visual of figures.values()) visual.dispose();
  }
});
