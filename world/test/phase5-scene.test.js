/**
 * Phase 5 scene/world regression coverage.
 *
 * These tests exercise the production modules for terrain heightfields,
 * grouping/parenting/alignment, scene cameras, user lights, complexity
 * reporting and textured-export colour stripping. Browser-only rendering
 * (shaders, weather particles, GLB image encode) is covered by the browser
 * acceptance run described in docs/PHASES.md.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { app, commit, setSelection } from '../src/core/state.js';
import { applyCameraProjection, frameObject, view } from '../src/core/scene.js';
import { insertSerialized, serializeObjectForLibrary, saveLocal, loadLocal, undo, redo } from '../src/core/project.js';
import { addPrimitive } from '../src/create/primitives.js';
import {
  alignSelection,
  groupSelection,
  setObjectParent,
  ungroupSelection,
} from '../src/create/modeler.js';
import {
  DEFAULT_TERRAIN_LAYERS,
  addTerrain,
  createTerrain,
  optimizeTerrainForMobile,
  sculptTerrain,
  setTerrainLayers,
  setTerrainSculptActive,
  smoothTerrain,
  terrainHeightAt,
  terrainStats,
} from '../src/create/terrain.js';
import { addLight, applyLightSettings, createLight } from '../src/create/lights.js';
import {
  activateCamera,
  activeCameraConfig,
  addCamera,
  captureCameraView,
  deleteCamera,
  ensureCameras,
  focalLengthToFov,
  fovToFocalLength,
  listCameras,
  serializeCameras,
  updateCamera,
} from '../src/core/cameras.js';
import { sceneComplexity } from '../src/create/complexity.js';
import { stripTexturedVertexColors } from '../src/assets/io.js';

beforeEach(() => {
  setupStudio();
});

test('terrain heightfields sculpt, layer, optimize and serialize', () => {
  const terrain = createTerrain({ name: 'Test Hill', size: 12, segments: 24, preset: 'hills', seed: 3 });
  view.world.add(terrain);
  const stats = terrainStats(terrain);
  assert.equal(stats.segments, 24);
  assert.ok(stats.vertices > 0);
  assert.equal(stats.triangles, 24 * 24 * 2);
  assert.ok(terrain.geometry.getAttribute('color'));
  assert.equal(terrain.material.vertexColors, true);

  const before = terrainHeightAt(terrain, 0, 0);
  const result = sculptTerrain(terrain, { x: 0, z: 0, radius: 3, strength: 0.8, mode: 'raise' });
  assert.ok(result.changed > 0);
  const after = terrainHeightAt(terrain, 0, 0);
  assert.ok(after > before, 'raise must increase the sampled height');

  const smoothed = smoothTerrain(terrain, 1);
  assert.ok(smoothed > 0);
  assert.ok(Number.isFinite(terrainHeightAt(terrain, 0, 0)));

  setTerrainLayers(terrain, { low: '#ff0000', mid: '#00ff00', rockSlope: 0.3 });
  const colors = terrain.geometry.getAttribute('color');
  assert.equal(colors.count, terrain.geometry.attributes.position.count);
  assert.ok(colors.array.some((value) => value > 0.9));

  const reduced = optimizeTerrainForMobile(terrain, { maxSegments: 12 });
  assert.equal(reduced.ok, true);
  assert.equal(terrainStats(terrain).segments, 12);
  assert.equal(terrainStats(terrain).triangles, 12 * 12 * 2);

  const payload = serializeObjectForLibrary(terrain);
  assert.equal(payload.type, 'mesh');
  assert.equal(payload.meta.terrain.segments, 12);
  const restored = insertSerialized(payload);
  assert.ok(restored);
  assert.equal(restored.userData.terrain.segments, 12);
  assert.ok(restored.geometry.getAttribute('color'));
  view.world.remove(restored);
});

test('grouping and parenting preserve world transforms and survive serialization', () => {
  const a = addPrimitive('box', { position: [1, 0.5, 0], name: 'A' });
  const b = addPrimitive('box', { position: [4, 0.5, 2], name: 'B' });
  const worldA = a.getWorldPosition(new THREE.Vector3());
  const worldB = b.getWorldPosition(new THREE.Vector3());
  setSelection([a, b]);
  const result = groupSelection({ name: 'Rig Group' });
  assert.equal(result.ok, true);
  const group = result.group;
  assert.equal(group.children.length, 2);
  assert.ok(Math.abs(a.getWorldPosition(new THREE.Vector3()).distanceTo(worldA)) < 1e-6);
  assert.ok(Math.abs(b.getWorldPosition(new THREE.Vector3()).distanceTo(worldB)) < 1e-6);

  setSelection([a, b]);
  alignSelection('x', 'min');
  const boxes = [a, b].map((object) => new THREE.Box3().setFromObject(object));
  assert.ok(Math.abs(boxes[0].min.x - boxes[1].min.x) < 1e-5);

  const payload = serializeObjectForLibrary(group);
  assert.equal(payload.type, 'group');
  assert.equal(payload.children.length, 2);
  const loaded = insertSerialized(payload);
  assert.equal(loaded.children.length, 2);

  const solo = addPrimitive('box', { position: [-2, 0.5, 0], name: 'Solo' });
  setSelection([solo]);
  const parented = setObjectParent(solo, loaded);
  assert.equal(parented.ok, true);
  assert.equal(solo.parent, loaded);
  assert.equal(setObjectParent(loaded, solo).ok, false, 'cycles are refused');

  setSelection([group]);
  const ungrouped = ungroupSelection();
  assert.equal(ungrouped.ok, true);
  assert.equal(ungrouped.children.length, 2);
});

test('grouping and camera creation are undoable', () => {
  const box = addPrimitive('box', { name: 'Undo Box', position: [0, 0.5, 0] });
  setSelection([box]);
  const grouped = groupSelection({ name: 'Undo Group' });
  assert.equal(view.world.getObjectByName('Undo Group'), grouped.group);
  const undone = undo();
  assert.equal(undone.ok, true);
  assert.equal(view.world.getObjectByName('Undo Group'), undefined);
  assert.ok(view.world.getObjectByName('Undo Box'));
  const redone = redo();
  assert.equal(redone.ok, true);
  assert.ok(view.world.getObjectByName('Undo Group'));

  const before = listCameras().length;
  addCamera({ name: 'Undo Camera' });
  assert.equal(listCameras().length, before + 1);
  assert.equal(undo().ok, true);
  assert.equal(listCameras().length, before);
});

test('terrain groups and scene templates serialize as reusable collections', async () => {
  const terrain = createTerrain({ name: 'Template Terrain', size: 10, segments: 16, preset: 'flats', seed: 2 });
  const prop = addPrimitive('box', { position: [0, 1, 0], name: 'Marker' });
  view.world.add(terrain);
  setSelection([terrain, prop]);
  const grouped = groupSelection({ name: 'Template Group', collection: true });
  assert.equal(grouped.group.userData.collection, true);
  const payload = serializeObjectForLibrary(grouped.group);
  const restored = insertSerialized(payload);
  assert.equal(restored.userData.collection, true);
  const terrainChild = restored.children.find((child) => child.userData?.terrain);
  assert.ok(terrainChild);
  assert.equal(terrainChild.userData.terrain.preset, 'flats');
});

test('scene cameras persist projection, focal length and composition', () => {
  assert.ok(Math.abs(fovToFocalLength(focalLengthToFov(50)) - 50) < 0.001);
  const initial = ensureCameras();
  assert.equal(initial.length, 1);
  const added = addCamera({ name: 'Close-up' });
  assert.equal(added.ok, true);
  assert.equal(listCameras().length, 2);
  assert.equal(app.project.activeCameraId, added.camera.id);

  updateCamera(added.camera.id, { type: 'orthographic', orthoSize: 8, focalLength: 85 });
  const active = activeCameraConfig();
  assert.equal(active.type, 'orthographic');
  assert.equal(active.orthoSize, 8);
  assert.ok(active.fov > 20 && active.fov < 30);
  activateCamera(added.camera.id);
  assert.equal(view.camera.isOrthographicCamera, true);
  assert.equal(view.camera.userData.cameraId, added.camera.id);
  captureCameraView(added.camera.id);
  assert.equal(serializeCameras().cameras.length, 2);

  const saved = saveLocal();
  assert.equal(saved.ok, true);
  const loaded = loadLocal();
  assert.equal(loaded.ok, true);
  assert.equal(app.project.cameras.length, 2);
  assert.equal(app.project.activeCameraId, added.camera.id);
  assert.equal(app.project.cameras.find((camera) => camera.id === added.camera.id)?.type, 'orthographic');

  updateCamera(added.camera.id, { type: 'perspective', focalLength: 35 });
  const perspective = activeCameraConfig();
  assert.equal(perspective.type, 'perspective');
  assert.ok(perspective.fov > 40);
  const deleted = deleteCamera(added.camera.id);
  assert.equal(deleted.ok, true);
  assert.equal(app.project.cameras.length, 1);
});

test('user lights serialize with shadows and physical light types', () => {
  const spot = addLight('spot', { name: 'Key Spot' });
  applyLightSettings(spot, { intensity: 44, angle: 0.4, penumbra: 0.55, castShadow: true, shadowMapSize: 512 });
  const spotPayload = serializeObjectForLibrary(spot);
  assert.equal(spotPayload.type, 'light');
  assert.equal(spotPayload.light.kind, 'SpotLight');
  assert.equal(spotPayload.light.intensity, 44);
  assert.equal(spotPayload.light.castShadow, true);
  const spotRestored = insertSerialized(spotPayload);
  assert.equal(spotRestored.isSpotLight, true);
  assert.equal(spotRestored.castShadow, true);
  assert.ok(Math.abs(spotRestored.angle - 0.4) < 1e-6);

  const ambient = addLight('ambient', { name: 'Fill' });
  const ambientRestored = insertSerialized(serializeObjectForLibrary(ambient));
  assert.equal(ambientRestored.isAmbientLight, true);

  const hemi = createLight('hemisphere', { name: 'Sky Fill', groundColor: '#3b2b1a' });
  view.world.add(hemi);
  const hemiRestored = insertSerialized(serializeObjectForLibrary(hemi));
  assert.equal(hemiRestored.isHemisphereLight, true);
  assert.equal(hemiRestored.groundColor.getHexString(), '3b2b1a');
});

test('scene complexity reports real meshes, triangles, lights and textures', () => {
  addPrimitive('sphere', { name: 'Complexity Sphere' });
  addLight('point', { name: 'Complexity Point' });
  const complexity = sceneComplexity();
  assert.ok(complexity.meshes >= 1);
  assert.ok(complexity.triangles > 0);
  assert.ok(complexity.lights >= 1);
  assert.ok(['ok', 'near', 'over'].includes(complexity.level));
  assert.equal(typeof complexity.ratio, 'number');
  assert.ok(complexity.limits.triangles > 0);
});

test('smooth brush averages pre-stroke heights instead of live neighbours', () => {
  const terrain = createTerrain({ name: 'Smooth Test', size: 12, segments: 8, preset: 'flats', seed: 1 });
  view.world.add(terrain);
  const seg = terrain.userData.terrain.segments;
  const grid = seg + 1;
  const center = seg / 2;
  const position = terrain.geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) position.setY(i, 0);
  position.setY(center * grid + center, 4);
  position.needsUpdate = true;

  sculptTerrain(terrain, { x: 0, z: 0, radius: 6, strength: 1, mode: 'smooth' });
  const height = (gx, gz) => position.getY(gz * grid + gx);
  assert.ok(Math.abs(height(center - 1, center) - height(center + 1, center)) < 1e-6, 'smoothing is order-independent along X');
  assert.ok(Math.abs(height(center, center - 1) - height(center, center + 1)) < 1e-6, 'smoothing is order-independent along Z');
  assert.ok(Math.abs(height(center - 1, center) - 0.5625) < 1e-4, 'neighbour relaxes toward the pre-stroke average');
  assert.ok(height(center, center) < 0.01, 'the spike is relaxed by the stroke');
});

test('terrain strokes are undoable and the armed brush locks the transform gizmo', () => {
  const terrain = addTerrain({ name: 'Undo Terrain', size: 10, segments: 12, preset: 'hills', seed: 5 });
  const total = (mesh) => {
    const position = mesh.geometry.attributes.position;
    let sum = 0;
    for (let i = 0; i < position.count; i += 1) sum += position.getY(i);
    return sum;
  };
  const before = total(terrain);
  sculptTerrain(terrain, { x: 0, z: 0, radius: 3, strength: 0.9, mode: 'raise' });
  commit('Sculpt terrain');
  assert.ok(total(terrain) > before);
  assert.equal(undo().ok, true);
  const restored = view.world.getObjectByName('Undo Terrain');
  assert.ok(restored, 'undo restores the terrain');
  assert.ok(Math.abs(total(restored) - before) < 1e-3, 'undo restores the pre-stroke heights');

  // With the brush armed the gizmo must be detached, or a stroke also drags the mesh.
  view.transform = { enabled: true, visible: true, attach() {}, detach() {} };
  setTerrainSculptActive(true);
  assert.equal(view.transform.enabled, false);
  assert.equal(view.transform.visible, false);
  setTerrainSculptActive(false);
  assert.equal(view.transform.enabled, true);
  view.transform = null;
});

test('orthographic cameras keep the frame aspect and frame selections by zoom', () => {
  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.02, 500);
  camera.userData.orthoSize = 6;
  applyCameraProjection(camera, 16 / 9);
  assert.ok(Math.abs(camera.right - camera.left - 6 * (16 / 9)) < 1e-6);
  assert.ok(Math.abs(camera.top - camera.bottom - 6) < 1e-6);
  applyCameraProjection(camera, 1);
  assert.ok(Math.abs(camera.right - camera.left - 6) < 1e-6);

  view.camera = camera;
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  box.position.set(5, 1, 0);
  box.updateMatrixWorld(true);
  view.controls.target.set(0, 0, 0);
  frameObject(box);
  assert.ok(camera.userData.orthoSize / camera.zoom >= 2, 'the 2 m box fits the framed ortho view');
  assert.ok(view.tween.targetTo.distanceTo(new THREE.Vector3(5, 1, 0)) < 1e-6, 'framing targets the selection centre');
});

test('textured exports strip COLOR_0 without touching live vertex colours', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const colors = new Float32Array(geometry.attributes.position.count * 3).fill(0.6);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), vertexColors: true });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Textured colour mesh';

  const restore = stripTexturedVertexColors(mesh);
  assert.equal(geometry.getAttribute('color'), undefined);
  assert.equal(material.vertexColors, false);
  restore();
  assert.ok(geometry.getAttribute('color'));
  assert.equal(material.vertexColors, true);

  const untextured = new THREE.Mesh(geometry.clone(), new THREE.MeshStandardMaterial({ vertexColors: true }));
  const restoreUntextured = stripTexturedVertexColors(untextured);
  assert.ok(untextured.geometry.getAttribute('color'), 'untextured meshes keep vertex colours');
  restoreUntextured();
});
