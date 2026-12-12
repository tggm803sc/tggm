/**
 * Cabin inspection page (development aid, not shipped in the game bundle).
 *
 * `cabin-preview.html?body=coupe` builds that class's cabin through the same
 * code path the vehicle uses and renders it without the shell, so the interior
 * can be photographed and checked on its own. Everything it shows is the real
 * cabin: same seats, dash, wheel, headliner and glasshouse volume.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildClassCabin, cabinSpecFor } from './class-cabin.js';
import { vehicleConfig } from './vehicle-config.js';

const VOLUMES = {
  coupe: { floorY: 0.3, beltY: 0.78, roofY: 1.3, screenZ: 1.0, cabinBackZ: -0.9 },
  muscle: { floorY: 0.32, beltY: 0.84, roofY: 1.38, screenZ: 1.05, cabinBackZ: -1.1, rearSeatZ: -0.72 },
};

const params = new URLSearchParams(location.search);
const bodyId = VOLUMES[params.get('body')] ? params.get('body') : 'coupe';
const view = params.get('view') || 'driver';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#05070a');
scene.environment = (() => {
  const faces = [];
  for (let index = 0; index < 6; index += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 32);
    gradient.addColorStop(0, '#0d1a26');
    gradient.addColorStop(0.5, '#22384a');
    gradient.addColorStop(0.62, '#e8a56a');
    gradient.addColorStop(1, '#05070a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
    faces.push(canvas);
  }
  const cube = new THREE.CubeTexture(faces);
  cube.colorSpace = THREE.SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
})();

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.02, 40);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const config = vehicleConfig(bodyId === 'coupe' ? 'sports-coupe' : 'muscle-car');
const spec = cabinSpecFor(config, bodyId, VOLUMES[bodyId]);
const cabin = buildClassCabin(spec);
scene.add(cabin.group);

// A floor and a soft roof shadow so the cabin reads as a cabin, not a floating
// pile of parts.
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(6, 6),
  new THREE.MeshStandardMaterial({ color: '#0a0d11', roughness: 0.95 }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = spec.floorY - 0.03;
scene.add(floor);

scene.add(new THREE.HemisphereLight('#8fb6d8', '#0b0f14', 0.55));
const key = new THREE.DirectionalLight('#ffe6c8', 2.1);
key.position.set(2.4, 3.4, 2.2);
scene.add(key);
const fill = new THREE.DirectionalLight('#9dc4ff', 0.9);
fill.position.set(-3, 2.2, -2);
scene.add(fill);

const views = {
  driver: { position: new THREE.Vector3(spec.seatX + 0.02, spec.beltY + 0.3, spec.seatZ - 0.06), target: new THREE.Vector3(spec.seatX - 0.12, spec.beltY + 0.02, spec.screenZ) },
  dash: { position: new THREE.Vector3(0.32, spec.beltY + 0.52, spec.seatZ - 0.5), target: new THREE.Vector3(0, spec.beltY + 0.02, spec.screenZ - 0.15) },
  rear: { position: new THREE.Vector3(0.05, spec.headlinerY - 0.2, spec.cabinBackZ + 0.35), target: new THREE.Vector3(0, spec.beltY, spec.screenZ) },
  side: { position: new THREE.Vector3(spec.width * 1.1, spec.headlinerY - 0.15, 0.1), target: new THREE.Vector3(0, spec.beltY, 0.05) },
};
const chosen = views[view] || views.driver;
camera.position.copy(chosen.position);
controls.target.copy(chosen.target);
controls.update();

document.getElementById('body-label').textContent = bodyId;
document.getElementById('spec-label').textContent = `${spec.seats} seats · roof ${spec.roofY.toFixed(2)} m · screen ${spec.screenZ.toFixed(2)} m`;

window.__CABIN_PREVIEW__ = { scene, camera, cabin, spec, renderer };

function frame() {
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
