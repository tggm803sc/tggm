// Native ES-module atmosphere layer for the Living City runtime.
// Uses two instanced draw calls, no per-object scene scans, and no independent RAF loop.
const clamp01 = (value) => Math.min(1, Math.max(0, value));

export function sampleAtmosphereState({ weather = 0, daylight = 0.5, quality = 'medium' } = {}) {
  const rain = clamp01(Number.isFinite(weather) ? weather : 0);
  const sun = clamp01(Number.isFinite(daylight) ? daylight : 0.5);
  const tier = String(quality).toLowerCase();
  const reduced = tier === 'low' || tier === 'balanced' || tier === 'very-low';

  return Object.freeze({
    cloudVisible: !reduced,
    terrainVisible: true,
    cloudOpacity: 0.055 + rain * 0.12,
    cloudColor: rain >= 0.82 ? 0x87919b : sun < 0.16 ? 0x718198 : 0xdbe7f0,
    terrainColor: sun < 0.16 ? 0x26312a : 0x485348,
  });
}

function createInstances(THREE, geometry, material, count, place) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  for (let index = 0; index < count; index += 1) {
    place(index, position, rotation, scale);
    matrix.compose(position, rotation, scale);
    mesh.setMatrixAt(index, matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (THREE.StaticDrawUsage !== undefined) mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  mesh.frustumCulled = false;
  return mesh;
}

export function createWorldAtmosphere(THREE, scene, { smallScreen = false } = {}) {
  if (!THREE || !scene) throw new TypeError('World atmosphere requires Three.js and a scene');

  const cloudCount = smallScreen ? 24 : 48;
  const terrainCount = smallScreen ? 36 : 60;
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'TGG_NATIVE_CLOUD_LAYER';
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'TGG_NATIVE_HORIZON_TERRAIN';

  const cloudGeometry = new THREE.SphereGeometry(1, 8, 6);
  const cloudMaterial = new THREE.MeshBasicMaterial({
    color: 0xdbe7f0,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    fog: true,
  });
  const clouds = createInstances(THREE, cloudGeometry, cloudMaterial, cloudCount, (index, position, rotation, scale) => {
    const angle = (index / cloudCount) * Math.PI * 2;
    const radius = 420 + (index % 8) * 26;
    position.set(Math.cos(angle) * radius, 132 + (index % 5) * 11, Math.sin(angle) * radius);
    rotation.setFromEuler(new THREE.Euler(0, angle * 0.12, 0));
    scale.set(18 + (index % 4) * 6, 4 + (index % 3) * 1.5, 11 + (index % 5) * 3);
  });
  clouds.name = 'TGG_NATIVE_CLOUD_INSTANCES';
  cloudGroup.add(clouds);

  const terrainGeometry = new THREE.ConeGeometry(1, 1, 6);
  const terrainMaterial = new THREE.MeshStandardMaterial({ color: 0x485348, roughness: 1, metalness: 0 });
  const terrain = createInstances(THREE, terrainGeometry, terrainMaterial, terrainCount, (index, position, rotation, scale) => {
    const angle = (index / terrainCount) * Math.PI * 2;
    const radius = 560 + (index % 9) * 25;
    const height = 38 + (index % 7) * 9;
    position.set(Math.cos(angle) * radius, height * 0.5, Math.sin(angle) * radius);
    rotation.setFromEuler(new THREE.Euler(0, angle, 0));
    scale.set(24 + (index % 5) * 8, height, 28 + (index % 4) * 7);
  });
  terrain.name = 'TGG_NATIVE_DISTANT_TERRAIN';
  terrainGroup.add(terrain);

  scene.add(cloudGroup, terrainGroup);
  let lastSignature = '';
  let lastUpdate = -Infinity;
  let disposed = false;

  function apply(state = {}) {
    if (disposed) return;
    const sampled = sampleAtmosphereState(state);
    const signature = [sampled.cloudVisible, sampled.cloudOpacity, sampled.cloudColor, sampled.terrainVisible, sampled.terrainColor].join('|');
    if (signature === lastSignature) return sampled;
    lastSignature = signature;
    clouds.visible = sampled.cloudVisible;
    cloudMaterial.opacity = sampled.cloudOpacity;
    cloudMaterial.color.setHex(sampled.cloudColor);
    terrain.visible = sampled.terrainVisible;
    terrainMaterial.color.setHex(sampled.terrainColor);
    return sampled;
  }

  function update(timeSeconds, focus = { x: 0, z: 0 }) {
    if (disposed || !Number.isFinite(timeSeconds) || timeSeconds - lastUpdate < 0.4) return;
    lastUpdate = timeSeconds;
    const x = Number.isFinite(focus?.x) ? focus.x : 0;
    const z = Number.isFinite(focus?.z) ? focus.z : 0;
    cloudGroup.position.set(x + Math.sin(timeSeconds * 0.015) * 18, Math.sin(timeSeconds * 0.04) * 1.5, z + Math.cos(timeSeconds * 0.011) * 14);
    terrainGroup.position.set(x, 0, z);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(cloudGroup, terrainGroup);
    cloudGeometry.dispose();
    cloudMaterial.dispose();
    terrainGeometry.dispose();
    terrainMaterial.dispose();
  }

  function report() {
    return Object.freeze({ clouds: cloudCount, terrain: terrainCount, drawCalls: 2, disposed });
  }

  return { apply, update, dispose, report };
}
