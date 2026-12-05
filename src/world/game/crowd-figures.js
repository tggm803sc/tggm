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
 *   face   one curved patch carrying a canvas face: brows, lidded eyes with
 *          iris, pupil and catchlight, nose shadow, lips. Instance colour tints
 *          it to the same skin as the head, so the features survive every tone.
 *   hair   three silhouettes (short, shoulder-length, tied back), one instanced
 *          mesh each, chosen per person from the same seed that picks height.
 *
 * Figures are authored feet-at-zero in metres, then placed with one matrix per
 * person. Per-instance colour supplies coat, trousers, shoes, skin and hair
 * variety; height and girth vary per index so a crowd is not a chorus line.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CROWD_COATS = ['#5a2c39', '#2c3b4a', '#6a4a2c', '#3a2d50', '#283b35', '#4a2424', '#3d3f4a'];
export const CROWD_TROUSERS = ['#1a1d24', '#22252d', '#2a2118', '#161a20', '#2b2f38'];
export const CROWD_SKINS = ['#c99572', '#a9724f', '#7d5335', '#e0b58c', '#5b3a29', '#8f6046'];
export const CROWD_HAIRS = ['#1b1512', '#2c2018', '#4a3222', '#6b4a2c', '#14100f', '#3d2b1e', '#8a7250'];
export const CROWD_SHOES = ['#15171b', '#221c18', '#2b2b30', '#1a1414', '#332a24'];

/** Head centre and the sphere the face patch conforms to. Kept in one place. */
const HEAD_Y = 1.575;
const SKULL_Y = 1.588;
const SKULL_Z = -0.004;
const SKULL_RADIUS = 0.097;
const SKULL_Y_SCALE = 1.09;
const SKULL_Z_SCALE = 1.01;
/** How far the face patch floats above the skull, in metres. */
const FACE_LIFT = 0.005;
const HAIR_STYLES = 3;

/**
 * In a headless test there is no canvas. The face texture then returns null and
 * the crowd builds without a face patch instead of throwing, which is what the
 * room, queue and pavement code all rely on during the test run.
 */
const HAS_CANVAS = typeof document !== 'undefined' && typeof document.createElement === 'function';
let FACE_TEXTURE = null;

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
 * One canvas face, shared by every figure. White skin so the per-instance
 * colour supplies the tone; only the features are drawn in.
 */
function faceTexture() {
  if (FACE_TEXTURE !== null) return FACE_TEXTURE;
  if (!HAS_CANVAS) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 144);

  // Cheek and jaw shading: a face is not a flat decal.
  const shade = ctx.createRadialGradient(64, 62, 18, 64, 66, 78);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(0.72, 'rgba(90,58,44,0.05)');
  shade.addColorStop(1, 'rgba(70,44,34,0.16)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 128, 144);

  const eye = (cx) => {
    // Socket shadow, sclera, iris, pupil, catchlight, upper lid.
    ctx.beginPath();
    ctx.ellipse(cx, 66, 16, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(92,62,48,0.22)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, 66, 12, 6.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f3ece4';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, 66.5, 5.6, 0, Math.PI * 2);
    ctx.fillStyle = '#3b2c22';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, 66.5, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0c0a09';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - 1.8, 64.4, 1.35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 12.5, 67.4);
    ctx.quadraticCurveTo(cx, 58.6, cx + 12.5, 67.4);
    ctx.strokeStyle = 'rgba(48,32,24,0.72)';
    ctx.lineWidth = 2.1;
    ctx.stroke();
    // Brow, arching outward-up: a straight bar reads angry at any distance.
    ctx.beginPath();
    ctx.moveTo(cx - 14, 52);
    ctx.quadraticCurveTo(cx - 2, 45.5, cx + 13, 50.5);
    ctx.strokeStyle = 'rgba(52,36,27,0.9)';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  };
  eye(40);
  eye(88);

  // Nose: bridge shadow plus two nostril dabs.
  ctx.beginPath();
  ctx.moveTo(60, 70);
  ctx.quadraticCurveTo(57, 84, 53, 90);
  ctx.strokeStyle = 'rgba(96,62,46,0.24)';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(56, 92, 2.6, 1.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(70,44,34,0.5)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(72, 92, 2.6, 1.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(70,44,34,0.5)';
  ctx.fill();

  // Mouth: two lips with a darker seam, a slightly heavier lower lip.
  ctx.beginPath();
  ctx.moveTo(48, 108);
  ctx.quadraticCurveTo(64, 100.5, 80, 108);
  ctx.quadraticCurveTo(64, 114, 48, 108);
  ctx.fillStyle = 'rgba(150,80,74,0.85)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(49, 108.5);
  ctx.quadraticCurveTo(64, 116, 79, 108.5);
  ctx.quadraticCurveTo(64, 118, 49, 108.5);
  ctx.fillStyle = 'rgba(126,62,58,0.8)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(48, 108);
  ctx.quadraticCurveTo(64, 111, 80, 108);
  ctx.strokeStyle = 'rgba(60,30,28,0.6)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Feather the patch into the skull. A rectangular face decal leaves four
  // visible edges on the cheeks and forehead, which is a stronger tell than any
  // missing detail; an oval falloff reads as skin from every angle.
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(64, 72, 34, 64, 72, 70);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.76, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 128, 144);
  ctx.globalCompositeOperation = 'source-over';

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  FACE_TEXTURE = texture;
  return texture;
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

/**
 * The face patch: a plane bent onto the skull's surface, so it sits on the face
 * instead of hovering in front of it.
 */
function faceGeometry() {
  const geometry = new THREE.PlaneGeometry(0.118, 0.132, 6, 8);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    // Absolute head space, and projected onto the *same ellipsoid as the skull*
    // plus a few millimetres. A flat card sinks its corners into the cheeks and
    // loses the outer eye corners; a sphere of the wrong radius either sinks or
    // floats. This is the skull's own surface, lifted.
    const y = position.getY(i) + HEAD_Y;
    const dy = (y - SKULL_Y) / SKULL_Y_SCALE;
    const inside = SKULL_RADIUS * SKULL_RADIUS - x * x - dy * dy;
    const surface = Math.sqrt(Math.max(0.0004, inside)) * SKULL_Z_SCALE;
    position.setXYZ(i, x, y, SKULL_Z + surface + FACE_LIFT);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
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
  const make = (part, roughness, metalness = 0.02) => {
    const mesh = new THREE.InstancedMesh(
      part,
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness, metalness }),
      count,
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
  const hairMeshes = geometry.hairs.map((part) => make(part, 0.94));
  const meshes = [legs, shoeMesh, torso, head, ...hairMeshes];

  // The face patch only exists when a canvas does: a white untextured quad over
  // the face would be worse than no face at all.
  const texture = faceTexture();
  let face = null;
  if (texture) {
    face = new THREE.InstancedMesh(
      // Same growth as the head, so the patch stays on the face it belongs to.
      growHead(faceGeometry()),
      new THREE.MeshStandardMaterial({
        map: texture,
        // A hair under a unit tint: the patch is flatter than the skull around
        // it, so it catches a little more light and needs blending down.
        color: '#f0edea',
        roughness: 0.78,
        metalness: 0,
        transparent: true,
        alphaTest: 0.18,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      count,
    );
    face.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    face.frustumCulled = false;
    face.count = 0;
    meshes.push(face);
  }

  const dummy = new THREE.Object3D();
  const hidden = new THREE.Object3D();
  hidden.scale.setScalar(0);
  hidden.updateMatrix();
  const heights = new Float32Array(count);
  const girths = new Float32Array(count);
  const styles = new Uint8Array(count);

  for (let index = 0; index < count; index += 1) {
    heights[index] = 0.955 + seeded(index, seed) * 0.115;
    girths[index] = 0.93 + seeded(index, seed + 17) * 0.16;
    styles[index] = Math.floor(seeded(index, seed + 31) * HAIR_STYLES) % HAIR_STYLES;
    legs.setColorAt(index, new THREE.Color(trousers[index % trousers.length]));
    shoeMesh.setColorAt(index, new THREE.Color(shoes[index % shoes.length]));
    torso.setColorAt(index, new THREE.Color(coats[index % coats.length]));
    const skin = new THREE.Color(skins[(index * 3 + 1) % skins.length]);
    head.setColorAt(index, skin);
    face?.setColorAt(index, skin);
    // Hair colour is drawn from a different stride so a dark coat does not
    // imply a dark head, and so neighbouring figures rarely match.
    const hairColour = new THREE.Color(hairs[(index * 5 + 2) % hairs.length]);
    hairMeshes.forEach((mesh) => mesh.setColorAt(index, hairColour));
    // Hair style is fixed per person, so the unused styles are parked at zero
    // scale for good. place() only has to write the one that is worn.
    hairMeshes.forEach((mesh, style) => {
      if (style !== styles[index]) mesh.setMatrixAt(index, hidden.matrix);
    });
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
      for (const mesh of meshes) mesh.setMatrixAt(index, dummy.matrix);
      const worn = styles[index] ?? 0;
      hairMeshes.forEach((mesh, style) => {
        if (style !== worn) mesh.setMatrixAt(index, hidden.matrix);
      });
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
