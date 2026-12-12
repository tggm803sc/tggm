/**
 * Vehicle body inspection page (development aid, not in the game bundle).
 *
 * `body-preview.html?body=coupe&view=front` builds the real class body through
 * the same builder the factory uses and renders it with the wheels, lamps and
 * interior, so the exterior can be judged on its own before a class is
 * activated in the collection.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeCoupe, makeMuscle, makeSuv, makePickup } from './vehicle-bodies.js';
import { vehicleConfig } from './vehicle-config.js';

const BUILDERS = { coupe: makeCoupe, muscle: makeMuscle, suv: makeSuv, pickup: makePickup };
const IDS = { coupe: 'sports-coupe', muscle: 'muscle-car', suv: 'suv', pickup: 'pickup' };

const params = new URLSearchParams(location.search);
const bodyId = BUILDERS[params.get('body')] ? params.get('body') : 'coupe';
const view = params.get('view') || 'front';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#070a0e');

const env = (() => {
  const faces = [];
  for (let index = 0; index < 6; index += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 64);
    gradient.addColorStop(0, '#16222e');
    gradient.addColorStop(0.5, '#3a556b');
    gradient.addColorStop(0.64, '#e8b47a');
    gradient.addColorStop(1, '#06080c');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    faces.push(canvas);
  }
  const cube = new THREE.CubeTexture(faces);
  cube.colorSpace = THREE.SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
})();
scene.environment = env;

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.05, 120);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const config = vehicleConfig(IDS[bodyId]);
const vehicle = BUILDERS[bodyId](config);
const s = config.meshScale || { x: 1, y: 1, z: 1 };
vehicle.scale.set(s.x, s.y, s.z);
vehicle.position.y = 0;
scene.add(vehicle);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshStandardMaterial({ color: '#0d1116', roughness: 0.9, metalness: 0.05 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

scene.add(new THREE.HemisphereLight('#9cc0dd', '#0a0d11', 0.7));
const key = new THREE.DirectionalLight('#fff0d8', 3.1);
key.position.set(4.5, 6.5, 4.2);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -8;
key.shadow.camera.right = 8;
key.shadow.camera.top = 8;
key.shadow.camera.bottom = -8;
scene.add(key);
const rim = new THREE.DirectionalLight('#8fb8ff', 1.4);
rim.position.set(-5, 3.5, -5);
scene.add(rim);

// Bounds from geometry only: the headlight target is an empty Object3D 12 m
// down the road, and including it reported the coupe as 7.7 m long.
vehicle.updateMatrixWorld(true);
const box = new THREE.Box3();
vehicle.traverse((node) => {
  if (!node.isMesh || !node.geometry) return;
  // Ground decals belong to the road, not the car.
  if (node.name === 'brake-spill' || node.name === 'vehicle-contact-shadow') return;
  node.geometry.computeBoundingBox();
  box.union(node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld));
});
const size = new THREE.Vector3();
box.getSize(size);
const centre = new THREE.Vector3();
box.getCenter(centre);

const views = {
  front: new THREE.Vector3(4.6, 2.1, 6.2),
  rear: new THREE.Vector3(-4.4, 2.2, -6.4),
  side: new THREE.Vector3(7.4, 1.9, 0.2),
  top: new THREE.Vector3(2.6, 6.6, 3.4),
  inside: new THREE.Vector3(-config.driverSeat.x * s.x, 1.1, 0.1),
};
const offset = views[view] || views.front;
camera.position.set(centre.x + offset.x, centre.y + offset.y, centre.z + offset.z);
controls.target.copy(centre).setY(centre.y - 0.1);
controls.update();

document.getElementById('body-label').textContent = `${bodyId} · ${view}`;
document.getElementById('spec-label').textContent = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`;

window.__BODY_PREVIEW__ = { scene, camera, vehicle, box, renderer, stats: vehicle.userData };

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
