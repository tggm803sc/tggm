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
const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0x444444 }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const vehicleSelect = document.getElementById('vehicle');
for (const id of listProfiles()) {
  const opt = document.createElement('option');
  opt.value = id; opt.textContent = id;
  vehicleSelect.appendChild(opt);
}

let current = null;
function disposeCurrent() {
  if (!current) return;
  current.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
  scene.remove(current);
  current = null;
}

function loadVehicle(id) {
  disposeCurrent();
  current = buildVehicleMesh(id);
  // tag paint surfaces
  current.traverse((c) => { if (c.isMesh && c.material?.color && !['wheel','windshield','steering'].includes(c.name)) c.userData.paintable = true; });
  scene.add(current);
  const b = meshBounds(current);
  document.getElementById('stats').textContent = `dims: ${b.x.toFixed(2)} x ${b.y.toFixed(2)} x ${b.z.toFixed(2)}`;
  // collision box
  const box = new THREE.Box3().setFromObject(current);
  const helper = new THREE.Box3Helper(box, 0xff0000);
  helper.name = 'collision-helper';
  // remove old helper
  const old = scene.getObjectByName('collision-helper');
  if (old) scene.remove(old);
  scene.add(helper);
}

vehicleSelect.addEventListener('change', (e) => loadVehicle(e.target.value));
document.getElementById('paint').addEventListener('change', (e) => {
  const color = parseInt(e.target.value, 16);
  current?.traverse((c) => { if (c.isMesh && c.userData.paintable) c.material.color.set(color); });
});
document.getElementById('reset').addEventListener('click', () => { controls.reset(); });
document.getElementById('export').addEventListener('click', () => {
  const exporter = new GLTFExporter();
  exporter.parse(current, (gltf) => {
    const blob = new Blob([JSON.stringify(gltf)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = (current?.userData?.id || 'vehicle') + '.gltf';
    a.click();
  }, (err) => { console.error(err); }, { binary: false });
});
document.getElementById('lighting').addEventListener('change', (e) => {
  const mode = e.target.value;
  light.intensity = mode === 'night' ? 0.3 : mode === 'showroom' ? 1.4 : 1.0;
  scene.background = new THREE.Color(mode === 'night' ? 0x050510 : 0x222233);
});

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
