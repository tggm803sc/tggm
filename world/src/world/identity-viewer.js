/**
 * Acceptance viewer for the player identity asset.
 *
 * Loads the exact file the player uses, then renders front, side and
 * three-quarter views from one scene so the three images are the same asset,
 * not three different figures. The metadata strip prints the licence, rig and
 * the honest gaps; if the file cannot be loaded the page says so instead of
 * substituting the procedural body.
 *
 * `?asset=male-suit` inspects a candidate from the authored catalogue without
 * changing the player. The default is the identity selected by
 * player-identity.js.
 */
import * as THREE from 'three';
import { loadAuthoredCharacter, createAuthoredFigure } from './game/characters.js';
import {
  PLAYER_IDENTITY,
  createPlayerIdentityFigure,
  loadPlayerIdentity,
} from './game/player-identity.js';

const params = new URLSearchParams(window.location.search);
const requested = params.get('asset');

const ANGLES = [
  { id: 'front', label: 'Front', yaw: 0 },
  { id: 'side', label: 'Side', yaw: Math.PI / 2 },
  { id: 'three-quarter', label: 'Three-quarter', yaw: Math.PI / 4 },
];

const status = document.getElementById('status');
const meta = document.getElementById('meta');
const views = document.getElementById('views');

function addMeta(label, value) {
  const span = document.createElement('span');
  const text = typeof value === 'object' && value
    ? `${value.joints ?? '?'} joints · ${value.clips ?? '?'} clips · ${value.root ?? ''}`
    : String(value);
  span.innerHTML = `<b>${label}</b> ${text}`;
  meta.appendChild(span);
}

const scene = new THREE.Scene();
scene.background = new THREE.Color('#10151d');

const hemi = new THREE.HemisphereLight('#dfe9ff', '#2a241c', 2.1);
scene.add(hemi);
const key = new THREE.DirectionalLight('#fff1dd', 2.6);
key.position.set(2.6, 4.2, 3.8);
scene.add(key);
const rim = new THREE.DirectionalLight('#7cf6c9', 1.4);
rim.position.set(-3, 2.6, -3.4);
scene.add(rim);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 8),
  new THREE.MeshStandardMaterial({ color: '#151b24', roughness: 0.94 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const renderers = [];

function makeView(angle) {
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  const caption = document.createElement('figcaption');
  caption.innerHTML = `<b>${angle.label}</b> · ${Math.round((angle.yaw * 180) / Math.PI)}° around the same asset`;
  figure.append(canvas, caption);
  views.appendChild(figure);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(26, 3 / 4, 0.1, 40);
  renderers.push({ renderer, camera, angle, canvas });
}

ANGLES.forEach(makeView);
window.__identityRenderers = renderers;

function layout() {
  renderers.forEach(({ renderer, camera, canvas }) => {
    const width = canvas.clientWidth || 360;
    const height = canvas.clientHeight || 480;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });
}

window.addEventListener('resize', layout);
layout();

const clock = new THREE.Clock();
let figure = null;
let focus = null;

function renderAll() {
  if (!focus) return;
  renderers.forEach(({ renderer, camera, angle }) => {
    const distance = focus.radius * 2.5;
    camera.fov = 30;
    camera.updateProjectionMatrix();
    camera.position.set(
      Math.sin(angle.yaw) * distance,
      focus.y + focus.size.y * 0.02,
      Math.cos(angle.yaw) * distance,
    );
    camera.lookAt(focus.center.x, focus.y, focus.center.z);
    renderer.render(scene, camera);
  });
}

function animate() {
  const delta = Math.min(clock.getDelta(), 0.05);
  figure?.mixer?.update(delta);
  if (!document.hidden) renderAll();
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

async function main() {
  let entry;
  let resource;
  if (requested) {
    resource = await loadAuthoredCharacter(requested);
    entry = resource.entry;
    figure = createAuthoredFigure({ resource, role: 'idle' });
  } else {
    resource = await loadPlayerIdentity();
    entry = PLAYER_IDENTITY;
    figure = createPlayerIdentityFigure({ resource, role: 'idle' });
  }

  addMeta('Asset', entry.label);
  addMeta('Licence', entry.license);
  addMeta('Rig', entry.rig);
  addMeta('Clips', `${resource.clipNames().length} loaded`);
  if (!requested) {
    addMeta('Source', 'Grab3D (grab3d.com)');
    addMeta('Origin', 'AI-assisted base mesh');
  }

  scene.add(figure.lod);
  scene.updateMatrixWorld(true);
  window.__identityScene = scene;
  window.__identityFigure = figure;

  const box = new THREE.Box3().setFromObject(figure.lod);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  focus = { size, center, y: center.y, radius: Math.max(size.y, 0.6) };
  renderAll();

  status.textContent = `Loaded ${entry.label} — ${size.y.toFixed(2)} m, ${renderers.length} angles.`;
  window.__identityEvidence = {
    asset: entry.id,
    label: entry.label,
    license: entry.license,
    angles: ANGLES.map((angle) => angle.id),
    heightMetres: Number(size.y.toFixed(3)),
    clips: resource.clipNames(),
    gaps: entry.gaps || [],
    loaded: true,
  };
}

main().catch((error) => {
  status.classList.add('error');
  status.textContent = `Could not load ${requested || PLAYER_IDENTITY.label}: ${error.message}`;
  window.__identityEvidence = { asset: requested || PLAYER_IDENTITY.id, loaded: false, error: error.message };
});
