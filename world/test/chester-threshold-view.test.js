import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Matrix4 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { FAMILY_DRIVEWAY, crossFamilyDriveway } from '../src/world/game/family-driveway-link.js';

const settings = { mobile: true, detail: 'low', quality: 'low', dynamicLights: 0 };
const home = buildFamilyHome({ settings });
const street = buildNeighbourhood({ settings });
const threshold = home.root.getObjectByName('chester-threshold-preview');
home.root.updateMatrixWorld(true);
street.root.updateMatrixWorld(true);
function bounds(root, name) {
  const mesh = root.getObjectByName(name);
  assert.ok(mesh?.isMesh, name);
  return new Box3().setFromObject(mesh);
}

test('the home looks onto the same ground, street, garage mouth and grocery facade loaded after crossing', () => {
  for (const name of [
    'chester-continuous-ground', 'chester-pavement-main', 'chester-pavement-seventh',
    'chester-garage-driveway-mouth', 'chester-market-awning', 'chester-sign-chester-market',
    'chester-horizon-pines', 'chester-horizon-oaks',
  ]) {
    assert.ok(bounds(threshold, name).equals(bounds(street.root, name)), name);
  }
  const ground = bounds(threshold, 'chester-continuous-ground');
  assert.ok(ground.max.z > 90 && ground.min.x < -90 && ground.max.x > 90, 'grass carries beyond the mobile visibility line');
  assert.ok(bounds(threshold, 'chester-pavement-main').max.z > FAMILY_DRIVEWAY.z);
  assert.equal(home.roads[0].userData.tggTravelRoad, true, 'rain uses the same wetting lane');
  assert.ok(!threshold.getObjectByName('chester-market-register-screen'), 'real interiors mount only on street');
  assert.ok(!threshold.getObjectByName('chester-market-entry'), 'no cloned interactable');
});

test('the garage mouth has no raised kerb or sidewalk in either scenery pass and still carries pose', () => {
  const { x, z } = FAMILY_DRIVEWAY;
  for (const root of [threshold, street.root]) {
    for (const [name, sampleZ] of [['chester-cut-sidewalks', 6.3], ['chester-main-kerbs', 7.33]]) {
      const mesh = root.getObjectByName(name);
      const tr = new Matrix4();
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i += 1) {
        mesh.getMatrixAt(i, tr);
        const b = mesh.geometry.boundingBox.clone().applyMatrix4(tr.premultiply(mesh.matrixWorld));
        assert.ok(x < b.min.x || x > b.max.x || sampleZ < b.min.z || sampleZ > b.max.z, name);
      }
    }
  }
  const next = {x, z: z + 0.18, heading: Math.PI, speed: -3.2};
  assert.deepEqual(crossFamilyDriveway(FAMILY_DRIVEWAY.home, {x, z: z - 0.2}, next),
    { scene: FAMILY_DRIVEWAY.street, vehicle: next });
  assert.equal(home.doorExit.to, FAMILY_DRIVEWAY.street, 'porch foot handoff remains separate');
});

test('the regional dome follows weather and uses background depth, within a bounded mobile scenery budget', () => {
  let meshes = 0;
  threshold.traverse(node => {
    if (node.isMesh) meshes++;
    assert.ok(!node.isLight, 'scenery takes no light slots');
  });
  assert.ok(meshes <= 62, `mobile preview used ${meshes} mesh draws before camera culling`);
  let wholeHomeMeshes = 0;
  home.root.traverse(node => { if (node.isMesh) wholeHomeMeshes++; });
  assert.equal(wholeHomeMeshes, home.batching.after + meshes, 'preview meshes are included in the complete outdoor+indoor scene budget');
  assert.ok(wholeHomeMeshes <= 247, `total authored scene used ${wholeHomeMeshes} meshes before frustum culling`);
  const sky = threshold.getObjectByName('sky-dome');
  assert.equal(sky.frustumCulled, false);
  assert.equal(sky.material.depthWrite, false);
  assert.match(sky.material.vertexShader, /gl_Position = clip\.xyww/);
  sky.userData.paint({ mode: 'day', fog: '#b0c1ce' });
  const clear = sky.material.uniforms.horizon.value.getHex();
  sky.userData.paint({ mode: 'day', fog: '#394954', cloudCover: 1 });
  assert.notEqual(sky.material.uniforms.horizon.value.getHex(), clear);
});
