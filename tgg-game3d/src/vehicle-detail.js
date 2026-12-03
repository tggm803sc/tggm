import * as THREE from 'three';

// Night vehicles need two things a mesh on its own cannot give: a pool of
// darkness under the body (a contact shadow) and lamps that visibly change when
// the driver brakes or reverses. Both are decals — a multiplied shadow and
// additive lamp glows — so they cost one draw call each and, unlike a real
// light, do not add a lighting branch to every standard material in the city.
//
// Textures are generated as DataTextures rather than canvases: that keeps the
// module importable under `node --test`, where there is no DOM, so the lamp state
// machine and the shadow falloff are testable without a browser.

const SIZE = 64;
let shadowTexture = null;
let glowTexture = null;

/** Radial falloff as a grayscale alpha map; the core is soft, not a hard disc. */
function radialTexture({ power = 1.6, core = 0 } = {}) {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const nx = ((x + 0.5) / SIZE) * 2 - 1;
      const ny = ((y + 0.5) / SIZE) * 2 - 1;
      // Squashed across X so a vehicle's shadow reads longer than it is wide.
      const distance = Math.min(1, Math.hypot(nx * 0.86, ny));
      const falloff = core + (1 - core) * Math.pow(Math.max(0, 1 - distance), power);
      const value = Math.round(Math.min(1, falloff) * 255);
      const index = (y * SIZE + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function contactShadowTexture() {
  if (!shadowTexture) shadowTexture = radialTexture({ power: 1.5 });
  return shadowTexture;
}

export function lampGlowTexture() {
  if (!glowTexture) glowTexture = radialTexture({ power: 2.1, core: 0.18 });
  return glowTexture;
}

/**
 * A dark radial decal under the vehicle. It is what stops a car reading as a
 * floating box at night: the road darkens under the body and softens to nothing
 * at the wheels.
 */
export function addContactShadow(group, { width = 3, length = 5.8, opacity = 0.62, y = 0.015 } = {}) {
  const geometry = new THREE.PlaneGeometry(width, length);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      alphaMap: contactShadowTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.position.y = y;
  mesh.userData.contactShadow = true;
  group.add(mesh);
  return mesh;
}

/** An additive bloom on one lamp face, so a lamp reads at distance. */
export function addLampBloom(group, { color = 0xfff0c8, x = 0, y = 0, z = 0, size = 0.9, opacity = 0.5, facing = 1 } = {}) {
  const geometry = new THREE.PlaneGeometry(size, size);
  if (facing < 0) geometry.rotateY(Math.PI);
  const material = new THREE.MeshBasicMaterial({
    map: lampGlowTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.userData.lampBloom = true;
  group.add(mesh);
  return mesh;
}

/**
 * Brake and reverse lamps plus the glow each one throws. The controller is
 * deterministic in `dt` alone, so a fixed step produces the same light state in
 * a test as it does in a frame.
 */
export function addRearSignals(group, {
  y = 0.78,
  z = -2.2,
  spread = 0.62,
  size = 1.1,
  brakeColor = 0xff2338,
  reverseColor = 0xeef6ff,
} = {}) {
  const brakeMaterial = new THREE.MeshStandardMaterial({
    color: 0x230207,
    emissive: brakeColor,
    emissiveIntensity: 0.55,
    roughness: 0.4,
    metalness: 0.1,
    toneMapped: false,
  });
  const reverseMaterial = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    emissive: reverseColor,
    emissiveIntensity: 0.08,
    roughness: 0.4,
    metalness: 0.1,
    toneMapped: false,
  });
  const brakeGlowMaterial = new THREE.MeshBasicMaterial({
    map: lampGlowTexture(),
    color: brakeColor,
    transparent: true,
    opacity: 0.1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const spillMaterial = new THREE.MeshBasicMaterial({
    map: lampGlowTexture(),
    color: brakeColor,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const reverseGlowMaterial = new THREE.MeshBasicMaterial({
    map: lampGlowTexture(),
    color: reverseColor,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const brakeLamps = [];
  const reverseLamps = [];
  const brakeGlows = [];
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.05), brakeMaterial);
    lamp.position.set(side * spread, y, z);
    group.add(lamp);
    brakeLamps.push(lamp);

    const reverse = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.05), reverseMaterial);
    reverse.position.set(side * (spread - 0.3), y, z - 0.02);
    group.add(reverse);
    reverseLamps.push(reverse);

    const glow = new THREE.Mesh(new THREE.PlaneGeometry(size, size), brakeGlowMaterial);
    glow.position.set(side * spread, y, z - 0.08);
    glow.rotation.y = Math.PI;
    group.add(glow);
    brakeGlows.push(glow);
  }

  // Light thrown onto the wet road behind the vehicle. Small and additive: it is
  // the part a following player actually reads at night.
  const spillGeometry = new THREE.PlaneGeometry(3.4, 4.6);
  spillGeometry.rotateX(-Math.PI / 2);
  const spill = new THREE.Mesh(spillGeometry, spillMaterial);
  spill.position.set(0, 0.04, z - 2.4);
  group.add(spill);

  const reverseGeometry = new THREE.PlaneGeometry(2.4, 3.2);
  reverseGeometry.rotateX(-Math.PI / 2);
  const reversePool = new THREE.Mesh(reverseGeometry, reverseGlowMaterial);
  reversePool.position.set(0, 0.045, z - 2.1);
  group.add(reversePool);

  const state = { brake: 0, reverse: 0, braking: false, reversing: false };

  function update(dt, { braking = false, reversing = false } = {}) {
    const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
    const blend = (current, target, rate) => current + (target - current) * Math.min(1, step * rate);
    state.braking = Boolean(braking);
    state.reversing = Boolean(reversing);
    state.brake = blend(state.brake, state.braking ? 1 : 0, 14);
    state.reverse = blend(state.reverse, state.reversing ? 1 : 0, 14);
    brakeMaterial.emissiveIntensity = 0.55 + state.brake * 3.9;
    reverseMaterial.emissiveIntensity = 0.08 + state.reverse * 2.8;
    brakeGlowMaterial.opacity = 0.1 + state.brake * 0.62;
    spillMaterial.opacity = state.brake * 0.46;
    reverseGlowMaterial.opacity = state.reverse * 0.4;
    return state;
  }

  return { update, state, brakeLamps, reverseLamps, brakeGlows, spill, reversePool, brakeMaterial, reverseMaterial };
}
