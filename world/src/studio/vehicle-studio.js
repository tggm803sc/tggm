import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildVehicleMesh, meshBounds } from '../world/game/vehicle-builder.js';
import { listProfiles } from '../world/game/vehicle-geometry.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

const canvas = document.getElementById('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x222233);
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(6, 4, 6);
const controls = new OrbitControls(camera, renderer.domElement);
const light = new THREE.DirectionalLight(0xffffff, 1);
light.position.set(5, 10, 5);
scene.add(light);
scene.add(new THREE.AmbientLight(0xffffff, 0.4));

const vehicleSelect = document.getElementById('vehicle');
for (const id of listProfiles()) {
  const opt = document.createElement('option');
  opt.value = id; opt.textContent = id;
  vehicleSelect.appendChild(opt);
}

let current = null;
function loadVehicle(id) {
  if (current) scene.remove(current);
  current = buildVehicleMesh(id);
  scene.add(current);
  const b = meshBounds(current);
  document.getElementById('stats').textContent = `dims: ${b.x.toFixed(2)} x ${b.y.toFixed(2)} x ${b.z.toFixed(2)}`;
}

vehicleSelect.addEventListener('change', (e) => loadVehicle(e.target.value));
document.getElementById('paint').addEventListener('change', (e) => {
  const color = parseInt(e.target.value, 16);
  current?.traverse((c) => { if (c.isMesh && c.material?.color) c.material.color.set(color); });
});
document.getElementById('reset').addEventListener('click', () => { controls.reset(); });

loadVehicle(listProfiles()[0]);

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
