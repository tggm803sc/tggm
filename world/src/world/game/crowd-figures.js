/**
 * TGG World — instanced crowd figures.
 *
 * A figure is merged from real body volumes and drawn as a handful of instanced
 * meshes, so a full room, a queue and the pavement outside still cost a fixed
 * number of draw calls no matter how many people stand in them.
 *
 * What a person is made of, and why:
 *   legs   trousers — hips, thigh, knee, calf, with the trouser break at the
 *          ankle. Tapered, because a constant-radius tube is the single
 *          strongest "block toy" tell at 2 m.
 *   shoes  a separate instanced mesh with its own dark palette. Shoes sharing
 *          the trouser colour was what made feet disappear into the leg.
 *   torso  the jacket: waist, chest, shoulders, a flared hem, a collar ring,
 *          sleeves that actually bend at the elbow, and cuffs at the wrist.
 *   skin   head, neck, ears *and hands*. Neck is the tell that reads first at
 *          distance — a head floating on a collar reads as a mannequin.
 *   face   opaque meshes for eyes, brows and lips; the nose is part of the
 *          sculpted skull. Features are batched into one instanced mesh.
 *   hair   three silhouettes (short, shoulder-length, tied back), one instanced
 *          mesh each, chosen per person from the same seed that picks height.
 *
 * Figures are authored feet-at-zero in metres, then placed with one matrix per
 * person. Per-instance colour supplies coat, trousers, shoes, skin and hair
 * variety; height and girth vary per index so a crowd is not a chorus line.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const CROWD_COATS = ['#5a2c39', '#2c3b4a', '#6a4a2c', '#3a2d50', '#283b35', '#4a2424', '#3d3f4a'];
export const CROWD_TROUSERS = ['#1a1d24', '#22252d', '#2a2118', '#161a20', '#2b2f38'];
export const CROWD_SKINS = ['#c99572', '#a9724f', '#7d5335', '#e0b58c', '#5b3a29', '#8f6046'];
export const CROWD_HAIRS = ['#1b1512', '#2c2018', '#4a3222', '#6b4a2c', '#14100f', '#3d2b1e', '#8a7250'];
export const CROWD_SHOES = ['#15171b', '#221c18', '#2b2b30', '#1a1414', '#332a24'];

/** Head centre and the sphere the face patch conforms to. Kept in one place. */
const SKULL_Y = 1.588;
const SKULL_Z = -0.004;
const SKULL_RADIUS = 0.097;
const SKULL_Y_SCALE = 1.09;
const SKULL_Z_SCALE = 1.01;
const HAIR_STYLES = 3;

/**
 * A shell over the top of the skull, cut above the eyes at the front.
 *
 * Hair has to be a cap, not a sphere: a full sphere at hair radius encloses the
 * head and deletes the face, which is exactly what the first build did.
 */
function cap(radius, [x, y, z], scale = [1, 1, 1], thetaLength = Math.PI * 0.5, segments = 14) {
  const geometry = new THREE.SphereGeometry(radius, segments, 8, 0, Math.PI * 2, 0, thetaLength);
  geometry.scale(scale[0], scale[1], scale[2]);
  geometry.translate(x, y, z);
  return geometry;
}

function ball(radius, [x, y, z], scale = [1, 1, 1], segments = 8) {
  const geometry = new THREE.SphereGeometry(radius, segments, Math.max(6, Math.round(segments * 0.75)));
  geometry.scale(scale[0], scale[1], scale[2]);
  geometry.translate(x, y, z);
  return geometry;
}

function tube(radiusTop, radiusBottom, height, [x, y, z], { tilt = 0, depth = 1, segments = 8 } = {}) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments, 1);
  geometry.scale(1, 1, depth);
  if (tilt) geometry.rotateZ(tilt);
  geometry.translate(x, y, z);
  return geometry;
}

function capsule(radius, length, [x, y, z], { tilt = 0, depth = 1 } = {}) {
  const geometry = new THREE.CapsuleGeometry(radius, length, 3, 7);
  geometry.scale(1, 1, depth);
  if (tilt) geometry.rotateZ(tilt);
  geometry.translate(x, y, z);
  return geometry;
}

function box(size, [x, y, z], rotationY = 0) {
  const geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
  if (rotationY) geometry.rotateY(rotationY);
  geometry.translate(x, y, z);
  return geometry;
}

function merge(parts) {
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  if (!merged) throw new Error('crowd figure merge failed');
  return merged;
}

/**
 * The skull: one smooth surface, displaced into a face.
 *
 * A head built from intersecting spheres shows every seam as a lump the moment
 * the camera is inside 2 m — cheekbones, sockets and jaw all read as balls stuck
 * onto a ball. This starts from a single sphere and moves its vertices: jaw and
 * chin taper, cheekbones, brow, eye sockets and a nose ridge. The result has no
 * seams because there is only one surface.
 */
function headGeometry() {
  const geometry = new THREE.SphereGeometry(SKULL_RADIUS, 20, 16);
  const position = geometry.attributes.position;
  const direction = new THREE.Vector3();
  const smooth = THREE.MathUtils.smoothstep;
  const bell = (value, width) => Math.exp(-(value * value) / (2 * width * width));

  for (let i = 0; i < position.count; i += 1) {
    direction.fromBufferAttribute(position, i).divideScalar(SKULL_RADIUS);
    let x = direction.x * SKULL_RADIUS;
    const y = direction.y * SKULL_RADIUS * SKULL_Y_SCALE;
    let z = direction.z * SKULL_RADIUS * SKULL_Z_SCALE;
    const front = Math.max(0, direction.z);
    const depth = -y;

    // Jaw and chin: the lower third narrows into a chin instead of a dome.
    const low = smooth(depth, 0.012, 0.085);
    x *= 1 - 0.34 * low;
    z += 0.02 * low * front * smooth(depth, 0.03, 0.082);

    // Cheekbones: lateral lift just above the jaw line.
    const cheek = bell(depth + 0.004, 0.018) * bell(Math.abs(x) - 0.058, 0.022);
    x += Math.sign(x || 1) * 0.005 * cheek;
    z += 0.004 * cheek * front;

    // Brow ridge, then the sockets under it.
    z += 0.003 * bell(depth - 0.03, 0.012) * bell(x, 0.035) * front;
    const socket = bell(x - 0.036, 0.014) * bell(depth + 0.008, 0.014)
      + bell(x + 0.036, 0.014) * bell(depth + 0.008, 0.014);
    z -= 0.0042 * socket;

    // Nose: a ridge from between the brows to a tip, plus a nostril base.
    z += (0.014 * bell(x, 0.01) * bell(depth - 0.02, 0.026)
      + 0.007 * bell(x, 0.012) * bell(depth - 0.045, 0.01)) * front;

    // Temples: drawn in a little, so the brow does not read as a helmet rim.
    x -= Math.sign(x || 1) * 0.003 * bell(depth - 0.005, 0.02) * bell(Math.abs(x) - 0.06, 0.02) * (1 - front);

    position.setXYZ(i, x, y + SKULL_Y, z + SKULL_Z);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/** Small opaque ellipsoids, fitted to the skull, with per-part vertex color. */
function faceGeometry() {
  const parts = [];
  function feature(color, center, size) {
    const geometry = ball(1, center, size, 6);
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let index = 0; index < colors.length; index += 3) rgb.toArray(colors, index);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  for (const side of [-1, 1]) {
    const x = side * 0.035;
    feature('#d4c6ae', [x, 1.592, 0.083], [0.012, 0.005, 0.010]);
    feature('#352b25', [x, 1.592, 0.092], [0.0048, 0.0048, 0.0025]);
    feature('#342722', [x, 1.612, 0.083], [0.015, 0.003, 0.008]);
  }
  feature('#74493f', [0, 1.538, 0.080], [0.019, 0.004, 0.009]);
  return merge(parts);
}

/**
 * Head and hair are built at true scale, then grown around the neck pivot.
 *
 * A 0.097 m skull against 0.31 m shoulders is anatomically right and still
 * reads as a small head on a wide body from 4 m, which is the proportion the
 * eye judges first. Eight per cent around the neck fixes that without widening
 * the shoulders back into a box.
 */
const HEAD_GROWTH = 1.08;
const NECK_PIVOT = 1.44;

function growHead(geometry) {
  geometry.translate(0, -NECK_PIVOT, 0);
  geometry.scale(HEAD_GROWTH, HEAD_GROWTH, HEAD_GROWTH);
  geometry.translate(0, NECK_PIVOT, 0);
  return geometry;
}

/** Body parts, each a merged geometry in the same feet-at-zero space. */
function figureGeometry() {
  const left = -0.093;
  const right = 0.093;
  const parts = {
    legs: merge([
      // Hips, then a thigh that narrows into a knee and a calf into the ankle.
      ball(0.112, [0, 0.905, 0], [1.24, 0.74, 0.96]),
      tube(0.086, 0.068, 0.44, [left, 0.7, 0], { depth: 0.92 }),
      tube(0.086, 0.068, 0.44, [right, 0.7, 0], { depth: 0.92 }),
      ball(0.07, [left, 0.48, 0.006], [1, 0.94, 0.94], 10),
      ball(0.07, [right, 0.48, 0.006], [1, 0.94, 0.94], 10),
      tube(0.064, 0.046, 0.39, [left, 0.275, 0.002], { depth: 0.9 }),
      tube(0.064, 0.046, 0.39, [right, 0.275, 0.002], { depth: 0.9 }),
      // The trouser break: a short wider cuff that falls over the shoe.
      tube(0.05, 0.056, 0.055, [left, 0.105, 0.004], { depth: 1.02 }),
      tube(0.05, 0.056, 0.055, [right, 0.105, 0.004], { depth: 1.02 }),
    ]),
    shoes: merge([
      box([0.104, 0.062, 0.205], [left, 0.062, 0.042]),
      box([0.104, 0.062, 0.205], [right, 0.062, 0.042]),
      ball(0.05, [left, 0.058, 0.138], [1.02, 0.84, 0.9], 10),
      ball(0.05, [right, 0.058, 0.138], [1.02, 0.84, 0.9], 10),
      box([0.111, 0.02, 0.235], [left, 0.012, 0.05]),
      box([0.111, 0.02, 0.235], [right, 0.012, 0.05]),
      // Heel block: reads as a sole line from the side.
      box([0.09, 0.026, 0.07], [left, 0.026, -0.045]),
      box([0.09, 0.026, 0.07], [right, 0.026, -0.045]),
    ]),
    torso: merge([
      // Jacket body: waist, chest, then the shoulders the sleeves hang from.
      tube(0.108, 0.098, 0.32, [0, 1.06, 0], { depth: 0.66 }),
      tube(0.131, 0.106, 0.3, [0, 1.29, 0], { depth: 0.66 }),
      // Hem, so the jacket ends above the hips instead of melting into them.
      tube(0.104, 0.114, 0.06, [0, 0.95, 0], { depth: 0.7 }),
      ball(0.057, [-0.143, 1.388, 0], [1, 0.92, 0.9], 10),
      ball(0.057, [0.143, 1.388, 0], [1, 0.92, 0.9], 10),
      // Collar: a ring around the neck, lower than the jaw so the neck shows.
      tube(0.052, 0.066, 0.05, [0, 1.434, -0.004], { depth: 0.92 }),
      // Sleeves, tapered and bent a few degrees at the elbow.
      capsule(0.045, 0.2, [-0.174, 1.29, 0], { tilt: 0.08, depth: 0.95 }),
      capsule(0.045, 0.2, [0.174, 1.29, 0], { tilt: -0.08, depth: 0.95 }),
      capsule(0.04, 0.18, [-0.196, 1.062, 0.006], { tilt: 0.04, depth: 0.95 }),
      capsule(0.04, 0.18, [0.196, 1.062, 0.006], { tilt: -0.04, depth: 0.95 }),
      // Cuffs.
      tube(0.044, 0.041, 0.048, [-0.205, 0.962, 0.006], { depth: 1 }),
      tube(0.044, 0.041, 0.048, [0.205, 0.962, 0.006], { depth: 1 }),
    ]),
    head: merge([
      // Neck, then jaw and cranium as two volumes. One sphere for a head is
      // exactly the silhouette that reads as a toy.
      tube(0.048, 0.056, 0.1, [0, 1.452, 0], { depth: 0.95 }),
      headGeometry(),
      // Ears, kept as two small volumes: a sculpted ear is not worth the
      // triangles when a lock of hair covers half of it.
      ball(0.019, [-0.103, 1.568, -0.014], [0.32, 1.05, 0.6], 8),
      ball(0.019, [0.103, 1.568, -0.014], [0.32, 1.05, 0.6], 8),
      // Hands, in skin rather than sleeve colour.
      ball(0.045, [-0.208, 0.9, 0.012], [0.62, 1.06, 0.8], 10),
      ball(0.045, [0.208, 0.9, 0.012], [0.62, 1.06, 0.8], 10),
      ball(0.018, [-0.232, 0.924, 0.032], [0.7, 1.1, 0.7], 8),
      ball(0.018, [0.232, 0.924, 0.032], [0.7, 1.1, 0.7], 8),
    ]),
    hairs: [
      // Short: a cap over the crown, a mass at the back of the skull, and a
      // little volume on top. The cap's cut sits above the brow so the face
      // stays open; the back mass carries the hairline down the nape.
      merge([
        cap(0.101, [0, SKULL_Y + 0.003, -0.007], [1.035, 1.0, 1.045], Math.PI * 0.4, 18),
        ball(0.088, [0, 1.566, -0.03], [1.02, 1.06, 0.82], 10),
      ]),
      // Shoulder length: cap plus a sheet down the back.
      merge([
        cap(0.102, [0, SKULL_Y + 0.003, -0.009], [1.045, 1.0, 1.05], Math.PI * 0.42, 18),
        ball(0.09, [0, 1.562, -0.036], [1.04, 1.1, 0.86], 10),
        tube(0.092, 0.082, 0.3, [0, 1.41, -0.086], { depth: 0.58 }),
        ball(0.084, [0, 1.268, -0.084], [1.04, 0.55, 0.6], 8),
      ]),
      // Tied back: tight cap with a knot behind the head.
      merge([
        cap(0.1, [0, SKULL_Y + 0.003, -0.007], [1.02, 0.97, 1.025], Math.PI * 0.38, 18),
        ball(0.086, [0, 1.57, -0.028], [1.0, 1.04, 0.8], 10),
        ball(0.042, [0, 1.596, -0.106], [1, 0.98, 0.9], 8),
      ]),
    ],
  };
  growHead(parts.head);
  parts.hairs.forEach(growHead);
  return parts;
}

function seeded(index, salt) {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * A stand of figures.
 * @param {{count:number, seed?:number, coats?:string[], trousers?:string[], skins?:string[], hairs?:string[], shoes?:string[]}} options
 */
export function createCrowd({
  count,
  seed = 1,
  coats = CROWD_COATS,
  trousers = CROWD_TROUSERS,
  skins = CROWD_SKINS,
  hairs = CROWD_HAIRS,
  shoes = CROWD_SHOES,
} = {}) {
  const geometry = figureGeometry();
  const heights = new Float32Array(count);
  const girths = new Float32Array(count);
  const styles = new Uint8Array(count);
  const hairSlots = new Uint32Array(count);
  const hairPrefix = Array.from({ length: HAIR_STYLES }, () => new Uint32Array(count + 1));
  for (let index = 0; index < count; index += 1) {
    heights[index] = 0.955 + seeded(index, seed) * 0.115;
    girths[index] = 0.93 + seeded(index, seed + 17) * 0.16;
    const worn = Math.floor(seeded(index, seed + 31) * HAIR_STYLES) % HAIR_STYLES;
    styles[index] = worn;
    hairSlots[index] = hairPrefix[worn][index];
    hairPrefix.forEach((prefix, style) => {
      prefix[index + 1] = prefix[index] + Number(style === worn);
    });
  }
  const make = (part, roughness, metalness = 0.02, capacity = count) => {
    const mesh = new THREE.InstancedMesh(
      part,
      new THREE.MeshStandardMaterial({
        color: '#ffffff', roughness, metalness, vertexColors: Boolean(part.getAttribute('color')),
      }),
      capacity,
    );
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  };

  const legs = make(geometry.legs, 0.88);
  const shoeMesh = make(geometry.shoes, 0.62, 0.05);
  const torso = make(geometry.torso, 0.8);
  const head = make(geometry.head, 0.72);
  // Reserve exactly the actors who wear each style. Zero-scale instances
  // were invisible but still submitted every vertex of two unused hairstyles
  // per person, including both main-street crowds around the Vault.
  const hairMeshes = geometry.hairs.map((part, style) => {
    const mesh = make(part, 0.94, 0.02, hairPrefix[style][count]);
    mesh.name = `crowd-hair-${style}`;
    mesh.visible = false;
    return mesh;
  });
  const face = make(growHead(faceGeometry()), 0.78, 0);
  face.name = 'crowd-sculpted-features';
  const bodyMeshes = [legs, shoeMesh, torso, head, face];
  const meshes = [legs, shoeMesh, torso, head, ...hairMeshes, face];

  const dummy = new THREE.Object3D();
  // Rotate a complete palette cycle per crowd. A fixed stride of three
  // sampled only two of the six default tones.
  const skinOffset = Math.floor(seeded(0, seed + 43) * skins.length);

  for (let index = 0; index < count; index += 1) {
    legs.setColorAt(index, new THREE.Color(trousers[index % trousers.length]));
    shoeMesh.setColorAt(index, new THREE.Color(shoes[index % shoes.length]));
    torso.setColorAt(index, new THREE.Color(coats[index % coats.length]));
    const skin = new THREE.Color(skins[(index + skinOffset) % skins.length]);
    head.setColorAt(index, skin);
    // Hair colour is drawn from a different stride so a dark coat does not
    // imply a dark head, and so neighbouring figures rarely match.
    const hairColour = new THREE.Color(hairs[(index * 5 + 2) % hairs.length]);
    hairMeshes[styles[index]].setColorAt(hairSlots[index], hairColour);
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
      if (index < 0 || index >= count) return;
      const overall = scale ?? heights[index] ?? 1;
      const girth = girths[index] ?? 1;
      dummy.position.set(x, lift, z);
      dummy.rotation.set(0, heading, 0);
      // Shoulder width varies independently of height: two people the same
      // height still read as two people.
      dummy.scale.set(overall * girth, overall, overall * girth);
      dummy.updateMatrix();
      for (const mesh of bodyMeshes) mesh.setMatrixAt(index, dummy.matrix);
      hairMeshes[styles[index]].setMatrixAt(hairSlots[index], dummy.matrix);
    },
    setVisible(visible) {
      const value = Math.max(0, Math.min(count, Math.round(visible)));
      for (const mesh of bodyMeshes) mesh.count = value;
      hairMeshes.forEach((mesh, style) => {
        mesh.count = hairPrefix[style][value];
        mesh.visible = mesh.count > 0;
      });
    },
    flush() {
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
