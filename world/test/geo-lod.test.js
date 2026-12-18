import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  summariseScene, createDistanceLod, cullByDistance, enforceBudget,
  createAdaptiveQuality, deviceProfile, DEVICE_PROFILES,
} from '../src/world/geo/lod.js';

function sceneWith(names) {
  const root = new THREE.Group();
  root.name = 'root';
  const material = new THREE.MeshStandardMaterial({ color: 0x888888 });
  const meshes = names.map((name, index) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
    mesh.name = name;
    mesh.position.set(index * 4, 0, 0);
    root.add(mesh);
    return mesh;
  });
  root.updateMatrixWorld(true);
  return { root, meshes, material };
}

test('summariseScene counts real triangles, draws and materials', () => {
  const { root } = sceneWith(['a', 'b', 'c']);
  const stats = summariseScene(root);
  assert.equal(stats.draws, 3);
  assert.equal(stats.meshes, 3);
  // BoxGeometry is 12 triangles.
  assert.equal(stats.triangles, 36);
  assert.equal(stats.materials, 1);
  assert.equal(stats.lights, 0);

  const light = new THREE.PointLight(0xffffff, 1, 10);
  root.add(light);
  const withLight = summariseScene(root);
  assert.equal(withLight.lights, 1);
  assert.equal(withLight.draws, 3);

  root.children[0].visible = false;
  const hidden = summariseScene(root);
  assert.equal(hidden.draws, 2);
  assert.equal(hidden.triangles, 24);
  assert.equal(hidden.meshesTotal, 3);
});

test('an instanced mesh counts once per instance', () => {
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const instanced = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial(), 10);
  root.add(instanced);
  root.updateMatrixWorld(true);
  assert.equal(summariseScene(root).triangles, 120);
  assert.equal(summariseScene(root).instancedMeshes, 1);
});

test('distance LOD hides far tiers and culls what is behind the camera', () => {
  const root = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  const near = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), material);
  near.name = 'near';
  near.position.set(0, 0, -10);
  const far = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), material);
  far.name = 'far';
  far.position.set(0, 0, -200);
  const behind = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), material);
  behind.name = 'behind';
  behind.position.set(0, 0, 30);
  root.add(near, far, behind);
  root.updateMatrixWorld(true);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.set(0, 0, 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const lod = createDistanceLod({
    root,
    tiers: [{ object: near, name: 'near' }, { object: far, name: 'far' }, { object: behind, name: 'behind' }],
    distances: [60, 120, 300],
    camera,
  });
  const update = lod.update(camera);
  assert.deepEqual(update.visible, ['near']);
  assert.equal(near.visible, true);
  assert.equal(far.visible, false);
  assert.equal(behind.visible, false, 'behind the camera is not drawn');

  // Walk the camera to the far tier: it comes back, the near one stays visible too.
  camera.position.set(0, 0, -190);
  camera.updateMatrixWorld(true);
  lod.update(camera);
  assert.equal(far.visible, true);
  const stats = lod.stats();
  assert.ok(stats.tiers.every(tier => typeof tier.distance === 'number'));
  assert.equal(stats.tiers.find(tier => tier.name === 'far').visible, true);

  // Distance-only mode without a projection matrix must not throw.
  const flat = createDistanceLod({ root, tiers: [{ object: near }], distances: [5] });
  flat.update({ position: new THREE.Vector3(0, 0, -100) });
  assert.equal(near.visible, false, '100 m away with a 5 m limit');

  lod.dispose();
  assert.equal(near.visible, true, 'dispose restores visibility');
});

test('cullByDistance toggles only matching names', () => {
  const { root } = sceneWith(['streets:road', 'streets:markings', 'buildings:mid']);
  const camera = { position: new THREE.Vector3(0, 0, 0) };
  // The three meshes sit 0 m, 4 m and 8 m away; a 2 m limit keeps only the first.
  const result = cullByDistance(root, { camera, maxDistance: 2, tag: 'streets:' });
  assert.deepEqual(result.shown, ['streets:road']);
  assert.deepEqual(result.hidden, ['streets:markings']);
  assert.equal(root.getObjectByName('buildings:mid').visible, true, 'other tags untouched');
});

test('enforceBudget hides detail first and reports what survived', () => {
  const first = sceneWith(['buildings:glazing', 'streets:markings', 'buildings:mid']);
  assert.equal(summariseScene(first.root).triangles, 36);
  const one = enforceBudget(first.root, { maxTriangles: 24 });
  assert.equal(one.triangles, 24);
  assert.equal(one.draws, 2);
  assert.equal(one.hidden.length, 1);
  assert.match(one.hidden[0], /glazing|markings/);

  // A draw-call budget, on a fresh scene, keeps the structural mesh.
  const second = sceneWith(['buildings:glazing', 'streets:markings', 'buildings:mid']);
  const tighter = enforceBudget(second.root, { maxDraws: 1 });
  assert.equal(tighter.draws, 1);
  assert.equal(tighter.triangles, 12);
  assert.equal(tighter.hidden.length, 2);
  assert.equal(second.root.getObjectByName('buildings:mid').visible, true);

  // Never strips the scene to nothing.
  const third = sceneWith(['buildings:glazing', 'streets:markings']);
  const empty = enforceBudget(third.root, { maxDraws: 0, maxTriangles: 0 });
  assert.ok(empty.draws >= 1);
});

test('adaptive quality steps down under load and back up, with hysteresis', () => {
  const seen = [];
  const governor = createAdaptiveQuality({
    targetFrameMs: 16.7, dwell: 45, window: 30, onLevel: level => seen.push(level),
  });
  assert.equal(governor.level, 'high');
  // A comfortable frame never triggers a change.
  for (let i = 0; i < 30; i++) governor.push(20);
  assert.equal(governor.level, 'high', '20 ms is within tolerance of 16.7 ms');

  for (let i = 0; i < 150; i++) governor.push(45);
  assert.equal(governor.level, 'low');
  assert.deepEqual(seen, ['balanced', 'low']);

  for (let i = 0; i < 200; i++) governor.push(5);
  assert.equal(governor.level, 'high');
  assert.ok(governor.changes >= 3);
  // Hysteresis: the mean sitting between the thresholds never flips the level.
  const before = governor.changes;
  for (let i = 0; i < 200; i++) governor.push(19);
  assert.equal(governor.changes, before, 'no oscillation around the target');
  const stats = governor.stats();
  assert.equal(stats.level, 'high');
  assert.ok(stats.meanMs > 0);

  governor.reset();
  assert.equal(governor.level, 'high');
  assert.equal(governor.changes, 0);
});

test('device profiles carry real budgets for the two targets', () => {
  assert.ok(deviceProfile('rtx-4060').maxTriangles > deviceProfile('android').maxTriangles);
  assert.ok(deviceProfile('rtx-4060').lodDistances[0] > deviceProfile('android').lodDistances[0]);
  assert.equal(Object.keys(DEVICE_PROFILES).length, 2);
  assert.throws(() => deviceProfile('toaster'), /Unknown device profile/);
});
