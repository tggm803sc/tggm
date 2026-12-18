/**
 * Real precipitation for the viewport: rain/snow particles that follow the
 * camera and are intentionally kept out of the scene graph used for GLB
 * export. Weather state is saved with the environment preset.
 */
import * as THREE from 'three';
import { view } from '../core/scene.js';
import { emit } from '../core/state.js';

export const WEATHER_TYPES = [
  { id: 'clear', label: 'Clear' },
  { id: 'rain', label: 'Rain' },
  { id: 'snow', label: 'Snow' },
];

export const weatherState = { type: 'clear', intensity: 0.6 };

let group = null;
let points = null;
let material = null;
let positions = null;
let velocities = null;

function ensureGroup() {
  if (group || !view.scene) return group;
  group = new THREE.Group();
  group.name = 'Weather';
  group.userData.helper = true;
  group.frustumCulled = false;
  view.scene.add(group);
  return group;
}

function build(count, size, color) {
  ensureGroup();
  if (points) {
    group.remove(points);
    points.geometry.dispose();
    material.dispose();
    points = null;
  }
  positions = new Float32Array(count * 3);
  velocities = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 34;
    positions[i * 3 + 1] = Math.random() * 22;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 34;
    velocities[i] = 0.7 + Math.random() * 0.6;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  material = new THREE.PointsMaterial({
    color,
    size: weatherState.type === 'snow' ? 0.16 : 0.055,
    transparent: true,
    opacity: weatherState.type === 'snow' ? 0.82 : 0.55,
    depthWrite: false,
    sizeAttenuation: true,
  });
  points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.userData.helper = true;
  group.add(points);
}

export function applyWeather(config = {}, { silent = false } = {}) {
  const type = WEATHER_TYPES.some((item) => item.id === config.type) ? config.type : 'clear';
  weatherState.type = type;
  weatherState.intensity = Math.max(0.1, Math.min(1, Number(config.intensity) || 0.6));
  if (!view.scene) return { ...weatherState };
  if (type === 'clear') {
    if (group) group.visible = false;
  } else {
    build(type === 'snow' ? 1400 : 1800, 1, type === 'snow' ? '#e8f2ff' : '#9fc9e8');
    group.visible = true;
    if (material) material.opacity *= weatherState.intensity;
  }
  if (!silent) emit('weather:changed', { ...weatherState });
  return { ...weatherState };
}

export function tickWeather(delta) {
  if (!points || !group?.visible) return;
  const camera = view.camera;
  if (!camera) return;
  const snow = weatherState.type === 'snow';
  const fall = snow ? 2.2 : 17;
  const drift = snow ? 0.6 : 0.15;
  for (let i = 0; i < positions.length / 3; i += 1) {
    const speed = velocities[i] * weatherState.intensity;
    positions[i * 3 + 1] -= fall * speed * delta;
    positions[i * 3] += Math.sin(positions[i * 3 + 1] * 0.5 + i) * drift * delta;
    if (positions[i * 3 + 1] < 0) positions[i * 3 + 1] = 22;
  }
  points.geometry.attributes.position.needsUpdate = true;
  group.position.set(camera.position.x, 0, camera.position.z);
}
