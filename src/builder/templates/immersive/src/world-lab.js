import * as THREE from '../vendor/three.module.js';
import {
  TERRAIN_PRESETS,
  createWorldDocument,
  normalizeWorldDocument,
  validateWorldDocument,
  worldDocumentSummary,
} from './world-document.js';
import { createTerrainMesh, disposeTerrainMesh } from './terrain-mesh.js';
import { spawnPoint } from './terrain.js';
import { createWorldStore } from './world-store.js';

const PROJECT_SLUG = '__PROJECT_SLUG__';
const store = createWorldStore({ slug: PROJECT_SLUG });
const canvas = document.getElementById('world-canvas');
const statusEl = document.getElementById('world-status');
const errorEl = document.getElementById('world-error');
const saveStateEl = document.getElementById('world-save-state');
const statsEl = document.getElementById('world-stats');
const boundsEl = document.getElementById('world-bounds');

let world = createWorldDocument({
  name: '__PROJECT_NAME__ World',
  seed: 7,
}, { now: Date.now() });
let terrain = null;
let saveState = 'UNSAVED';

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

function rebuildTerrain({ frame = false } = {}) {
  if (terrain) {
    disposeTerrainMesh(terrain.mesh);
    terrain = null;
  }
  terrain = createTerrainMesh(terrainInput());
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
}

function pointerDown(event) {
  orbit.dragging = true;
  orbit.x = event.clientX;
  orbit.y = event.clientY;
  canvas.setPointerCapture(event.pointerId);
}
function pointerMove(event) {
  if (!orbit.dragging) return;
  orbit.theta -= (event.clientX - orbit.x) * 0.006;
  orbit.phi = Math.max(-1.2, Math.min(1.25, orbit.phi + (event.clientY - orbit.y) * 0.005));
  orbit.x = event.clientX;
  orbit.y = event.clientY;
  updateCamera();
}
function pointerUp() {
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
  canvas.addEventListener('pointercancel', pointerUp);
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
      return {
        ...worldDocumentSummary(world),
        saveState,
        spawn: spawn.ok
          ? { x: spawn.spawn.x, y: Number(spawn.spawn.y.toFixed(4)), z: spawn.spawn.z, yaw: spawn.spawn.yaw, slopeDegrees: Number(spawn.spawn.slopeDegrees.toFixed(2)) }
          : { errors: spawn.errors },
        ...(terrain ? { stats: { vertices: terrain.grid.vertices, triangles: terrain.grid.triangles, size: terrain.grid.size, segments: terrain.grid.segments } } : {}),
      };
    },
    save: saveWorld,
    load: loadWorld,
    delete: deleteWorld,
    setDocument: (next) => applyWorld(next, { frame: true }),
  };
}

start();
