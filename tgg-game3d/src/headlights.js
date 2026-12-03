import * as THREE from 'three';

// One texture for every vehicle's road pool: a soft radial falloff.
let poolTexture = null;
function getPoolTexture() {
  if (poolTexture) return poolTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(0.4, 'rgba(255,255,255,0.3)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  poolTexture = new THREE.CanvasTexture(canvas);
  poolTexture.colorSpace = THREE.SRGBColorSpace;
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
