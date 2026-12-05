import * as THREE from 'three';

// One texture for every vehicle's road pool: a soft radial falloff.
let poolTexture = null;
function getPoolTexture() {
  if (poolTexture) return poolTexture;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const nx = ((x + 0.5) / size) * 2 - 1;
      const ny = ((y + 0.5) / size) * 2 - 1;
      const distance = Math.min(1, Math.hypot(nx * 0.82, ny));
      const alpha = Math.round(Math.pow(Math.max(0, 1 - distance), 1.8) * 255);
      const index = (y * size + x) * 4;
      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;
      data[index + 3] = alpha;
    }
  }
  poolTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  poolTexture.colorSpace = THREE.SRGBColorSpace;
  poolTexture.magFilter = THREE.LinearFilter;
  poolTexture.minFilter = THREE.LinearFilter;
  poolTexture.generateMipmaps = false;
  poolTexture.needsUpdate = true;
  return poolTexture;
}

/**
 * Night driving needs the road to be legible ahead of the car: one spot light
 * for the real illumination, a faint cone so the beams read, and an additive
 * pool that lifts the asphalt under them. Parented to the vehicle group, so it
 * turns with the car. No shadows — one unshadowed spot is the whole budget.
 */
export function addHeadlights(group, { color = 0xfff0c8, reach = 48 } = {}) {
  // No SpotLight on purpose: an extra lighting branch costs every standard
  // material in the city, and on a software/phone renderer that is the whole
  // frame budget. The cone and pool below are additive and effectively free.
  const coneGeometry = new THREE.CylinderGeometry(0.4, 4.8, 24, 14, 1, true);
  coneGeometry.rotateX(-Math.PI / 2);
  const cone = new THREE.Mesh(
    coneGeometry,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.05,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  cone.position.set(0, 0.62, 13.5);
  group.add(cone);

  const poolGeometry = new THREE.PlaneGeometry(13, 26);
  poolGeometry.rotateX(-Math.PI / 2);
  const pool = new THREE.Mesh(
    poolGeometry,
    new THREE.MeshBasicMaterial({
      map: getPoolTexture(),
      color,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  pool.position.set(0, 0.05, 9.5);
  group.add(pool);

  return { cone, pool, reach };
}
