/**
 * Modern vehicle finish: the shared paint, glass, chrome and lamp parts the
 * drivable van and sedan are dressed with.
 *
 * A vehicle is the one object the player stares at for the whole game, so its
 * material response does the visible work: clear-coated paint that reflects the
 * scene's HDR probe, dark tinted glazing with a hard specular line, polished
 * chrome, and lamp lenses that bloom past 1.0 at night. None of it is a new
 * light: every finish here is lit by the environment map and the sun the world
 * already renders, which keeps the mobile profiles affordable.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Automotive paint. The clear coat is a second dielectric layer over the base
 * colour, which is what a car's reflection actually is — without it a metalness
 * bump only makes the body look like bare aluminium.
 */
export function vehiclePaint(color, {
  roughness = 0.26,
  metalness = 0.46,
  clearcoat = 1,
  clearcoatRoughness = 0.08,
  envMapIntensity = 1.4,
} = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity,
  });
}

const WRAP_FACTORY_VALUES = new WeakMap();
const WRAP_PROPS = Object.freeze({
  metallic: Object.freeze({ roughness: 0.22, metalness: 0.68, clearcoat: 1, clearcoatRoughness: 0.065, envMapIntensity: 1.52 }),
  matte: Object.freeze({ roughness: 0.82, metalness: 0.08, clearcoat: 0.05, clearcoatRoughness: 0.88, envMapIntensity: 0.32 }),
});

/** Refinish body paint in place; restore that specific car's factory values. */
export function applyVehicleWrap(mat, finish) {
  if (!mat?.isMeshStandardMaterial) return false;
  if (!WRAP_FACTORY_VALUES.has(mat)) {
    WRAP_FACTORY_VALUES.set(mat, Object.fromEntries(
      Object.keys(WRAP_PROPS.metallic).filter(prop => prop in mat).map(prop => [prop, mat[prop]]),
    ));
  }
  const original = WRAP_FACTORY_VALUES.get(mat);
  const chosen = Object.hasOwn(WRAP_PROPS, finish) ? WRAP_PROPS[finish] : original;
  let changed = false;
  for (const prop of Object.keys(original)) {
    if (mat[prop] === chosen[prop]) continue;
    mat[prop] = chosen[prop];
    changed = true;
  }
  if (changed) mat.needsUpdate = true;
  return changed;
}

/** Tinted glazing: dark, sharp and env-lit, never a hole in the body. */
export function vehicleGlass({
  color = '#0d1a24',
  opacity = 0.6,
  roughness = 0.04,
  metalness = 0.4,
  envMapIntensity = 2.2,
  depthWrite = false,
  side = THREE.FrontSide,
} = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    transparent: true,
    opacity,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity,
    depthWrite,
    side,
  });
}

/** Polished trim: bumpers, grille bars, window surrounds, exhausts, rims. */
export function vehicleChrome({
  color = '#c9d0d6',
  roughness = 0.08,
  metalness = 1,
  envMapIntensity = 1.7,
} = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity });
}

/** Matte body plastics and rubber. */
export function vehicleRubber(color = '#0b0c0f') {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0.02 });
}

let HALO_TEXTURE = null;
/** One cached radial falloff for every lens halo on every vehicle. */
export function lampHaloTexture() {
  if (HALO_TEXTURE) return HALO_TEXTURE;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.28, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(0.62, 'rgba(255,255,255,0.16)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  HALO_TEXTURE = new THREE.CanvasTexture(canvas);
  HALO_TEXTURE.colorSpace = THREE.SRGBColorSpace;
  return HALO_TEXTURE;
}

/**
 * A soft wash around a lit lens. It is additive — light adds — but it is also
 * small and round, so it reads as a lamp glow rather than a white sheet under
 * the bloom pass. `facing` of -1 turns the quad around for the tail lamps.
 */
export function lampHalo({ color = '#ffe7c2', width = 0.9, height = 0.6, opacity = 0.5, x = 0, y = 0.9, z = 0, facing = 1 } = {}) {
  const texture = lampHaloTexture();
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  if (facing < 0) mesh.rotation.y = Math.PI;
  mesh.name = 'lamp-halo';
  mesh.renderOrder = 2;
  mesh.userData.halo = { baseOpacity: opacity, facing };
  return mesh;
}

let RIM_GEOMETRY = null;
/**
 * One merged rim: hub barrel, face disc and five spokes around the axle (the
 * wheel cylinders are built lying on their side, so the rim is too). Cached and
 * shared by all four wheels, which is one geometry and one draw per wheel
 * instead of one per spoke.
 */
export function wheelRimGeometry({ radius = 0.22, depth = 0.27, spokes = 5 } = {}) {
  if (RIM_GEOMETRY && RIM_GEOMETRY.userData.radius === radius) return RIM_GEOMETRY;
  const parts = [];
  const hub = new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, depth * 1.04, 14);
  parts.push(hub);
  const face = new THREE.CylinderGeometry(radius, radius, depth * 0.34, 20);
  parts.push(face);
  for (let i = 0; i < spokes; i += 1) {
    const angle = (i / spokes) * Math.PI * 2;
    // A spoke is a bar from the hub out to the rim. It is built along +x and
    // then turned about the axle, which is the geometry's own y axis, exactly
    // like the wheel cylinder it sits inside.
    const spoke = new THREE.BoxGeometry(radius * 0.95, depth * 0.2, radius * 0.24);
    spoke.translate(radius * 0.5, 0, 0);
    spoke.applyMatrix4(new THREE.Matrix4().makeRotationY(angle));
    parts.push(spoke);
  }
  const merged = mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)), false);
  parts.forEach((part) => part.dispose());
  if (!merged) return null;
  merged.userData.radius = radius;
  RIM_GEOMETRY = merged;
  return merged;
}
