import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildEastLofts } from '../src/world/game/east-lofts-interior.js';
import { buildEastTower } from '../src/world/game/east-tower-interior.js';
import { buildHarborline } from '../src/world/game/harborline-interior.js';
import { buildWestAnnex } from '../src/world/game/west-annex-interior.js';
import { auditScene, sceneIsClean } from '../src/world/game/spatial-audit.js';

const interiors = [
  { id: 'east-lofts', build: buildEastLofts, bounds: { minX: -17, maxX: 17, minZ: -19, maxZ: 19 } },
  { id: 'east-tower', build: buildEastTower, bounds: { minX: -21, maxX: 21, minZ: -21, maxZ: 21 } },
  { id: 'harborline', build: buildHarborline, bounds: { minX: -19, maxX: 19, minZ: -21, maxZ: 21 } },
  { id: 'west-annex', build: buildWestAnnex, bounds: { minX: -23, maxX: 23, minZ: -25, maxZ: 25 } },
];

for (const { id, build, bounds } of interiors) {
  test(`${id} builds cleanly with no spatial defects`, (t) => {
    const scene = build({ settings: { dynamicLights: 0 } });
    assert.equal(scene.root.name, `scene-${id}`);

    const meshes = [];
    scene.root.traverse((node) => {
      if (node.isMesh && node.name) meshes.push(node);
    });

    const result = auditScene({ meshes, colliders: scene.colliders, bounds, groundY: 0 });
    assert.ok(sceneIsClean(result), `${id} spatial defects: ${JSON.stringify(result.defects.slice(0, 5))}`);
    assert.equal(result.summary.total, 0, `${id} has ${result.summary.total} defects`);
  });

  test(`${id} has valid spawn, bounds and doorExit`, (t) => {
    const scene = build({ settings: { dynamicLights: 0 } });
    assert.ok(scene.spawn, `${id} missing spawn`);
    assert.ok(scene.bounds, `${id} missing bounds`);
    assert.ok(scene.doorExit, `${id} missing doorExit`);
    assert.equal(scene.doorExit.to, 'scene-district', `${id} doorExit target`);
    assert.ok(scene.doorExit.spawn, `${id} doorExit spawn`);
    assert.ok(scene.homeAnchors && scene.homeAnchors.length > 0, `${id} missing anchors`);
  });

  test(`${id} colliders stay within bounds`, (t) => {
    const scene = build({ settings: { dynamicLights: 0 } });
    for (const c of scene.colliders) {
      assert.ok(c.minX >= bounds.minX - 1 && c.maxX <= bounds.maxX + 1, `${id} collider ${c.tag} outside X bounds`);
      assert.ok(c.minZ >= bounds.minZ - 1 && c.maxZ <= bounds.maxZ + 1, `${id} collider ${c.tag} outside Z bounds`);
    }
  });
}
