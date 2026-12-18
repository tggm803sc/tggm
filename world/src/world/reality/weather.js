/**
 * TGG Reality Engine — rain on the ground.
 *
 * The world already had rain streaks (`game/weather-fx.js`) and standing water
 * decals (`game/world-detail.js`), but nothing connected the two: rain fell
 * through the street and the puddles were painted on. This is the missing third
 * layer — the moment a drop lands.
 *
 * One `InstancedMesh` of rings, one draw call, animated purely by instance
 * matrices. Each ripple grows and its ring thins as it expands, which reads as
 * a splash without a particle texture or a transparent sort. Activation is tied
 * to the same wetness value the road material and the puddles use, so a drizzle
 * shows a few rings and a storm covers the carriageway.
 */
import * as THREE from 'three';
import { vegetationRandom } from './vegetation.js';

/** Rain rushes: ripple speed in cycles per second. */
export const RIPPLE_RATE = 1.5;

function pointInRect(rect, random, margin = 0.6) {
  const mx = Math.min(margin, rect.w * 0.3);
  const mz = Math.min(margin, rect.d * 0.3);
  return {
    x: rect.x + (random() - 0.5) * Math.max(0, rect.w - mx * 2),
    z: rect.z + (random() - 0.5) * Math.max(0, rect.d - mz * 2),
  };
}

/**
 * @param {{carriageways: object[], roadY?: number, profile: object, seed?: number}} input
 */
export function createSplashField({
  carriageways = [],
  roadY = 0.04,
  profile,
  seed = 808,
} = {}) {
  if (!profile) throw new TypeError('createSplashField needs a profile');
  const budget = Math.max(0, profile.splashes);
  const random = vegetationRandom(seed + 17);
  const ripples = [];
  const rects = carriageways.length ? carriageways : [{ x: 0, z: 0, w: 40, d: 40 }];
  // Most of the player's time is on the avenue. Weight the wider carriageways
  // (the avenue segments are the biggest rects) so a ripple is usually in frame
  // rather than somewhere on a cross street the camera never sees.
  const focusRects = [...rects].sort((a, b) => b.w * b.d - a.w * a.d).slice(0, Math.max(1, Math.ceil(rects.length / 3)));
  for (let i = 0; i < budget; i += 1) {
    const rect = i % 5 < 3 ? focusRects[i % focusRects.length] : rects[i % rects.length];
    const point = pointInRect(rect, random);
    ripples.push({
      x: point.x,
      z: point.z,
      phase: random(),
      speed: 0.8 + random() * 0.9,
      size: 1.2 + random() * 1.6,
    });
  }

  const geometry = new THREE.RingGeometry(0.11, 0.26, profile.splashSegments || 8, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: '#eaf4ff',
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, ripples.length));
  mesh.name = 'reality-rain-ripples';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.count = 0;

  const group = new THREE.Group();
  group.name = 'reality-weather';
  group.add(mesh);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  let active = 0;
  let wetness = 0;

  function setWetness(next) {
    wetness = Math.max(0, Math.min(1, Number(next) || 0));
    active = Math.round(ripples.length * wetness);
    mesh.count = active;
    mesh.visible = active > 0;
    if (active === 0) {
      material.opacity = 0;
      return { wetness, active: 0 };
    }
    material.opacity = 0.45 + wetness * 0.35;
    // A dry-ish street still needs the matrix pass to place the first rings.
    update({ delta: 0, wetness, force: true });
    return { wetness, active };
  }

  /**
   * Advance the ripples.
   * @param {{delta?: number, wetness?: number, force?: boolean}} frame
   */
  function update({ delta = 0, wetness: nextWetness = wetness, force = false } = {}) {
    if (Number.isFinite(nextWetness) && Math.abs(nextWetness - wetness) > 0.005) {
      setWetness(nextWetness);
    }
    if (!mesh.visible || active === 0) return { active: 0, wetness };
    const step = Math.min(Math.max(Number(delta) || 0, 0), 0.05);
    for (let i = 0; i < active; i += 1) {
      const ripple = ripples[i];
      ripple.phase = (ripple.phase + step * ripple.speed * RIPPLE_RATE * (force ? 0 : 1)) % 1;
      const growth = 0.5 + ripple.phase * 2.4;
      position.set(ripple.x, roadY + 0.012, ripple.z);
      scale.set(growth * ripple.size, 1, growth * ripple.size);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    return { active, wetness };
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return {
    group,
    mesh,
    update,
    setWetness,
    dispose,
    get active() {
      return active;
    },
    get wetness() {
      return wetness;
    },
  };
}
