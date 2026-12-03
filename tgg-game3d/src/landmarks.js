import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Street-level landmark detail: a marquee sign a driver can actually read, a lit
// canopy, a doorway that reads as an entrance, and a pool of arrival light on the
// sidewalk. The tower already exists in city.js; this is everything a car at
// ground level can see.
//
// Placement is pure data (`landmarkLightingPlan`), so the geometry, its budget and
// its facing are all testable without a browser. The meshes themselves are built
// from a single face and instanced twice — one assembly for each side of the
// block — which is why a whole landmark is six or seven draw calls, not twenty.

export const SIDEWALK_Y = 0.5;
// Sized for the road that actually faces the entrance: the nearest cross street
// is 28m away, and a phone in portrait has about a 31–37° horizontal field, so an
// 18m marquee reads whole from the kerb instead of losing its first and last
// letters off both edges of the screen.
export const ENTRANCE = {
  signY: 10.8,
  signWidth: 18,
  signHeight: 4.8,
  canopyY: 7.4,
  canopyDepth: 4,
  canopyReach: 13.4,
  doorY: 3.4,
  doorWidth: 7.2,
  doorHeight: 6.2,
  poolReach: 14,
  poolWidth: 26,
  poolDepth: 18,
  ringInner: 5.2,
  ringOuter: 6.4,
};

/**
 * Where each piece of the entrance goes. Both faces are the same assembly turned
 * through 180°, so the plan only describes the +Z face and the renderer mirrors it.
 */
export function landmarkLightingPlan(landmark, { detail = 'full' } = {}) {
  const base = SIDEWALK_Y;
  return {
    key: landmark.name,
    color: landmark.color,
    origin: [landmark.x, 0, landmark.z],
    faces: [0, Math.PI],
    sign: { y: base + ENTRANCE.signY, z: 10.62 },
    plate: { y: base + ENTRANCE.signY, z: 10.4 },
    canopy: { y: base + ENTRANCE.canopyY, z: ENTRANCE.canopyReach },
    strip: { y: base + ENTRANCE.canopyY - 0.3, z: ENTRANCE.canopyReach + 1.9 },
    door: { y: base + ENTRANCE.doorY, z: 10.22 },
    pool: { y: base + 0.05, z: ENTRANCE.poolReach },
    ring: { y: base + 0.07, z: ENTRANCE.poolReach },
    // Uplights are the only part that is pure overdraw, so they are what a phone
    // budget drops first.
    uplights: detail === 'core'
      ? []
      : [
        { x: -8.5, y: base + 4, z: ENTRANCE.canopyReach + 0.4 },
        { x: 8.5, y: base + 4, z: ENTRANCE.canopyReach + 0.4 },
      ],
    drawCalls: detail === 'core' ? 6 : 7,
  };
}

/** Neon lettering for a landmark sign, drawn once and reused by both faces. */
export function makeSignTexture(label, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 62px ui-sans-serif, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  const text = label.toUpperCase();
  const letters = Array.from(text);
  const widths = letters.map((letter) => ctx.measureText(letter).width + 5);
  const total = widths.reduce((sum, w) => sum + w, 0);
  let x = (512 - total) / 2;
  letters.forEach((letter, index) => {
    ctx.fillText(letter, x, 66);
    x += widths[index];
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function instance(geometry, material, count, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.userData.landmarkDetail = true;
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i += 1) {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, i * Math.PI, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

function translated(geometry, x, y, z) {
  geometry.translate(x, y, z);
  return geometry;
}

/**
 * Builds one landmark's street-level assembly. The group is positioned at the
 * landmark so its two faces sit against the tower's north and south walls.
 */
export function createLandmarkEntrance(landmark, { detail = 'full' } = {}) {
  const plan = landmarkLightingPlan(landmark, { detail });
  const group = new THREE.Group();
  group.name = `landmark:${landmark.name}`;
  group.position.set(landmark.x, 0, landmark.z);
  group.userData.landmark = landmark.name;
  group.userData.lit = true;

  const color = new THREE.Color(landmark.color);
  const signTexture = makeSignTexture(landmark.name, `#${color.getHexString()}`);

  // One dark assembly per face: canopy, sign backing and door frame merged, so
  // both faces cost a single draw call.
  const darkGeometry = mergeGeometries([
    translated(new THREE.BoxGeometry(ENTRANCE.signWidth + 2, ENTRANCE.signHeight + 1.4, 0.4), 0, plan.plate.y, plan.plate.z),
    translated(new THREE.BoxGeometry(ENTRANCE.signWidth, 0.5, ENTRANCE.canopyDepth), 0, plan.canopy.y, plan.canopy.z),
    translated(new THREE.BoxGeometry(ENTRANCE.doorWidth + 1.2, ENTRANCE.doorHeight + 0.8, 0.25), 0, plan.door.y, plan.door.z - 0.1),
  ]);
  group.add(instance(
    darkGeometry,
    new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.72, metalness: 0.3 }),
    plan.faces.length,
    'landmark-fixtures',
  ));

  group.add(instance(
    translated(new THREE.PlaneGeometry(ENTRANCE.signWidth, ENTRANCE.signHeight), 0, plan.sign.y, plan.sign.z),
    new THREE.MeshBasicMaterial({
      map: signTexture,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
    plan.faces.length,
    'landmark-sign',
  ));

  group.add(instance(
    translated(new THREE.PlaneGeometry(ENTRANCE.doorWidth, ENTRANCE.doorHeight), 0, plan.door.y, plan.door.z),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
    plan.faces.length,
    'landmark-door',
  ));

  group.add(instance(
    translated(new THREE.BoxGeometry(ENTRANCE.signWidth - 1, 0.14, 0.14), 0, plan.strip.y, plan.strip.z),
    new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    plan.faces.length,
    'landmark-strip',
  ));

  // Arrival light: a soft additive wash and a ring the driver can aim at. Both sit
  // on the raised sidewalk, which is why they are at y ≈ 0.55 rather than 0.
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = 128;
  poolCanvas.height = 128;
  const poolCtx = poolCanvas.getContext('2d');
  const gradient = poolCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.28)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  poolCtx.fillStyle = gradient;
  poolCtx.fillRect(0, 0, 128, 128);
  const poolTexture = new THREE.CanvasTexture(poolCanvas);
  poolTexture.colorSpace = THREE.SRGBColorSpace;

  const poolGeometry = new THREE.PlaneGeometry(ENTRANCE.poolWidth, ENTRANCE.poolDepth);
  poolGeometry.rotateX(-Math.PI / 2);
  group.add(instance(
    translated(poolGeometry, 0, plan.pool.y, plan.pool.z),
    new THREE.MeshBasicMaterial({
      map: poolTexture,
      color,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    plan.faces.length,
    'landmark-pool',
  ));

  const ringGeometry = new THREE.RingGeometry(ENTRANCE.ringInner, ENTRANCE.ringOuter, 40);
  ringGeometry.rotateX(-Math.PI / 2);
  group.add(instance(
    translated(ringGeometry, 0, plan.ring.y, plan.ring.z),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
    plan.faces.length,
    'landmark-ring',
  ));

  if (plan.uplights.length > 0) {
    const cones = plan.uplights.map((light) => {
      const cone = new THREE.CylinderGeometry(0.5, 2.4, ENTRANCE.canopyY - 0.6, 12, 1, true);
      return translated(cone, light.x, light.y, light.z);
    });
    group.add(instance(
      mergeGeometries(cones),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.07,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      1,
      'landmark-uplight',
    ));
  }

  return group;
}
