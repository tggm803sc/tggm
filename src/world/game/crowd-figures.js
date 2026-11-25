/**
 * TGG World — instanced crowd figures.
 *
 * The rooms used to fill with a cylinder and a sphere per person, which read as
 * blocks from across the floor. A figure is now merged from real body volumes
 * (shoes, legs, hips, tapered torso, shoulders, arms, neck, jaw, ears, hair) and
 * drawn as four instanced meshes — legs, torso, head, hair — so a full room and
 * the queue outside still cost four draw calls in total.
 *
 * Figures are authored feet-at-zero in metres, then placed with one matrix per
 * person. Per-instance colour supplies the coat, trousers, skin and hair
 * variety; height varies a little per index so a crowd is not a chorus line.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CROWD_COATS = ['#5a2c39', '#2c3b4a', '#6a4a2c', '#3a2d50', '#283b35', '#4a2424', '#3d3f4a'];
export const CROWD_TROUSERS = ['#1a1d24', '#22252d', '#2a2118', '#161a20', '#2b2f38'];
export const CROWD_SKINS = ['#c99572', '#a9724f', '#7d5335', '#e0b58c', '#5b3a29', '#8f6046'];
export const CROWD_HAIRS = ['#1b1512', '#2c2018', '#4a3222', '#6b4a2c', '#14100f', '#3d2b1e', '#8a7250'];

function capsule(radius, length, [x, y, z], rotationZ = 0) {
  const geometry = new THREE.CapsuleGeometry(radius, length, 5, 9);
  if (rotationZ) geometry.rotateZ(rotationZ);
  geometry.translate(x, y, z);
  return geometry;
}

function limb(radiusTop, radiusBottom, height, [x, y, z], scaleZ = 1) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 10, 1);
  geometry.scale(1, 1, scaleZ);
  geometry.translate(x, y, z);
  return geometry;
}

function ball(radius, [x, y, z], scale = [1, 1, 1]) {
  const geometry = new THREE.SphereGeometry(radius, 12, 9);
  geometry.scale(scale[0], scale[1], scale[2]);
  geometry.translate(x, y, z);
  return geometry;
}

function shoe([x, y, z]) {
  const geometry = new THREE.BoxGeometry(0.16, 0.085, 0.26);
  geometry.translate(x, y, z);
  return geometry;
}

function merge(parts) {
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** Body parts, each a merged geometry in the same feet-at-zero space. */
function figureGeometry() {
  return {
    legs: merge([
      capsule(0.072, 0.62, [-0.1, 0.382, 0]),
      capsule(0.072, 0.62, [0.1, 0.382, 0]),
      shoe([-0.1, 0.048, 0.04]),
      shoe([0.1, 0.048, 0.04]),
    ]),
    torso: merge([
      limb(0.198, 0.152, 0.48, [0, 1.14, 0], 0.66),
      limb(0.168, 0.15, 0.17, [0, 0.85, 0], 0.7),
      ball(0.086, [-0.186, 1.345, 0]),
      ball(0.086, [0.186, 1.345, 0]),
      capsule(0.052, 0.46, [-0.238, 1.08, 0], 0.07),
      capsule(0.052, 0.46, [0.238, 1.08, 0], -0.07),
      limb(0.05, 0.058, 0.1, [0, 1.44, 0], 0.9),
    ]),
    head: merge([
      ball(0.1, [0, 1.55, 0], [1, 1.16, 1.04]),
      ball(0.082, [0, 1.495, 0.012], [0.94, 0.78, 0.92]),
      ball(0.027, [0, 1.542, 0.098], [0.7, 1, 0.9]),
      ball(0.03, [-0.097, 1.552, 0], [0.55, 1, 0.9]),
      ball(0.03, [0.097, 1.552, 0], [0.55, 1, 0.9]),
    ]),
    hair: new THREE.SphereGeometry(0.109, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.58).translate(0, 1.565, 0),
  };
}

function seeded(index, salt) {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * A stand of figures.
 * @param {{count:number, seed?:number, coats?:string[], trousers?:string[], skins?:string[], hairs?:string[]}} options
 */
export function createCrowd({
  count,
  seed = 1,
  coats = CROWD_COATS,
  trousers = CROWD_TROUSERS,
  skins = CROWD_SKINS,
  hairs = CROWD_HAIRS,
} = {}) {
  const geometry = figureGeometry();
  const make = (part, roughness) => {
    const mesh = new THREE.InstancedMesh(
      part,
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness, metalness: 0.02 }),
      count,
    );
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  };
  const legs = make(geometry.legs, 0.88);
  const torso = make(geometry.torso, 0.8);
  const head = make(geometry.head, 0.72);
  const hair = make(geometry.hair, 0.94);
  const meshes = [legs, torso, head, hair];
  const dummy = new THREE.Object3D();
  const heights = [];

  for (let index = 0; index < count; index += 1) {
    heights.push(0.96 + seeded(index, seed) * 0.12);
    legs.setColorAt(index, new THREE.Color(trousers[index % trousers.length]));
    torso.setColorAt(index, new THREE.Color(coats[index % coats.length]));
    head.setColorAt(index, new THREE.Color(skins[(index * 3 + 1) % skins.length]));
    hair.setColorAt(index, new THREE.Color(hairs[(index * 5 + 2) % hairs.length]));
  }
  meshes.forEach((mesh) => {
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return {
    meshes,
    count,
    addTo(parent) {
      parent.add(...meshes);
      return this;
    },
    place(index, { x, z, heading = 0, lift = 0, scale = null }) {
      dummy.position.set(x, lift, z);
      dummy.rotation.set(0, heading, 0);
      dummy.scale.setScalar(scale ?? heights[index] ?? 1);
      dummy.updateMatrix();
      for (const mesh of meshes) mesh.setMatrixAt(index, dummy.matrix);
    },
    setVisible(visible) {
      const value = Math.max(0, Math.min(count, Math.round(visible)));
      for (const mesh of meshes) mesh.count = value;
    },
    flush() {
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
