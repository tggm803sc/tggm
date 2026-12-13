import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Color, Matrix4, MeshStandardMaterial, Texture } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { resolveSceneSky } from '../src/world/game/sky-presentation.js';
import { FAMILY_DRIVEWAY, crossFamilyDriveway } from '../src/world/game/family-driveway-link.js';

import { bindTravelRoadTextures } from '../src/world/game/travel-road-surface.js';
import { applyWetness } from '../src/world/reality/surfaces.js';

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

test('the garage hydrant is the same on both sides of the handoff and outside the driveway and walking margin', () => {
  const gateEast = FAMILY_DRIVEWAY.x + FAMILY_DRIVEWAY.width / 2;
  const instances = (root) => {
    const mesh = root.getObjectByName('chester-hydrants');
    assert.equal(mesh?.isInstancedMesh, true);
    mesh.geometry.computeBoundingBox();
    return Array.from({ length: mesh.count }, (_, i) => {
      const matrix = new Matrix4();
      mesh.getMatrixAt(i, matrix);
      return mesh.geometry.boundingBox.clone().applyMatrix4(matrix.premultiply(mesh.matrixWorld));
    });
  };
  const view = instances(threshold);
  const town = instances(street.root);
  assert.equal(view.length, 6, 'two three-part hydrants keep the same instanced budget');
  assert.ok(view.every((box, i) => box.equals(town[i])), 'the hydrants do not pop across the driveway transition');
  const north = view.filter(box => box.max.z < FAMILY_DRIVEWAY.z);
  assert.equal(north.length, 3);
  for (const box of north) {
    assert.ok(box.min.x > gateEast + 1.4, 'leave the gate and pedestrian margin clear');
    assert.ok(box.max.z < bounds(threshold, 'chester-pavement-main').min.z, 'keep the hydrant out of Main Street');
  }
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

test('a slow or absent asphalt image cannot paint a black street, and decode preserves active rain response', () => {
  const map = new Texture();
  const normalMap = new Texture();
  const road = bindTravelRoadTextures(new MeshStandardMaterial({ map, normalMap, color: '#c8c8c8' }));
  assert.equal(road.map, null);
  assert.equal(road.normalMap, null);
  assert.equal(road.color.getHexString(), '34383d');
  applyWetness([road], 0.5);
  road.onBeforeRender();
  assert.equal(road.map, null, 'street keeps its solid rainy fallback while Mobile is loading');
  map.image = { width: 512 };
  road.onBeforeRender();
  assert.equal(road.map, map);
  assert.equal(road.normalMap, null, 'still-loading normal is also deferred');
  const expectedWet = new Color('#c8c8c8').multiplyScalar(1 - 0.38 * 0.5);
  assert.ok(Math.abs(road.color.r - expectedWet.r) < 1e-6);
  applyWetness([road], 0);
  assert.equal(road.color.getHexString(), 'c8c8c8', 'resetting weather keeps the normal asphalt recipe');
});

test('the real south T-junction leaves all Stackhouse room floors and doorways above exterior scenery', () => {
  const road = bounds(threshold, 'chester-pavement-seventh');
  const main = bounds(threshold, 'chester-pavement-main');
  assert.equal(road.min.z, 12);
  assert.ok(road.min.z > main.min.z && road.min.z < main.max.z, 'the south leg joins Main');
  assert.ok(bounds(threshold, 'chester-continuous-ground').max.y < -0.01, 'lawn is beneath the continuous house subfloor');

  const sidewalk = threshold.getObjectByName('chester-cut-sidewalks');
  const tr = new Matrix4();
  sidewalk.geometry.computeBoundingBox();
  for (let i = 0; i < sidewalk.count; i++) {
    sidewalk.getMatrixAt(i, tr);
    const b = sidewalk.geometry.boundingBox.clone().applyMatrix4(tr.premultiply(sidewalk.matrixWorld));
    assert.ok(b.max.x <= -9.3 || b.min.x >= 9.3 || b.min.z >= 7.3 || b.max.z <= -7.3,
      'no raised sidewalk through the bedroom, hall, kitchen or front wall');
  }
});

test('Stackhouse sky is drawn at far depth after opaque rooms, before glass', () => {
  const sky = resolveSceneSky(home.root, null);
  assert.equal(sky, threshold.getObjectByName('sky-dome'));
  assert.equal(sky.material.depthTest, true);
  assert.equal(sky.material.depthWrite, false);
  assert.equal(sky.material.transparent, false, 'keep sky ahead of windows in the transparent queue');
  assert.ok(sky.renderOrder > 0, 'walls write depth before sky fragments are submitted');
  const streetSky = resolveSceneSky(street.root, sky);
  assert.notEqual(streetSky, sky);
  assert.equal(streetSky.material.depthTest, false);
  assert.equal(streetSky.renderOrder, -1000, 'street scene keeps its established presentation path');
});
