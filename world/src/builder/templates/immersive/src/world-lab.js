import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import {
  TERRAIN_PRESETS,
  addAssetReference,
  addPlacement,
  addSculptStroke,
  assetUsage,
  clearSculptStrokes,
  createWorldDocument,
  deletePlacement,
  duplicatePlacement,
  movePlacement,
  normalizeWorldDocument,
  rotatePlacement,
  scalePlacement,
  undoSculptStroke,
  validateWorldDocument,
  worldDocumentSummary,
} from './world-document.js';
import { createTerrainMesh, disposeTerrainMesh } from './terrain-mesh.js';
import { sampleTerrainSurface, spawnPoint } from './terrain.js';
import { assetEntryForBytes, assetStorageKey, bundleMainBytes, readBundle } from './asset-store.js';
import { createWorldStore, requestPersistentStorage } from './world-store.js';

const PROJECT_SLUG = '__PROJECT_SLUG__';
const ASSET_LAB_KEY = assetStorageKey(PROJECT_SLUG);
const store = createWorldStore({ slug: PROJECT_SLUG });
const canvas = document.getElementById('world-canvas');
const statusEl = document.getElementById('world-status');
const errorEl = document.getElementById('world-error');
const saveStateEl = document.getElementById('world-save-state');
const storageStatusEl = document.getElementById('storage-status');
const statsEl = document.getElementById('world-stats');
const boundsEl = document.getElementById('world-bounds');

let world = createWorldDocument({
  name: '__PROJECT_NAME__ World',
  seed: 7,
}, { now: Date.now() });
let terrain = null;
let saveState = 'UNSAVED';
let selectedPlacementId = null;
const placementObjects = new Map();
let selectionBox = null;

function fail(message) {
  statusEl.textContent = 'WORLD ERROR';
  errorEl.textContent = String(message || 'Unknown world error.');
  console.error('TGG world lab:', message);
}

function setStatus(message) {
  statusEl.textContent = message;
  errorEl.textContent = '';
}

function setSaveState(value) {
  saveState = value;
  saveStateEl.textContent = value;
}

const STORAGE_LABELS = {
  granted: 'Persistent storage granted',
  'best-effort': 'Best-effort storage',
  unavailable: 'Storage status unavailable',
};
const storageState = { status: null, requested: false };
const sculptState = { enabled: false };
let sculptDraft = null;

function updateSculptControls() {
  document.getElementById('sculpt-count').textContent = String(world.terrain.sculpt.strokes.length);
}

async function requestPersistenceAfterSave() {
  if (storageState.requested) return;
  storageState.requested = true;
  storageState.status = await requestPersistentStorage();
  storageStatusEl.textContent = STORAGE_LABELS[storageState.status];
}

const gl = (() => {
  try {
    return canvas.getContext('webgl2') || canvas.getContext('webgl');
  } catch {
    return null;
  }
})();

let renderer;
let scene;
let camera;
let sun;
let marker;
let orbit = { theta: 0.8, phi: 0.3, radius: 150, dragging: false, x: 0, y: 0 };
let last = performance.now();

function setupScene() {
  renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x081017);
  scene.fog = new THREE.Fog(0x081017, 90, 280);
  camera = new THREE.PerspectiveCamera(46, 1, 0.1, 600);
  scene.add(new THREE.HemisphereLight(0xb9dcff, 0x111820, 0.82));
  sun = new THREE.DirectionalLight(0xffe4c2, 2.1);
  sun.position.set(45, 80, 35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -120;
  sun.shadow.camera.right = 120;
  sun.shadow.camera.top = 120;
  sun.shadow.camera.bottom = -120;
  sun.shadow.camera.far = 300;
  scene.add(sun);
  const fill = new THREE.PointLight(0x8db9ff, 8, 220);
  fill.position.set(-50, 35, 45);
  scene.add(fill);
  const grid = new THREE.GridHelper(300, 30, 0x2d5360, 0x17252e);
  grid.position.y = -0.01;
  scene.add(grid);
  marker = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.15, 32),
    new THREE.MeshBasicMaterial({ color: 0x7cf6c9, transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  marker.add(ring);
  scene.add(marker);
  selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0x7cf6c9);
  selectionBox.visible = false;
  scene.add(selectionBox);
  updateCamera();
}

function terrainInput() {
  // The world contract keeps terrain.seed in step with world.seed, so the
  // terrain block is already a complete, unambiguous sampling input.
  return world.terrain;
}

function updateCamera() {
  const radius = Math.max(8, orbit.radius);
  camera.position.set(
    Math.sin(orbit.theta) * Math.cos(orbit.phi) * radius,
    Math.sin(orbit.phi) * radius,
    Math.cos(orbit.theta) * Math.cos(orbit.phi) * radius,
  );
  camera.lookAt(0, 0, 0);
}

function resize() {
  const width = Math.max(1, canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, canvas.clientHeight || window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function rebuildTerrain({ frame = false, source = terrainInput() } = {}) {
  if (terrain) {
    disposeTerrainMesh(terrain.mesh);
    terrain = null;
  }
  terrain = createTerrainMesh(source);
  scene.add(terrain.mesh);
  const { grid } = terrain;
  statsEl.textContent = `${grid.vertices.toLocaleString()} vertices · ${grid.triangles.toLocaleString()} triangles · ${grid.settings.preset}`;
  boundsEl.textContent = `±${grid.half} m · ${grid.settings.segments} segments`;
  if (frame) {
    orbit.radius = Math.max(32, grid.settings.size * 0.95);
    orbit.theta = 0.8;
    orbit.phi = 0.34;
    updateCamera();
  }
  updateMarker();
  renderPlacements();
}

function updateMarker() {
  if (!marker) return;
  const spawn = spawnPoint(world);
  if (!spawn.ok) {
    marker.visible = false;
    fail(spawn.errors[0]);
    return;
  }
  marker.visible = true;
  marker.position.set(spawn.spawn.x, spawn.spawn.y + 0.06, spawn.spawn.z);
}

/* ---------------------------------------------------------------- placements */

function selectedPlacement() {
  return world.placements.find((placement) => placement.id === selectedPlacementId) || null;
}

function renderPalette() {
  const list = document.getElementById('asset-list');
  list.replaceChildren();
  if (!world.assets.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'NO ASSETS — IMPORT A GLB';
    list.append(empty);
    return;
  }
  const usage = new Map(assetUsage(world).map((entry) => [entry.assetId, entry]));
  for (const asset of world.assets) {
    const placed = usage.get(asset.id)?.placements || 0;
    const row = document.createElement('div');
    row.className = 'asset-item';
    row.title = asset.hash ? `sha256 ${asset.hash}` : asset.id;
    const copy = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = asset.name;
    const meta = document.createElement('small');
    meta.textContent = `${asset.kind.toUpperCase()} · ${placed ? `${placed} PLACED` : 'UNUSED'}`;
    copy.append(name, meta);
    const place = document.createElement('button');
    place.type = 'button';
    place.textContent = 'PLACE';
    place.addEventListener('click', () => placeAsset(asset));
    row.append(copy, place);
    list.append(row);
  }
}

function renderPlacementList() {
  document.getElementById('placement-count').textContent = String(world.placements.length);
  const list = document.getElementById('placement-list');
  list.replaceChildren();
  if (!world.placements.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'NO PLACEMENTS YET';
    list.append(empty);
    return;
  }
  for (const placement of world.placements) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'placement-item';
    row.dataset.id = placement.id;
    row.setAttribute('aria-current', placement.id === selectedPlacementId ? 'true' : 'false');
    row.textContent = `${placement.name} · ${placement.kind}`;
    row.addEventListener('click', () => selectPlacement(placement.id));
    list.append(row);
  }
}

function selectPlacement(id) {
  selectedPlacementId = world.placements.some((placement) => placement.id === id) ? id : null;
  renderPlacementList();
  updateInspector();
  highlightSelection();
}

function updateInspector() {
  const inspector = document.getElementById('placement-inspector');
  const placement = selectedPlacement();
  inspector.hidden = !placement;
  if (!placement) return;
  document.getElementById('placement-x').value = String(placement.x);
  document.getElementById('placement-z').value = String(placement.z);
  document.getElementById('placement-y').value = String(Number(placement.y.toFixed(2)));
  const degrees = Math.max(-180, Math.min(180, Math.round((placement.rotationY * 180) / Math.PI)));
  document.getElementById('placement-rotation').value = String(degrees);
  document.getElementById('placement-rotation-value').textContent = `${degrees}°`;
  document.getElementById('placement-scale').value = String(placement.scale);
  document.getElementById('placement-scale-value').textContent = placement.scale.toFixed(2);
}

function afterPlacementChange({ select } = {}) {
  if (select !== undefined) selectedPlacementId = select;
  // Palette counts depend on placements, so both lists refresh together.
  renderPalette();
  renderPlacementList();
  renderPlacements({ notify: true });
  updateInspector();
  setSaveState('UNSAVED');
}

function placeAsset(asset) {
  const spawn = spawnPoint(world);
  if (!spawn.ok) {
    fail(spawn.errors[0]);
    return;
  }
  const result = addPlacement(world, {
    kind: asset.kind === 'character' ? 'character' : 'prop',
    assetId: asset.id,
    name: asset.name,
    x: Math.round(spawn.spawn.x),
    z: Math.round(spawn.spawn.z),
    rotationY: 0,
    scale: 1,
    collisionRadius: 1,
  });
  if (!result.ok) {
    fail(result.errors[0]);
    return;
  }
  world = result.world;
  afterPlacementChange({ select: result.placement.id });
  setStatus(`PLACED · ${asset.name}`);
}

function editSelected(operation) {
  const placement = selectedPlacement();
  if (!placement) return;
  const result = operation(world, placement.id);
  if (!result.ok) {
    fail(result.errors[0]);
    updateInspector();
    return;
  }
  world = result.world;
  afterPlacementChange();
  setStatus('PLACEMENT UPDATED');
}

function duplicateSelected() {
  const placement = selectedPlacement();
  if (!placement) return;
  const result = duplicatePlacement(world, placement.id, { offset: { x: 2, z: 2 } });
  if (!result.ok) {
    fail(result.errors[0]);
    return;
  }
  world = result.world;
  afterPlacementChange({ select: result.placement.id });
  setStatus('PLACEMENT DUPLICATED');
}

function deleteSelected() {
  const placement = selectedPlacement();
  if (!placement) return;
  const result = deletePlacement(world, placement.id);
  if (!result.ok) {
    fail(result.errors[0]);
    return;
  }
  world = result.world;
  afterPlacementChange({ select: null });
  setStatus('PLACEMENT DELETED');
}

function placeholderMesh() {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x7cf6c9, roughness: 0.4, metalness: 0.25, transparent: true, opacity: 0.55 }),
  );
  mesh.name = 'Placeholder';
  mesh.position.y = 0.5;
  return mesh;
}

function disposeGroup(group) {
  group.traverse((child) => {
    if (!child.isMesh) return;
    child.geometry?.dispose?.();
    if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose?.());
    else child.material?.dispose?.();
  });
}

async function loadPlacementModel(placement, group, notify = false) {
  try {
    const loaded = await store.loadAsset({ id: placement.assetId });
    if (!loaded.ok) throw new Error(loaded.error);
    const bytes = loaded.asset.bytes;
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    // A reload can replace the group while its model is still parsing.
    if (placementObjects.get(placement.id) !== group) return;
    for (const child of [...group.children]) {
      child.removeFromParent();
      disposeGroup(child);
    }
    gltf.scene.traverse((child) => {
      if (child.isMesh) child.castShadow = true;
    });
    group.add(gltf.scene);
    highlightSelection();
    if (notify) setStatus(`ASSET READY · ${placement.name}`);
  } catch (error) {
    setStatus(`ASSET MISSING · ${placement.name}`);
    console.warn('Placement model could not be loaded:', error?.message || error);
  }
}

function renderPlacements({ notify = false } = {}) {
  if (!scene) return;
  const alive = new Set(world.placements.map((placement) => placement.id));
  for (const [id, group] of placementObjects) {
    if (alive.has(id)) continue;
    group.removeFromParent();
    disposeGroup(group);
    placementObjects.delete(id);
  }
  for (const placement of world.placements) {
    let group = placementObjects.get(placement.id);
    if (!group) {
      group = new THREE.Group();
      group.name = placement.name;
      group.userData.placementId = placement.id;
      group.add(placeholderMesh());
      scene.add(group);
      placementObjects.set(placement.id, group);
      loadPlacementModel(placement, group, notify);
    }
    group.position.set(placement.x, placement.y, placement.z);
    group.rotation.set(0, placement.rotationY, 0);
    group.scale.setScalar(placement.scale);
  }
  highlightSelection();
}

function highlightSelection() {
  if (!selectionBox) return;
  const group = placementObjects.get(selectedPlacementId);
  if (!group) {
    selectionBox.visible = false;
    return;
  }
  selectionBox.setFromObject(group);
  selectionBox.visible = true;
}

function pointerRay(event) {
  if (!camera) return null;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const pointer = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(pointer, camera);
  return raycaster;
}

function pickPlacement(event) {
  const raycaster = pointerRay(event);
  if (!raycaster) return;
  const hit = raycaster.intersectObjects([...placementObjects.values()], true)[0];
  if (!hit) return;
  let node = hit.object;
  while (node && !node.userData.placementId) node = node.parent;
  if (node?.userData.placementId) selectPlacement(node.userData.placementId);
}

/**
 * Store bytes once and reference them by content hash. Re-importing the same
 * model therefore produces the same asset id and adds no duplicate entry, and
 * every world that references the id keeps the binary alive through the
 * existing reference-aware pruning.
 */
async function registerAsset({ bytes, name, kind = 'glb' } = {}) {
  if (!bytes?.byteLength) {
    fail('The asset has no bytes.');
    return null;
  }
  if (bytes.length < 12 || new TextDecoder().decode(bytes.subarray(0, 4)) !== 'glTF') {
    fail('The selected model is not a GLB (glTF binary).');
    return null;
  }
  const entry = assetEntryForBytes(bytes, { name, kind });
  const saved = await store.saveAsset({ id: entry.id, name: entry.name, kind: entry.kind, bytes, hash: entry.hash });
  if (!saved.ok) {
    fail(saved.error);
    return null;
  }
  const added = addAssetReference(world, entry);
  if (!added.ok) {
    fail(added.errors[0]);
    return null;
  }
  world = normalizeWorldDocument(added.world, { now: Date.now() });
  afterPlacementChange();
  setStatus(added.added ? `ASSET IMPORTED · ${entry.name}` : `ASSET ALREADY IN PALETTE · ${entry.name}`);
  return entry;
}

async function importAsset(file) {
  if (!file) return;
  if (!/\.glb$/i.test(file.name)) {
    fail('Choose a .glb file for a placement asset.');
    return;
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  await registerAsset({ bytes, name: file.name, kind: 'glb' });
}

/** Handoff from Asset Lab: its saved placed GLB becomes a palette asset. */
async function importAssetLabBundle() {
  const bundle = readBundle(localStorage, ASSET_LAB_KEY);
  if (!bundle) {
    fail('No Asset Lab bundle is saved for this project. Use PLACE IN WORLD in Asset Lab first.');
    return;
  }
  const main = bundleMainBytes(bundle);
  if (!main) {
    fail('The saved Asset Lab bundle has no readable model file.');
    return;
  }
  await registerAsset({ bytes: main.bytes, name: main.name || bundle.name || 'Asset Lab model', kind: 'glb' });
}

/* ------------------------------------------------------------------ sculpt */

function brushSettings() {
  return {
    brush: document.getElementById('sculpt-brush').value,
    radius: Number(document.getElementById('sculpt-radius').value),
    strength: Number(document.getElementById('sculpt-strength').value),
  };
}

function terrainHit(event) {
  if (!terrain) return null;
  const raycaster = pointerRay(event);
  if (!raycaster) return null;
  const hit = raycaster.intersectObject(terrain.mesh, false)[0];
  return hit ? { x: hit.point.x, z: hit.point.z } : null;
}

function startSculpt(event) {
  const point = terrainHit(event);
  if (!point) return false;
  const settings = brushSettings();
  const result = addSculptStroke(world, { ...settings, dabs: [point] });
  if (!result.ok) {
    fail(result.errors[0]);
    return false;
  }
  sculptDraft = {
    pointerId: event.pointerId,
    dabs: [point],
    last: point,
    settings,
    stroke: result.stroke,
    preview: result.world,
  };
  // Preview the stroke without committing it: the document only changes on
  // pointer up, so an interrupted drag leaves nothing behind.
  rebuildTerrain({ source: result.world });
  setStatus(`SCULPT · ${settings.brush.toUpperCase()}`);
  return true;
}

function extendSculpt(event) {
  if (!sculptDraft || event.pointerId !== sculptDraft.pointerId) return;
  const point = terrainHit(event);
  if (!point) return;
  const spacing = Math.max(0.5, sculptDraft.settings.radius * 0.25);
  if (Math.hypot(point.x - sculptDraft.last.x, point.z - sculptDraft.last.z) < spacing) return;
  const dabs = [...sculptDraft.dabs, point];
  const result = addSculptStroke(world, { ...sculptDraft.settings, dabs, id: sculptDraft.stroke.id });
  if (!result.ok) return;
  sculptDraft = { ...sculptDraft, dabs, last: point, preview: result.world };
  rebuildTerrain({ source: result.world });
}

function finishSculpt({ commit = true } = {}) {
  if (!sculptDraft) return;
  const draft = sculptDraft;
  sculptDraft = null;
  if (commit && draft.preview) {
    world = draft.preview;
    rebuildTerrain();
    updateSculptControls();
    setSaveState('UNSAVED');
    setStatus(`SCULPTED · ${draft.stroke.brush.toUpperCase()}`);
    return;
  }
  rebuildTerrain();
  setStatus('READY');
}

function undoSculptAction() {
  const result = undoSculptStroke(world);
  if (!result.ok) {
    setStatus('NOTHING TO UNDO');
    return;
  }
  world = result.world;
  rebuildTerrain();
  updateSculptControls();
  setSaveState('UNSAVED');
  setStatus(`SCULPT UNDONE · ${result.stroke.brush.toUpperCase()}`);
}

function clearSculptAction() {
  const result = clearSculptStrokes(world);
  if (!result.ok) {
    fail(result.errors[0]);
    return;
  }
  if (!result.removed) {
    setStatus('NO SCULPT TO CLEAR');
    return;
  }
  world = result.world;
  rebuildTerrain();
  updateSculptControls();
  setSaveState('UNSAVED');
  setStatus(`SCULPT CLEARED · ${result.removed} STROKE${result.removed === 1 ? '' : 'S'}`);
}

function toggleSculptMode() {
  sculptState.enabled = !sculptState.enabled;
  const button = document.getElementById('sculpt-mode');
  button.setAttribute('aria-pressed', String(sculptState.enabled));
  button.textContent = sculptState.enabled ? 'SCULPT ON' : 'SCULPT OFF';
  document.body.classList.toggle('sculpting', sculptState.enabled);
  setStatus(sculptState.enabled ? 'SCULPT MODE · DRAG THE TERRAIN' : 'READY');
}

function syncControls() {
  document.getElementById('world-name').value = world.name;
  document.getElementById('world-seed').value = String(world.seed);
  document.getElementById('terrain-preset').value = world.terrain.preset;
  document.getElementById('terrain-size').value = String(world.terrain.size);
  document.getElementById('terrain-segments').value = String(world.terrain.segments);
  document.getElementById('terrain-height').value = String(world.terrain.height);
  document.getElementById('terrain-size-value').textContent = String(world.terrain.size);
  document.getElementById('terrain-segments-value').textContent = String(world.terrain.segments);
  document.getElementById('terrain-height-value').textContent = String(world.terrain.height);
  document.getElementById('player-x').value = String(world.player.x);
  document.getElementById('player-z').value = String(world.player.z);
  updateSculptControls();
}

function applyWorld(next, { saved = false, frame = false } = {}) {
  const value = normalizeWorldDocument(next, { now: Date.now() });
  const validation = validateWorldDocument(value);
  if (!validation.ok) {
    fail(validation.errors[0]);
    return false;
  }
  world = value;
  syncControls();
  rebuildTerrain({ frame });
  selectedPlacementId = null;
  highlightSelection();
  renderPalette();
  renderPlacementList();
  updateInspector();
  setSaveState(saved ? 'SAVED' : 'UNSAVED');
  setStatus(saved ? 'LOADED' : 'READY');
  return true;
}

function readTerrainControls() {
  return normalizeWorldDocument({
    ...world,
    name: document.getElementById('world-name').value,
    seed: Number(document.getElementById('world-seed').value),
    terrain: {
      ...world.terrain,
      preset: document.getElementById('terrain-preset').value,
      size: Number(document.getElementById('terrain-size').value),
      segments: Number(document.getElementById('terrain-segments').value),
      height: Number(document.getElementById('terrain-height').value),
    },
    player: {
      ...world.player,
      x: Number(document.getElementById('player-x').value),
      z: Number(document.getElementById('player-z').value),
    },
  }, { now: Date.now() });
}

function applyControls({ rebuild = true } = {}) {
  world = readTerrainControls();
  syncControls();
  if (rebuild) rebuildTerrain();
  else updateMarker();
  setSaveState('UNSAVED');
  setStatus('READY');
}

function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

async function saveWorld() {
  setStatus('SAVING…');
  const result = await store.save(world);
  if (!result.ok) {
    fail(result.error);
    return;
  }
  world = result.document;
  syncControls();
  setSaveState('SAVED');
  setStatus(`SAVED · ${result.backend}`);
  // Advisory only: a declined permission must not delay or fail the save.
  requestPersistenceAfterSave();
}

async function loadWorld() {
  setStatus('LOADING…');
  const result = await store.load();
  if (!result.ok) {
    fail(result.error);
    return;
  }
  if (!result.document) {
    setStatus('NO SAVED WORLD');
    return;
  }
  applyWorld(result.document, { saved: true, frame: true });
  setStatus(`LOADED · ${result.backend}`);
}

async function deleteWorld() {
  await store.remove();
  setSaveState('UNSAVED');
  setStatus('DELETED');
}

function newWorld() {
  const next = createWorldDocument({
    name: `__PROJECT_NAME__ World`,
    seed: Math.floor(Math.random() * 0xffffffff),
  }, { now: Date.now() });
  applyWorld(next, { frame: true });
}

function initControls() {
  const preset = document.getElementById('terrain-preset');
  for (const [id, value] of Object.entries(TERRAIN_PRESETS)) {
    preset.append(new Option(value.label, id));
  }
  document.getElementById('new-world').addEventListener('click', newWorld);
  document.getElementById('save-world').addEventListener('click', saveWorld);
  document.getElementById('load-world').addEventListener('click', loadWorld);
  document.getElementById('export-world').addEventListener('click', () => {
    download(store.exportJson(world), `${PROJECT_SLUG}-world.json`);
    setSaveState('EXPORTED');
  });
  document.getElementById('import-button').addEventListener('click', () => document.getElementById('import-world').click());
  document.getElementById('import-world').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const result = store.importJson(await file.text());
    event.target.value = '';
    if (!result.ok) {
      fail(result.error);
      return;
    }
    applyWorld(result.document, { frame: true });
    setStatus('IMPORTED');
  });

  for (const id of ['world-name', 'world-seed', 'terrain-preset', 'terrain-size', 'terrain-segments', 'terrain-height']) {
    document.getElementById(id).addEventListener('input', () => applyControls({ rebuild: id !== 'world-name' }));
  }
  for (const id of ['player-x', 'player-z']) {
    document.getElementById(id).addEventListener('input', () => applyControls({ rebuild: false }));
  }

  document.getElementById('import-asset-button').addEventListener('click', () => document.getElementById('import-asset').click());
  document.getElementById('import-asset').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    await importAsset(file);
  });
  document.getElementById('asset-lab-import').addEventListener('click', importAssetLabBundle);
  document.getElementById('sculpt-mode').addEventListener('click', toggleSculptMode);
  document.getElementById('undo-sculpt').addEventListener('click', undoSculptAction);
  document.getElementById('clear-sculpt').addEventListener('click', clearSculptAction);
  document.getElementById('sculpt-radius').addEventListener('input', (event) => {
    document.getElementById('sculpt-radius-value').textContent = String(Number(event.target.value));
  });
  document.getElementById('sculpt-strength').addEventListener('input', (event) => {
    document.getElementById('sculpt-strength-value').textContent = Number(event.target.value).toFixed(2);
  });
  for (const id of ['placement-x', 'placement-z']) {
    document.getElementById(id).addEventListener('change', () => {
      const x = Number(document.getElementById('placement-x').value);
      const z = Number(document.getElementById('placement-z').value);
      editSelected((current, placementId) => movePlacement(current, placementId, { x, z }));
    });
  }
  document.getElementById('placement-y').addEventListener('change', () => {
    const y = Number(document.getElementById('placement-y').value);
    editSelected((current, placementId) => movePlacement(current, placementId, { y }, { snap: false }));
  });
  document.getElementById('placement-rotation').addEventListener('input', () => {
    const degrees = Number(document.getElementById('placement-rotation').value);
    document.getElementById('placement-rotation-value').textContent = `${degrees}°`;
    editSelected((current, placementId) => rotatePlacement(current, placementId, (degrees * Math.PI) / 180));
  });
  document.getElementById('placement-scale').addEventListener('input', () => {
    const scale = Number(document.getElementById('placement-scale').value);
    document.getElementById('placement-scale-value').textContent = scale.toFixed(2);
    editSelected((current, placementId) => scalePlacement(current, placementId, scale));
  });
  document.getElementById('duplicate-placement').addEventListener('click', duplicateSelected);
  document.getElementById('delete-placement').addEventListener('click', deleteSelected);
}

function pointerDown(event) {
  if (sculptState.enabled && event.button === 0 && startSculpt(event)) {
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is an enhancement; sculpting still works without it.
    }
    return;
  }
  orbit.dragging = true;
  orbit.moved = 0;
  orbit.x = event.clientX;
  orbit.y = event.clientY;
  canvas.setPointerCapture(event.pointerId);
}
function pointerMove(event) {
  if (sculptDraft) {
    extendSculpt(event);
    return;
  }
  if (!orbit.dragging) return;
  orbit.moved += Math.abs(event.clientX - orbit.x) + Math.abs(event.clientY - orbit.y);
  orbit.theta -= (event.clientX - orbit.x) * 0.006;
  orbit.phi = Math.max(-1.2, Math.min(1.25, orbit.phi + (event.clientY - orbit.y) * 0.005));
  orbit.x = event.clientX;
  orbit.y = event.clientY;
  updateCamera();
}
function pointerUp(event) {
  if (sculptDraft) {
    finishSculpt({ commit: true });
    return;
  }
  const clicked = orbit.dragging && orbit.moved < 4;
  orbit.dragging = false;
  if (clicked) pickPlacement(event);
}
function pointerCancel() {
  if (sculptDraft) {
    finishSculpt({ commit: false });
    return;
  }
  orbit.dragging = false;
}

function loop(now) {
  const delta = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (marker) {
    marker.rotation.y += delta * 0.35;
    marker.children[0].material.opacity = 0.55 + Math.sin(now * 0.002) * 0.2;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

async function start() {
  if (!gl) {
    document.body.classList.add('webgl-unavailable');
    fail('WebGL is unavailable. World Lab needs a real WebGL context.');
    return;
  }
  setupScene();
  initControls();
  applyWorld(world, { frame: true });
  resize();
  window.addEventListener('resize', resize);
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerCancel);
  window.addEventListener('keydown', (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return;
    if (!world.terrain.sculpt.strokes.length) return;
    event.preventDefault();
    undoSculptAction();
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    orbit.radius = Math.max(16, Math.min(400, orbit.radius * (1 + Math.sign(event.deltaY) * 0.08)));
    updateCamera();
  }, { passive: false });
  requestAnimationFrame(loop);

  const saved = await store.load();
  if (saved.ok && saved.document) applyWorld(saved.document, { saved: true, frame: true });
  else if (!saved.ok) fail(saved.error);
  else setStatus('READY · no saved world');

  window.__TGG_WORLD_LAB__ = {
    getDocument: () => world,
    getState: () => {
      const spawn = spawnPoint(world);
      const usage = new Map(assetUsage(world).map((entry) => [entry.assetId, entry]));
      return {
        ...worldDocumentSummary(world),
        saveState,
        storage: { ...storageState },
        spawn: spawn.ok
          ? { x: spawn.spawn.x, y: Number(spawn.spawn.y.toFixed(4)), z: spawn.spawn.z, yaw: spawn.spawn.yaw, slopeDegrees: Number(spawn.spawn.slopeDegrees.toFixed(2)) }
          : { errors: spawn.errors },
        selected: selectedPlacementId,
        assets: world.assets.map((asset) => ({
          id: asset.id,
          name: asset.name,
          kind: asset.kind,
          hash: asset.hash,
          byteLength: asset.byteLength,
          placements: usage.get(asset.id)?.placements || 0,
        })),
        sculpt: {
          enabled: sculptState.enabled,
          strokes: world.terrain.sculpt.strokes.length,
          dabs: world.terrain.sculpt.strokes.reduce((total, stroke) => total + stroke.dabs.length, 0),
        },
        placements: world.placements.map((placement) => ({
          id: placement.id,
          name: placement.name,
          assetId: placement.assetId,
          x: placement.x,
          y: placement.y,
          z: placement.z,
          rotationY: placement.rotationY,
          scale: placement.scale,
        })),
        ...(terrain ? { stats: { vertices: terrain.grid.vertices, triangles: terrain.grid.triangles, size: terrain.grid.size, segments: terrain.grid.segments } } : {}),
      };
    },
    save: saveWorld,
    load: loadWorld,
    delete: deleteWorld,
    sampleTerrain: (x, z) => {
      const surface = sampleTerrainSurface(world, x, z);
      return { x: surface.x, y: Number(surface.y.toFixed(4)), z: surface.z, slopeDegrees: Number(surface.slope.degrees.toFixed(3)) };
    },
    sculpt: (stroke) => {
      const result = addSculptStroke(world, stroke);
      if (!result.ok) {
        fail(result.errors[0]);
        return result;
      }
      world = result.world;
      rebuildTerrain();
      updateSculptControls();
      setSaveState('UNSAVED');
      setStatus(`SCULPTED · ${result.stroke.brush.toUpperCase()}`);
      return { ok: true, stroke: result.stroke };
    },
    undoSculpt: undoSculptAction,
    importAssetLab: importAssetLabBundle,
    setDocument: (next) => applyWorld(next, { frame: true }),
  };
}

start();
