import { resolveDrip } from '../avatar/drip.js';
import { buildAvatarHair, buildAvatarHeadwear, buildAvatarInk } from './avatar-grooming-mesh.js';
/**
 * Studio 2026 — the player character builder.
 *
 * A parametric human assembled from sculpted geometry rather than a low-poly
 * kit: a deformed skull with brow, cheek, jaw and socket shapes, separate nose
 * bridge/tip/ala, lidded eyes with iris and pupil, lips, ears, layered hair and
 * clothing cut for the same body. Every look is still parameters, so the same
 * profile rebuilds the same person in the creator, the street, a venue and the
 * van.
 *
 * Honest scope: this is a stylised-realistic human built from geometry and PBR
 * materials. It is not a photogrammetry scan and is not presented as photoreal.
 * The authored Quaternius outfits remain in the project as NPC and distant-crowd
 * LOD; the player is this figure.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bindOpeningSurface } from './opening-character-pbr.js';
import { buildFaceMarks, sculptSkinColor } from '../avatar/studio-face-surfaces.js';
import {
  APPEARANCE,
  avatarOutfitId,
  defaultAvatarConfig,
  resolveAvatarPalette,
  resolveFaceExpression,
  resolveFaceRig,
} from '../avatar-config.js';

import { STUDIO_APPEARANCE } from "../avatar-config.js";

/** One shared option list with the save layer; ids cannot drift. */
export const STUDIO_2026 = { id: "studio-2026", label: "Studio 2026", ...STUDIO_APPEARANCE };

const FACE_PRESETS = {
  oval: { width: 1, depth: 1, jaw: 0.18, chin: 1, cheek: 0.1, brow: 1, socket: 1, forehead: 0.2 },
  angular: { width: 1.02, depth: 1.02, jaw: 0.34, chin: 1.15, cheek: 0.22, brow: 1.25, socket: 1.15, forehead: 0.1 },
  round: { width: 1.07, depth: 1.04, jaw: 0.04, chin: 0.8, cheek: 0.28, brow: 0.8, socket: 0.85, forehead: 0.35 },
  long: { width: 0.94, depth: 0.98, jaw: 0.22, chin: 1.05, cheek: 0.08, brow: 1.05, socket: 1, forehead: 0.05 },
  square: { width: 1.06, depth: 1.03, jaw: 0.4, chin: 1.2, cheek: 0.16, brow: 1.2, socket: 1.05, forehead: 0.15 },
};

const FINISH = {
  matte: { roughness: 0.74, sheen: 0.06, clearcoat: 0.02 },
  satin: { roughness: 0.62, sheen: 0.2, clearcoat: 0.04 },
  glow: { roughness: 0.52, sheen: 0.32, clearcoat: 0.08 },
};

/*
 * Every hairstyle id in the wardrobe maps onto one of the seven built shapes.
 * Before this table was complete, 17 of the 24 offered styles fell through to
 * `short`, so choosing pixie, bob, braids or cornrows produced the same head —
 * the creator said the option applied and the geometry disagreed.
 */
const HAIR_STYLE = {
  crop: 'short',
  fade: 'fade',
  buzz: 'fade',
  crew: 'short',
  pixie: 'short',
  undercut: 'fade',
  bob: 'waves',
  lob: 'waves',
  'textured-crop': 'curls',
  'side-part': 'short',
  shag: 'waves',
  curls: 'curls',
  waves: 'waves',
  'straight-long': 'waves',
  'wavy-long': 'waves',
  'curly-long': 'curls',
  locs: 'locs',
  braids: 'locs',
  cornrows: 'locs',
  'twist-out': 'curls',
  frohawk: 'curls',
  bun: 'bun',
  ponytail: 'bun',
  bald: 'none',
};

/**
 * The facial-hair ids the wardrobe offers, and what each one is made of.
 *
 * The catalogue has eight ids; the builder used to recognise four of them
 * (`stubble`, `beard`, `goatee`, `clean`), so short-beard, full-beard,
 * mustache, chin-strap and designer-stubble all rendered a clean face while the
 * creator showed the option as applied. Every id is mapped here, and the set is
 * exported so a test can hold the builder to the catalogue.
 */
export const FACIAL_HAIR_STYLES = Object.freeze({
  clean: { jaw: 0, chin: 0, moustache: 0, opacity: 0 },
  stubble: { jaw: 0.3, chin: 0, moustache: 0, opacity: 0.32 },
  'designer-stubble': { jaw: 0.34, chin: 0.2, moustache: 0, opacity: 0.38 },
  'short-beard': { jaw: 0.78, chin: 0.7, moustache: 0.55, opacity: 0.9 },
  'full-beard': { jaw: 1, chin: 1, moustache: 1, opacity: 0.96 },
  goatee: { jaw: 0, chin: 1, moustache: 0.85, opacity: 0.95 },
  mustache: { jaw: 0, chin: 0, moustache: 1, opacity: 0.95 },
  'chin-strap': { jaw: 0.46, chin: 0.85, moustache: 0, opacity: 0.9 },
});

/**
 * Anthropometric proportions, in metres, from the look parameters.
 *
 * Exported because three different systems need the same numbers: the builder
 * places the skeleton with them, the fit inspector checks the result against
 * them, and the motion engine needs the hip height and limb lengths to solve a
 * pose. Duplicating this maths per system is how the head count and the eye
 * height drift apart between the creator and the street.
 *
 * Documented directions, held by `test/character-reality-2026.test.js`:
 *   - female shoulder-to-hip ratio is narrower than male
 *   - female leg-to-height ratio is longer than male
 *   - a taller figure keeps the head count, it does not stretch the head
 */
export function studioProportions({ H, build = 1, sex = 'male', face = FACE_PRESETS.oval, wingspanScale=1 } = {}) {
  const height = Number(H) || 1.76;
  const bulk = clamp(Number(build) || 1, 0.8, 1.25);
  const headH = height * 0.142;
  const headW = headH * (sex === 'female' ? 0.64 : 0.68) * face.width;
  const headD = headH * 0.84 * face.depth;
  const legLength = height * (sex === 'female' ? 0.53 : 0.52);
  const torsoLength = height * 0.295;
  const neckLength = height * 0.03;
  const shoulderW = height * (sex === 'female' ? 0.215 : 0.236) * bulk;
  const hipW = height * (sex === 'female' ? 0.2 : 0.182) * bulk;
  const armLength = height * 0.36 * clamp(Number(wingspanScale)||1,.90,1.10);
  return {
    height,
    build: bulk,
    sex,
    headH,
    headW,
    headD,
    legLength,
    torsoLength,
    neckLength,
    shoulderW,
    hipW,
    armLength,
    headCount: height / headH,
    shoulderHipRatio: shoulderW / hipW,
    legRatio: legLength / height,
    armRatio: armLength / height,
    hipHeight: legLength,
  };
}

/**
 * Facial hair built from the style id: a jaw shell, a chin patch and a
 * moustache, each with its own coverage number. Every child is named so the fit
 * inspector and the tests can see which style produced what.
 *
 * Geometry only — no texture and no alpha cards. Stubble is the same jaw shell
 * at a low opacity, which is how it reads at gameplay distance without a second
 * material per face.
 */
function buildFacialHair({ style, headW, headH, headD, materials, jawPivot, group }) {
  const coverage = FACIAL_HAIR_STYLES[style];
  if (!coverage || coverage.opacity <= 0) return null;
  const beardColor = new THREE.MeshStandardMaterial({
    color: mixColor(materials.hairColor, materials.skinColor, 0.18),
    roughness: 0.86,
    metalness: 0.02,
    transparent: coverage.opacity < 1,
    opacity: coverage.opacity,
  });
  const root = new THREE.Group();
  root.name = `studio-facial-hair-${style}`;
  if (coverage.jaw > 0) {
    const jawShell = new THREE.Mesh(
      new THREE.SphereGeometry(headW * 0.5, 24, 16, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.3),
      beardColor,
    );
    jawShell.name = `studio-facial-hair-jaw-${style}`;
    jawShell.scale.set(1.015, 1 + coverage.jaw * 0.03, 1.015);
    jawShell.position.y = -headH * (0.035 + (1 - coverage.jaw) * 0.02);
    root.add(jawShell);
  }
  if (coverage.chin > 0) {
    const chin = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.16, 14, 10), beardColor);
    chin.name = `studio-facial-hair-chin-${style}`;
    chin.scale.set(1.1, 0.55 * (0.6 + coverage.chin * 0.6), 0.7);
    chin.position.set(0, -headH * 0.16, headD * 0.36);
    jawPivot.add(chin);
  }
  if (coverage.moustache > 0) {
    const moustache = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.12, 14, 8), beardColor);
    moustache.name = `studio-facial-hair-moustache-${style}`;
    moustache.scale.set(1, 0.26 * (0.7 + coverage.moustache * 0.5), 0.5);
    moustache.position.set(0, -headH * 0.185, headD * 0.428);
    root.add(moustache);
  }
  group.add(root);
  return root;
}

/**
 * One deterministic look for a seeded NPC.
 *
 * The same seed always produces the same person: the district cast is spawned
 * from stable ids, and a resident who changes face between two loads is a bug
 * the player can see. Every field comes from the existing appearance lists — no
 * new parameter set — so an NPC is indistinguishable from a hand-authored
 * avatar once built.
 */
export function buildNpcLook(seed, { role = 'city-resident' } = {}) {
  const text = String(seed ?? '').trim() || 'resident';
  const random = rngFrom(text);
  const pick = (list) => list[Math.floor(random() * list.length) % list.length];
  const avatar = defaultAvatarConfig({
    name: `Resident ${text.slice(0, 6)}`,
    bodyType: pick(APPEARANCE.bodyTypes).id,
    skin: pick(APPEARANCE.skinTones).id,
    hair: pick(APPEARANCE.hairStyles).id,
    hairColor: pick(APPEARANCE.hairColors).id,
    outfit: pick(APPEARANCE.outfits).id,
    accessory: pick(APPEARANCE.accessories).id,
    face: pick(STUDIO_2026.face).id,
    eyes: pick(STUDIO_2026.eyes).id,
    brow: pick(STUDIO_2026.brow).id,
    facialHair: pick(STUDIO_2026.facialHair).id,
    skinFinish: pick(STUDIO_2026.skinFinish).id,
    heightScale: Number((0.94 + random() * 0.12).toFixed(3)),
    buildScale: Number((0.9 + random() * 0.2).toFixed(3)),
  });
  return { seed: text, role, avatar };
}

const rngFrom = (seedText) => {
  let seed = 2166136261;
  for (let i = 0; i < String(seedText).length; i += 1) {
    seed ^= String(seedText).charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  return () => {
    seed += 0x6d2b79f5;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const gauss = (x, width) => Math.exp(-(x * x) / (2 * width * width));

/** Mix two hex colours; used for lip, skin and hair tone variation. */
export function mixColor(a, b, t) {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return `#${ca.lerp(cb, clamp(t, 0, 1)).getHexString()}`;
}

function studioMaterial(color, options = {}) {
  // Cloth reads as fabric rather than painted plastic when it has a sheen
  // lobe and picks up the studio environment; a plain StandardMaterial under
  // three lights looked flat next to the licensed GLB bodies.
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.78,
    metalness: 0.02,
    sheen: 0.18,
    sheenRoughness: 0.9,
    sheenColor: new THREE.Color('#ffffff'),
    envMapIntensity: 0.85,
    ...options,
  });
}

/* ------------------------------------------------------- micro detail --- */

// Skin albedo is cached and optional in non-browser geometry tests.
const HAS_CANVAS = typeof document !== 'undefined' && typeof document.createElement === 'function';

function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Where the hair stops and the face begins, as a function of azimuth. */
function hairlineY(theta, headH, style = 'short') {
  const c = Math.cos(theta);
  const side = Math.abs(Math.sin(theta));
  let base;
  // At the temples the line sits above the brow; a base of 0.02 put the hair
  // edge level with the eyes and swallowed the ears and the forehead.
  if (c >= 0) base = 0.11 + 0.14 * Math.pow(c, 1.7);
  else base = 0.11 - 0.52 * Math.pow(-c, 0.85);
  // Temple recession: a straight hairline across the forehead is the single
  // strongest tell that a head was assembled from a sphere.
  base += 0.035 * Math.exp(-Math.pow((side - 0.74) / 0.2, 2));
  if (style === 'fade') base += 0.055 * Math.pow(side, 2);
  if (style === 'bun' || style === 'locs' || style === 'waves') base -= 0.02;
  return base * headH;
}

/**
 * Deform a sphere into a skull. Everything is in metres: the head is roughly
 * 13% of body height (a real human head is 1/7.5 of standing height).
 */
function buildHeadGeometry({ headW, headH, headD, face, rig, detail = 34 }) {
  const geometry = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.8));
  const position = geometry.attributes.position;
  const halfW = headW / 2;
  const halfH = headH / 2;
  const halfD = headD / 2;
  for (let i = 0; i < position.count; i += 1) {
    let x = position.getX(i) * halfW;
    let y = position.getY(i) * halfH;
    let z = position.getZ(i) * halfD;
    const nx = x / halfW;
    const ny = y / halfH;
    const ax = Math.abs(nx);
    const front = clamp((z / halfD + 0.15) / 0.9, 0, 1);
    const facePlane = front * clamp(1 - ax / 0.92, 0, 1);

    // Jaw and chin: narrow the lower third, project the chin forward.
    const jaw = ny < 0 ? Math.pow(clamp(-ny / 0.95, 0, 1), 1.35) : 0;
    x *= 1 - jaw * face.jaw * (rig?.jawWidth || 1);
    // A chin is two controls, not one: how wide the point is, and how far the
    // jaw drops to reach it.
    x *= 1 + ((rig?.chinWidth || 1) - 1) * jaw * 0.9;
    y -= ((rig?.chinHeight || 1) - 1) * halfH * 0.28 * jaw;
    z *= 1 - jaw * 0.06;
    z += front * jaw * face.chin * 0.008;

    // Cheekbones and temples.
    x *= 1 + face.cheek * (rig?.cheek || 1) * gauss(ny + 0.08, 0.18) * (0.55 + front * 0.45);
    // Forehead width and height: the two knobs a face-reader looks at first.
    x *= 1 + ((rig?.foreheadWidth || 1) - 1) * 0.8 * gauss(ny - 0.5, 0.28) * (0.4 + front * 0.6);
    x *= 1 - 0.035 * gauss(ny - 0.52, 0.16);
    // Narrow the cranium above the ears: an evenly scaled sphere reads as an
    // egg no matter how good the face below it is.
    x *= 1 - 0.085 * gauss(ny - 0.58, 0.24);

    // Brow ridge and eye sockets.
    z += front * face.brow * (rig?.browRidge || 1) * 0.0085 * gauss(ny - 0.3, 0.075);
    const socketX = ax - 0.42;
    z -= front * face.socket * 0.0105 * gauss(socketX, 0.16) * gauss(ny - 0.14, 0.1);

    // Forehead slope and the flat plane above the brows. `foreheadHeight`
    // moves where that slope starts, so a tall forehead is not just a stretched
    // face: the whole upper third gains room above the brow.
    const foreheadStart = 0.36 / (rig?.foreheadHeight || 1);
    if (ny > foreheadStart) z *= 1 - face.forehead * 0.09 * ((ny - foreheadStart) / (1 - foreheadStart));
    z *= 1 + 0.018 * gauss(ny - 0.02, 0.3) * front;

    // A human face is planes, not a ball: flatten the cheeks toward the
    // frontal plane so a raking light shows a cheek rather than a curve.
    z -= front * 0.006 * facePlane * gauss(ny + 0.05, 0.34);

    // Cheekbone (zygomatic): lift the lateral face, with a soft hollow below.
    const zygomatic = gauss(ny + 0.03, 0.1) * gauss(ax - 0.68, 0.15);
    x += Math.sign(nx) * halfW * 0.03 * zygomatic;
    z += front * halfD * 0.022 * zygomatic;
    z -= front * halfD * 0.016 * gauss(ny + 0.27, 0.11) * gauss(ax - 0.6, 0.17);

    // Mandible: a defined jaw angle, not a cone tapering to the chin.
    const mandible = gauss(ny + 0.52, 0.13) * gauss(ax - 0.82, 0.15);
    x += Math.sign(nx) * halfW * 0.022 * mandible;

    // Chin (mental protuberance). The mentolabial crease, the philtrum ridges
    // and the nasolabial folds were cut in the stylised pass: at this polygon
    // budget they read as dents pressed into a cartoon face, not as anatomy.
    z += front * halfD * 0.02 * gauss(ny + 0.82, 0.12) * gauss(nx, 0.3);

    // Bridge of the nose, continuous with the brow. Its width is a control, so a
    // wide bridge widens without the tip moving with it.
    z += front * halfD * 0.015 * gauss(nx, 0.055 * (rig?.noseBridgeWidth || 1)) * gauss(ny - 0.02, 0.17);

    // Slight occipital bulge, so the back of the head is not spherical.
    if (z < 0) z *= 1.035;

    position.setXYZ(i, x, y, z);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function addMesh(group, geometry, material, position, { shadow = true } = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  if (position) mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  group.add(mesh);
  return mesh;
}

/** A curved tube for a brow or a strand of hair. */
function curveTube(points, radius, material, segments = 12, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, radial, false), material);
}

const IRIS_TEXTURES = new Map();

/** Radial iris fibres and a dark limbal ring, as a grey mask the colour tints. */
function irisTexture() {
  if (IRIS_TEXTURES.has('iris')) return IRIS_TEXTURES.get('iris');
  if (!HAS_CANVAS) {
    IRIS_TEXTURES.set('iris', null);
    return null;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    IRIS_TEXTURES.set('iris', null);
    return null;
  }
  ctx.fillStyle = '#5c5c5c';
  ctx.fillRect(0, 0, size, size);
  const c = size / 2;
  const random = rngFrom('iris');
  // Fibres run from the pupil out to the ring, not across the whole disc.
  for (let i = 0; i < 150; i += 1) {
    const angle = random() * Math.PI * 2;
    const inner = 16 + random() * 6;
    const outer = 46 + random() * 12;
    const shade = 95 + Math.round(random() * 120);
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},${0.35 + random() * 0.5})`;
    ctx.lineWidth = 0.7 + random() * 1.5;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(angle) * inner, c + Math.sin(angle) * inner);
    ctx.lineTo(c + Math.cos(angle) * outer, c + Math.sin(angle) * outer);
    ctx.stroke();
  }
  // Collarette: a lighter ring where the iris folds.
  ctx.strokeStyle = 'rgba(210,210,210,0.4)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(c, c, 28, 0, Math.PI * 2);
  ctx.stroke();
  // Limbal ring.
  ctx.strokeStyle = 'rgba(20,20,22,0.85)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(c, c, 57, 0, Math.PI * 2);
  ctx.stroke();
  // Pupil.
  ctx.fillStyle = '#06070a';
  ctx.beginPath();
  ctx.arc(c, c, 20, 0, Math.PI * 2);
  ctx.fill();
  // Wet catchlight, baked into the iris rather than added as a mesh. The head
  // triangle budget is 9,500 and already 9,256 used, so the read that makes an
  // eye alive has to come from the texture, not another sphere. It sits high
  // and slightly inboard, the way a room light lands on a real cornea.
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.arc(c - 15, c - 17, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(c + 13, c + 14, 3, 0, Math.PI * 2);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  IRIS_TEXTURES.set('iris', texture);
  return texture;
}

const SKIN_TEXTURES = new Map();

/**
 * A skin tone map, not a pore map. The stylised pass cut pore normal maps on
 * purpose; what a closeup still cannot forgive is a face made of one flat
 * value, so this adds low-contrast warmth and blotching that survives at
 * gameplay distance. Multiplied by the palette colour, so every skin tone in
 * the cast keeps its identity instead of being tinted toward one reference.
 */
function skinToneTexture(tone) {
  const key = String(tone || 'default');
  if (SKIN_TEXTURES.has(key)) return SKIN_TEXTURES.get(key);
  if (!HAS_CANVAS) {
    SKIN_TEXTURES.set(key, null);
    return null;
  }
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    SKIN_TEXTURES.set(key, null);
    return null;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  const random = rngFrom(`skin:${key}`);
  // Broad warm/cool patches, then fine mottling. Both are deliberately weak:
  // anything stronger reads as a rash rather than skin.
  for (let i = 0; i < 70; i += 1) {
    const x = random() * size;
    const y = random() * size;
    const r = 6 + random() * 26;
    const warm = random() > 0.42;
    const alpha = 0.018 + random() * 0.03;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, warm ? `rgba(255,214,196,${alpha})` : `rgba(190,170,170,${alpha})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 2600; i += 1) {
    const shade = 232 + Math.round(random() * 23);
    ctx.fillStyle = `rgba(${shade},${shade - 4},${shade - 6},${0.05 + random() * 0.08})`;
    ctx.fillRect(random() * size, random() * size, 1 + random() * 1.6, 1 + random() * 1.6);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  SKIN_TEXTURES.set(key, texture);
  return texture;
}

function buildEye({ side, eyeColors, skinMat, headW, headD, spacing = 1, size = 1, lod = 0, physicalCornea = false }) {
  const eye = new THREE.Group();
  // Palpebral opening, not eyeball: the aperture this ring cuts is what reads
  // as an eye, and at 0.062 the face had two beads in a wide expanse of cheek.
  const r = headW * 0.07 * size;
  const x = side * headW * 0.222 * spacing;
  const y = headW * 0.016;
  // Set back into the socket: an eyeball sitting proud of the face is the
  // clearest sign of an assembled head.
  // Sit the eye just proud of the socket floor. Too deep and the skull surface
  // cuts the opening down to a slit; too far forward and it reads as a ball.
  eye.position.set(x, y, headD * 0.45);

  // A shallow dome, not a full ball. What shows through the lid opening is the
  // front of an eye, and a flattened sphere keeps the sclera behind the lids.
  const sclera = new THREE.Mesh(
    new THREE.SphereGeometry(r, lod ? 12 : 18, lod ? 8 : 12),
    new THREE.MeshPhysicalMaterial({
      // Real sclera is not paper white: a warm grey with a wet coat. The old
      // #d6d0c4 read as two bright beads in every closeup.
      color: '#c4bbac',
      roughness: 0.34,
      metalness: 0,
      clearcoat: 0.38,
      clearcoatRoughness: 0.21,
      sheen: 0.18,
      sheenColor: new THREE.Color('#ffe9dc'),
      envMapIntensity: 0.9,
    }),
  );
  sclera.scale.set(1, 0.84, 0.5);
  eye.add(sclera);

  const irisMap = irisTexture();
  const irisGeometry = new THREE.SphereGeometry(r * 0.50, lod ? 8 : 12, lod ? 3 : 4, 0, Math.PI * 2, 0, Math.PI * 0.50).rotateX(Math.PI / 2);
  const irisPosition = irisGeometry.getAttribute('position');
  const irisUv = irisGeometry.getAttribute('uv');
  for (let i = 0; i < irisUv.count; i++) {
    irisUv.setXY(i, .5 + irisPosition.getX(i) / r, .5 + irisPosition.getY(i) / r);
  }
  const IrisMaterial=physicalCornea ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const iris = new THREE.Mesh(
    irisGeometry,
    new IrisMaterial({
      color: eyeColors,
      map: irisMap || null,
      roughness: physicalCornea ? .27 : .32,
      metalness: physicalCornea ? 0 : .02,
      ...(physicalCornea ? {clearcoat:.85,clearcoatRoughness:.16,ior:1.376} : {}),
      emissive: eyeColors,
      emissiveIntensity: 0.018,
    }),
  );
  iris.name = 'studio-eye-iris';
  iris.scale.set(1, 1, 0.24);
  iris.position.z = r * 0.43;
  eye.add(iris);

  // The drawn highlight bead is gone: at gameplay distance it is sub-pixel, and
  // at closeup it read as a white dot stuck on the eyeball. The lid ring and the
  // lash line carry the shape instead, which is what a stylised eye needs.

  /*
   * The lid is a skin plate with an almond hole, not two sphere shells. The
   * old shells sat around a round eyeball and left the whole sclera visible,
   * which is what made the face read as a cartoon. An extruded plate gives a
   * real palpebral opening with a lid edge that catches light.
   */
  const openingW = r * 1.62;
  const openingH = r * 0.92;
  // A flat annulus is the lid opening: the inner edge is the palpebral rim and
  // the outer edge sinks into the socket. A ring is used rather than a holed
  // shape because its triangulation is guaranteed and its edge is exact.
  const lidRing = new THREE.Mesh(new THREE.RingGeometry(r * 0.99, r * 1.14, 40, 2), skinMat);
  lidRing.scale.set(1.26, 0.96, 1);
  lidRing.position.set(0, r * 0.02, r * 0.5);
  eye.add(lidRing);

  // The lash line along the top of the aperture. The separate lid-crease tube
  // was cut: it sat a millimetre proud of the skull and read as a drawn line.
  const lashMaterial = new THREE.MeshStandardMaterial({ color: '#140d0a', roughness: 0.78 });
  const lash = curveTube(
    [
      [-openingW * 0.95, r * 0.02, r * 0.5],
      [-openingW * 0.34, openingH * 0.74, r * 0.52],
      [openingW * 0.22, openingH * 0.6, r * 0.52],
      [openingW * 0.96, r * 0.04, r * 0.48],
    ],
    r * 0.055,
    lashMaterial,
    12,
    5,
  );
  eye.add(lash);

  // The blink: a skin shutter that closes inside the aperture. The rig drives
  // its height, so the lid closes over the eye instead of rotating a shell.
  const blinkShade = new THREE.Mesh(new THREE.CircleGeometry(r * 1.04, 24), skinMat);
  blinkShade.scale.set(1, 0.0001, 1);
  blinkShade.position.set(0, r * 0.04, r * 0.47);
  eye.add(blinkShade);

  eye.userData.lids = { upper: blinkShade, lower: null };
  return eye;
}

function buildHead(params, materials) {
  const { headW, headH, headD, face, faceRig, hairStyle, hairColor, eyeColor, brow, facialHair, seed } = params;
  const group = new THREE.Group();
  group.name = 'studio-head';
  const skin = materials.skin;
  // Brows are not scalp hair: tinting them toward the skin stops them reading
  // as two ink strokes drawn on the forehead.
  const browMaterial = new THREE.MeshStandardMaterial({
    // Closer to the hair than the skin: a brow tinted 30% toward skin reads as
    // two drawn lines rather than hair sitting on the brow ridge.
    color: mixColor(materials.hairColor, materials.skinColor, 0.16),
    roughness: 0.9,
    metalness: 0,
  });

  // Form shading, baked into vertex colours. A single matte material on a
  // smooth skull is what makes a closeup read as clay: real skin falls away at
  // the temples, under the jaw and inside the eye sockets. This costs no extra
  // triangles or meshes — the head budget is already at 9,256 of 9,500 — and it
  // gives the sockets enough depth that the eyes sit in the face.
  const skullGeometry = buildHeadGeometry({ headW, headH, headD, face, rig: faceRig, detail: params.skullSegments });
  const skullSkin = skin.clone();
  skullSkin.vertexColors = true;
  const position = skullGeometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const eyeX = headW * 0.222 * (faceRig.eyeSpacing || 1);
  const eyeY = headW * 0.016;
  const cheekY = -headH * 0.06;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    // Front of the face carries the light; the sides and crown fall away.
    let shade = 0.7 + 0.3 * clamp((z / (headD * 0.5)) * 0.5 + 0.5, 0, 1);
    shade *= 0.8 + 0.2 * clamp((y / (headH * 0.5)) * 0.5 + 0.5, 0, 1);
    for (const side of [-1, 1]) {
      const socket = gauss(x - side * eyeX, headW * 0.13) * gauss(y - eyeY, headH * 0.1);
      shade *= 1 - 0.32 * socket;
    }
    const cheeks = gauss(Math.abs(x) - headW * 0.2, headW * 0.1)
      * gauss(y - cheekY, headH * 0.09)
      * clamp(z / (headD * 0.4), 0, 1);
    const lightFacing=clamp(z/(headD*.35),0,1);
    const jaw=gauss(y+headH*.30,headH*.08)*gauss(Math.abs(x)-headW*.29,headW*.16)*lightFacing;
    const bridge=gauss(x,headW*.082)*gauss(y-headH*.075,headH*.19)*lightFacing;
    shade=shade-.075*jaw+.038*bridge;
    colors[i * 3] = clamp(shade + cheeks * 0.11 + jaw*.012, 0, 1);
    colors[i * 3 + 1] = clamp(shade + bridge*.014, 0, 1);
    colors[i * 3 + 2] = clamp(shade - cheeks * 0.045 + bridge*.020, 0, 1);
  }
  skullGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const skull = new THREE.Mesh(skullGeometry, skullSkin);
  skull.name = 'studio-skull';
  skull.castShadow = true;
  skull.receiveShadow = true;
  group.add(skull);
  const marks=buildFaceMarks(skull,{headW,headH,headD,rig:faceRig,skinColor:materials.skinColor});
  if(marks)group.add(marks);

  // Nose: bridge, tip, wings and two nostril shadows.
  const noseWidth = faceRig.noseWidth || 1;
  const noseTipWidth = faceRig.noseTipWidth || 1;
  const noseTipHeight = faceRig.noseTipHeight || 1;
  const nostrilWidth = faceRig.nostrilWidth || 1;
  const noseTipY = -headH * 0.14 * faceRig.noseLength * noseTipHeight;
  const noseBridge = new THREE.Mesh(
    new THREE.ConeGeometry(headW * 0.072, headH * 0.2, 8),
    skin,
  );
  noseBridge.name = 'studio-nose-bridge';
  noseBridge.position.set(0, -headH * 0.06 * faceRig.noseLength, headD * 0.462);
  noseBridge.scale.z = 0.78;
  noseBridge.scale.y = faceRig.noseLength;
  noseBridge.scale.x = (faceRig.noseBridgeWidth || 1);
  noseBridge.rotation.x = 0.08;
  noseBridge.castShadow = true;
  group.add(noseBridge);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.055, 10, 8), skin);
  noseTip.name = 'studio-nose-tip';
  noseTip.scale.set(1.1 * noseTipWidth, 0.8 * noseTipHeight, 0.9);
  noseTip.position.set(0, noseTipY, headD * 0.49);
  group.add(noseTip);
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.045, 8, 6), skin);
    // The nostril beads were the first thing the stylised pass cut: two dark
    // specks that read as dirt at gameplay distance and cost a mesh each. The
    // control survives by widening the wings instead of drawing the openings.
    wing.scale.set(noseWidth * nostrilWidth, 0.62, 0.9);
    wing.position.set(side * headW * 0.082 * noseWidth * nostrilWidth, noseTipY, headD * 0.485);
    group.add(wing);
  });

  // Lips: shaped plates with a real cupid's bow and a full lower lip, not
  // three stacked spheres. The upper lip is anchored to the skull, the lower
  // one to the jaw pivot so the existing talk rig still opens the mouth.
  const lipTone = new THREE.MeshPhysicalMaterial({
    color: mixColor(materials.skinColor, '#7a3a34', 0.2),
    roughness: 0.44,
    metalness: 0,
    sheen: 0.25,
    sheenColor: new THREE.Color('#ffd9cf'),
  });
  const jawPivot = new THREE.Group();
  jawPivot.name = 'studio-jaw';
  jawPivot.position.set(0, -headH * 0.18, 0);
  group.add(jawPivot);

  // A mouth is about a third of the face across. At 0.155 the features sat in
  // the middle of a very large head and read as a doll's face.
  const lipWidth = headW * 0.21 * faceRig.mouthWidth * (faceRig.smileWidth || 1);
  const upperH = headH * 0.03 * (faceRig.lipThickness || 1) * (faceRig.upperLipHeight || 1);
  const lowerH = headH * 0.038 * (faceRig.lipThickness || 1) * (faceRig.lowerLipHeight || 1);
  const lipDepth = headD * 0.028;
  const mouthY = -headH * 0.2;

  const upperShape = new THREE.Shape();
  upperShape.moveTo(-lipWidth, 0);
  upperShape.quadraticCurveTo(-lipWidth * 0.62, upperH * 0.66, -lipWidth * 0.32, upperH * 0.94);
  upperShape.quadraticCurveTo(-lipWidth * 0.13, upperH * 1.06, 0, upperH * 0.66);
  upperShape.quadraticCurveTo(lipWidth * 0.13, upperH * 1.06, lipWidth * 0.32, upperH * 0.94);
  upperShape.quadraticCurveTo(lipWidth * 0.62, upperH * 0.66, lipWidth, 0);
  upperShape.quadraticCurveTo(0, -upperH * 0.16, -lipWidth, 0);
  const upperLip = new THREE.Mesh(
    new THREE.ExtrudeGeometry(upperShape, {
      depth: lipDepth,
      bevelEnabled: true,
      bevelSize: lipDepth * 0.4,
      bevelThickness: lipDepth * 0.3,
      bevelSegments: 1,
      curveSegments: 10,
    }),
    lipTone,
  );
  upperLip.position.set(0, mouthY, headD * 0.443);
  upperLip.name = 'studio-upper-lip';
  group.add(upperLip);

  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(-lipWidth, 0);
  lowerShape.quadraticCurveTo(-lipWidth * 0.58, -lowerH * 0.82, 0, -lowerH);
  lowerShape.quadraticCurveTo(lipWidth * 0.58, -lowerH * 0.82, lipWidth, 0);
  lowerShape.quadraticCurveTo(0, lowerH * 0.14, -lipWidth, 0);
  const lowerLip = new THREE.Mesh(
    new THREE.ExtrudeGeometry(lowerShape, {
      depth: lipDepth * 1.1,
      bevelEnabled: true,
      bevelSize: lipDepth * 0.45,
      bevelThickness: lipDepth * 0.32,
      bevelSegments: 1,
      curveSegments: 10,
    }),
    lipTone,
  );
  lowerLip.position.set(0, mouthY - headH * 0.004, headD * 0.441);
  lowerLip.name = 'studio-lower-lip';
  jawPivot.add(lowerLip);

  const mouthLine = new THREE.Mesh(
    new THREE.BoxGeometry(lipWidth * 1.94, headH * 0.005, lipDepth * 0.6),
    new THREE.MeshStandardMaterial({ color: '#3a1a18', roughness: 0.9 }),
  );
  mouthLine.position.set(0, mouthY - headH * 0.001, headD * 0.474);
  jawPivot.add(mouthLine);

  // Rest handles are kept for the pivot-based talk/expression rig.
  lowerLip.userData.restY = lowerLip.position.y;
  upperLip.userData.restY = upperLip.position.y;
  mouthLine.userData.restScaleY = mouthLine.scale.y;
  upperLip.userData.baseScaleX = upperLip.scale.x;
  lowerLip.userData.baseScaleX = lowerLip.scale.x;
  mouthLine.userData.baseScaleX = mouthLine.scale.x;

  // Ears: a flattened shell with a helix and a shadowed concha. Size, angle and
  // how far they stand off the skull are all rig controls.
  const earSize = faceRig.earSize || 1;
  const earAngle = (faceRig.earAngle || 1);
  const earProtrusion = (faceRig.earProtrusion || 1);
  [-1, 1].forEach((side) => {
    const ear = new THREE.Group();
    ear.name = `studio-ear-${side < 0 ? 'left' : 'right'}`;
    ear.position.set(side * headW * (0.475 + (earProtrusion - 1) * 0.08), -headH * 0.01, -headD * 0.03);
    ear.scale.setScalar(earSize);
    ear.rotation.y = side * (earAngle - 1) * 0.9;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(headH * 0.105, 10, 8), skin);
    shell.scale.set(0.34, 1, 0.72);
    ear.add(shell);
    const helix = new THREE.Mesh(
      new THREE.TorusGeometry(headH * 0.064, headH * 0.013, 6, 16, Math.PI * 1.55),
      skin,
    );
    helix.rotation.set(0, Math.PI / 2, -0.4);
    helix.position.x = side * 0.005;
    ear.add(helix);
    const concha = new THREE.Mesh(
      new THREE.SphereGeometry(headH * 0.043, 6, 6),
      new THREE.MeshStandardMaterial({ color: mixColor(materials.skinColor, '#3a1c16', 0.16), roughness: 0.8 }),
    );
    concha.scale.set(0.16, 0.8, 0.6);
    concha.position.x = side * 0.006;
    ear.add(concha);
    group.add(ear);
  });

  // Eyes and brows.
  const eyeParts = [];
  const browMeshes = [];
  [-1, 1].forEach((side) => {
    const eye = buildEye({
      side,
      eyeColors: eyeColor, lod: params.skullSegments < 30 ? 1 : 0,
      skinMat: skin,
      headW,
      headD,
      spacing: faceRig.eyeSpacing,
      size: faceRig.eyeSize,
      physicalCornea:params.physicalSkin&&!params.lod,
    });
    // A canthal tilt, not a roll of the eyeball: the whole aperture turns with
    // the lid, which is what makes an eye read as narrow or open.
    eye.rotation.z = side * ((faceRig.eyeAngle || 1) - 1) * 0.6;
    // Narrow the palpebral opening vertically. The old round aperture was the
    // single strongest cartoon cue left in the face; 0.84 keeps the same lid
    // geometry and reads as an adult eye instead of a bead.
    eye.scale.y = 0.84 * (faceRig.eyeAspect || 1);
    eye.name = `studio-eye-${side < 0 ? 'left' : 'right'}`;
    eye.userData.side = side;
    eye.userData.baseX = eye.position.x;
    eye.userData.baseY = eye.position.y;
    if (eye.userData.lids.upper) eye.userData.lids.upper.userData.restX = eye.userData.lids.upper.rotation.x;
    if (eye.userData.lids.lower) eye.userData.lids.lower.userData.restX = eye.userData.lids.lower.rotation.x;
    group.add(eye);
    eyeParts.push(eye);
    const arch = brow.arch;
    const browY = headH * (0.072+((faceRig.browRidge || 1)-1)*.025);
    const browPoints = [
      [side * headW * 0.085, browY - headH * 0.005, headD * 0.465],
      [side * headW * 0.2, browY + headH * (0.012 + arch * 0.02), headD * 0.482],
      [side * headW * 0.33, browY + headH * (0.012 + arch * 0.012), headD * 0.462],
      [side * headW * 0.43, browY - headH * 0.012, headD * 0.42],
    ];
    const browMesh = curveTube(browPoints, headH * 0.012 * brow.thick, browMaterial, 14, 6);
    browMesh.name = `studio-brow-${side < 0 ? 'left' : 'right'}`;
    browMesh.userData.baseY = browMesh.position.y;
    browMesh.userData.side = side;
    group.add(browMesh);
    browMeshes.push(browMesh);
    // The 11 individual hairs per brow that used to sit on this shape were cut:
    // sub-millimetre tubes are invisible as hair and visible as noise.
  });

  // Sculpted scalp and opaque, volumetric hair clumps. Both tiers use one
  // instanced clump draw instead of alpha-tested flat sheets.
  const hairGroup = new THREE.Group();
  hairGroup.name = 'studio-hair';
  const style = HAIR_STYLE[hairStyle] || 'short';
  const dimensions={w:headW*.5,h:headH*.5,d:headD*.5};
  const gear = {low:params.skullSegments<30,dimensions};
  const hat = buildAvatarHeadwear({...params.drip?.hat,...gear});
  const barber = hat ? null : buildAvatarHair({style:hairStyle,color:hairColor,trim:params.drip?.hairTrim?.color,
    skin:materials.skinColor,...gear});
  if(hat||barber){
    const model=hat||barber;
    if(!hat)model.position.y=headH*(faceRig.hairline||0)*.013;
    hairGroup.add(model);
  }
  if (!hat && !barber && style !== 'none') {
    const lowHair = params.skullSegments < 30;
    // Follow the same deformed skull as the face. A scaled undeformed sphere
    // lets parts of the crown poke through when the sculpt changes.
    const capGeometry = buildHeadGeometry({
      headW, headH, headD, face, rig:faceRig, detail:lowHair ? 18 : 30,
    });
    const capPosition = capGeometry.attributes.position;
    const lineShift = faceRig.hairline * 0.02;
    for (let i = 0; i < capPosition.count; i += 1) {
      const ux = capPosition.getX(i);
      const uy = capPosition.getY(i);
      const uz = capPosition.getZ(i);
      const theta = Math.atan2(ux / headW, uz / headD);
      const line = hairlineY(theta, headH, style) + headH * lineShift;
      if (uy < line) {
        // Collapse the vertices below the hairline inside the skull. The
        // visible edge of the cap is then exactly the hairline curve.
        capPosition.setXYZ(i, ux * 0.9, uy * 0.9, uz * 0.9);
      } else capPosition.setXYZ(i,ux*1.032,uy*1.026,uz*1.03);
    }
    capPosition.needsUpdate = true;
    capGeometry.computeVertexNormals();
    const cap = new THREE.Mesh(capGeometry, materials.hair);
    cap.name = 'studio-hair-cap';
    cap.castShadow = true;
    hairGroup.add(cap);

    {
      const count = lowHair ? (style === 'curls' ? 24 : 16) : style === 'curls' ? 64 : style === 'fade' ? 36 : 48;
      const clump = new THREE.SphereGeometry(.5, lowHair ? 5 : 6, 3);
      const clumps = new THREE.InstancedMesh(clump, materials.hair, count);
      clumps.name = 'studio-hair-clumps';
      clumps.castShadow = !lowHair;
      const random = rngFrom(`${seed}:volumetric-hair`);
      const matrix = new THREE.Matrix4();
      const basis = new THREE.Matrix4();
      const normal = new THREE.Vector3();
      const flow = new THREE.Vector3();
      const sideAxis = new THREE.Vector3();
      const root = new THREE.Vector3();
      const clumpPosition = new THREE.Vector3();
      const clumpScale = new THREE.Vector3();
      const worldUp = new THREE.Vector3(0, 1, 0);
      const axisZ = new THREE.Vector3(0, 0, 1);
      const axisX = new THREE.Vector3(1, 0, 0);
      const orientation = new THREE.Quaternion();
      const twist = new THREE.Quaternion();
      const liftQuat = new THREE.Quaternion();
      const tint = new THREE.Color();
      const halfW = headW * 0.5;
      const halfH = headH * 0.5;
      const halfD = headD * 0.5;
      const lengthBase = style === 'waves' ? .23 : style === 'locs' ? .25 : style === 'curls' ? .18 : style === 'fade' ? .09 : .15;
      const widthBase = style === 'curls' ? .2 : style === 'fade' ? .11 : .14;
      for (let i = 0; i < count; i += 1) {
        const theta = (random() * 2 - 1) * Math.PI;
        const line = hairlineY(theta, headH, style);
        const crown = headH * 0.52;
        const spread = Math.pow(random(), 0.62);
        // Roots jitter across the hairline so the fringe is not a cut line.
        const y = line + (crown - line) * spread + (random() - 0.5) * headH * 0.03;
        const ny = clamp(y / halfH, -0.999, 0.999);
        const horizontal = Math.sqrt(1 - ny * ny);
        const px = Math.sin(theta) * horizontal * halfW * 1.02;
        const pz = Math.cos(theta) * horizontal * halfD * 1.02;
        root.set(px, y, pz);
        // Ellipsoid gradient is the surface normal, so clumps follow the scalp.
        normal.set(px / (halfW * halfW), y / (halfH * halfH), pz / (halfD * halfD)).normalize();
        flow.copy(worldUp).addScaledVector(normal, -worldUp.dot(normal));
        if (flow.lengthSq() < 1e-4) flow.set(Math.sin(theta), 0, Math.cos(theta));
        flow.normalize();
        // Hair leaves the crown and runs down toward the hairline.
        if (flow.dot(worldUp) > 0) flow.negate();
        sideAxis.crossVectors(flow, normal).normalize();
        basis.makeBasis(sideAxis, flow, normal);
        orientation.setFromRotationMatrix(basis);
        orientation.multiply(twist.setFromAxisAngle(axisZ, (random() - 0.5) * 0.55));
        // Keep the clump shallow and aligned to the scalp.
        orientation.multiply(liftQuat.setFromAxisAngle(axisX, 0.04 + random() * 0.14));
        const sideBias = 1 - Math.pow(Math.abs(Math.sin(theta)), 2) * (style === 'fade' ? 0.4 : 0.16);
        // Keep the nape and temple clumps shorter than the crown.
        const length = headH * lengthBase * sideBias * (0.34 + spread * 0.95) * (0.7 + random() * 0.55);
        const width = headW * widthBase * (0.7 + random() * 0.6);
        clumpPosition.copy(root).addScaledVector(flow, length * .18).addScaledVector(normal, -width * .17);
        clumpScale.set(width, length, width * (style === 'curls' ? 1.04 : .55));
        matrix.compose(clumpPosition, orientation, clumpScale);
        clumps.setMatrixAt(i, matrix);
        const shade = 0.76 + random() * 0.36;
        tint.setRGB(Math.min(1, shade * 1.03), shade, shade * 0.97);
        clumps.setColorAt(i, tint);
      }
      clumps.instanceMatrix.needsUpdate = true;
      if (clumps.instanceColor) clumps.instanceColor.needsUpdate = true;
      clumps.computeBoundingSphere();
      hairGroup.add(clumps);
    }

    if (style === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.23, 20, 16), materials.hair);
      bun.scale.set(1, 0.95, 1);
      bun.position.set(0, headH * 0.26, -headD * 0.36);
      bun.castShadow = true;
      hairGroup.add(bun);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(headW * 0.1, headW * 0.014, 6, 18), materials.hairHighlight);
      tie.position.set(0, headH * 0.2, -headD * 0.33);
      tie.rotation.x = Math.PI / 2.4;
      hairGroup.add(tie);
    }
    if (style === 'locs') {
      // Nine locs, wrapped from temple to temple so they frame the face instead
      // of hanging in a bunch behind it. The old arc put every loc behind the
      // skull, which is why a locs wearer read as a short crop from the front.
      for (let i = 0; i < 9; i += 1) {
        const t = -Math.PI * 0.78 + (i / 8) * Math.PI * 1.56;
        const reach = Math.cos(t);
        const lock = new THREE.Mesh(new THREE.CapsuleGeometry(headW * 0.036, headH * 0.55, 4, 6), materials.hair);
        lock.position.set(
          Math.sin(t) * headW * 0.52,
          -headH * (0.34 + 0.06 * Math.max(0, reach)),
          -reach * headD * 0.34,
        );
        lock.rotation.z = Math.sin(t) * 0.16;
        lock.rotation.x = Math.max(0, -reach) * 0.1;
        hairGroup.add(lock);
      }
    }
  }
  group.add(hairGroup);

  // Facial hair sits on the jaw, not on the lips, and covers every id the
  // wardrobe offers — see FACIAL_HAIR_STYLES.
  const facialHairGroup = buildFacialHair({
    style: facialHair,
    headW,
    headH,
    headD,
    materials,
    jawPivot,
    group,
  });

  group.userData.eyes = eyeParts;
  group.userData.mouth = { upperLip, lowerLip, mouthLine };
  group.userData.facialHair = facialHairGroup;
  group.userData.facialHairStyle = facialHair;
  group.userData.face = {
    jawPivot,
    eyes: eyeParts,
    brows: browMeshes,
    lids: eyeParts.map((eye) => eye.userData.lids),
    mouth: { upperLip, lowerLip, mouthLine },
  };
  return group;
}

/**
 * Sculpt the torso lathe from a smooth vase into a body.
 *
 * A lathe gives the right silhouette but a surface with no landmarks, which is
 * what reads as a mannequin in closeup. This displaces the vertices in place:
 * pectorals either side of a sternum groove, a crease under the ribs, shoulder
 * blades and a spine groove on the back, and a shallow cloth ripple where the
 * garment hangs free. No new mesh, no new material, no new draw call — the same
 * geometry, reshaped once at build time.
 *
 * The jacket and the shirt get the identical function, so the clearance the
 * fit inspector measures between them is unchanged.
 */
function sculptTorsoSurface(geometry, { half, torsoLength, hipW, shoulderW, anatomy = true, folds = true }) {
  const position = geometry?.attributes?.position;
  if (!position || torsoLength <= 0) return geometry;
  const span = Math.max(torsoLength, 1e-6);
  const unit = Math.max(hipW, 1e-6);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const radius = Math.hypot(x, z) || 1e-6;
    const t = (y + half) / span; // 0 at the hem, 1 at the shoulder line
    const front = z / radius;
    const back = -front;
    let delta = 0;
    if (anatomy) {
      const chest = Math.exp(-((t - 0.66) ** 2) / (2 * 0.1 * 0.1));
      const lobe = Math.exp(-(((Math.abs(x) - shoulderW * 0.19) / (shoulderW * 0.15)) ** 2) / 2);
      const sternum = Math.exp(-((x / (shoulderW * 0.05)) ** 2) / 2);
      if (front > 0) delta += unit * 0.05 * chest * lobe * front * front - unit * 0.028 * chest * sternum * front;
      const ribs = Math.exp(-((t - 0.42) ** 2) / (2 * 0.035 * 0.035));
      if (front > 0) delta -= unit * 0.011 * ribs * front;
      const blade = Math.exp(-((t - 0.74) ** 2) / (2 * 0.09 * 0.09))
        * Math.exp(-(((Math.abs(x) - shoulderW * 0.2) / (shoulderW * 0.13)) ** 2) / 2);
      if (back > 0) delta -= unit * 0.026 * blade * back;
      if (back > 0) delta -= unit * 0.018 * Math.exp(-((x / (shoulderW * 0.045)) ** 2) / 2) * Math.exp(-((t - 0.55) ** 2) / 0.18);
    }
    if (folds) {
      // Two bands: one where the fabric is pulled at the hem, one under the
      // ribs. Higher frequencies read as noise at walking distance.
      const band = Math.exp(-((t - 0.34) ** 2) / 0.02) + 0.6 * Math.exp(-((t - 0.16) ** 2) / 0.012);
      delta += unit * 0.005 * band * Math.sin((x + z) * 46 + t * 9);
    }
    if (delta === 0) continue;
    const scale = (radius + delta) / radius;
    position.setX(i, x * scale);
    position.setZ(i, z * scale);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function buildTorso({ H, build, torsoLength, shoulderW, hipW, clothing, materials, sex, lod = 0, muscle=.5, inkFit, inkChest }) {
  const torso = new THREE.Group();
  torso.name = 'studio-torso';
  const half = torsoLength / 2;
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(hipW * 0.52, hipW * 0.56, torsoLength * 0.12, 32), clothing.jacket);
  hem.position.y = -half * 0.92;
  hem.scale.z = sex === 'female' ? 0.64 : 0.68;
  torso.add(hem);
  // A lathe profile makes a ribcage-to-waist-to-hip silhouette. Scale z for an
  // elliptical body rather than a cylinder.
  const definition=clamp((muscle-.5)*2,-1,1);
  const profile = [
    [hipW * 0.52, -half],
    [hipW * 0.55, -half * 0.72],
    [hipW * 0.5, -half * 0.35],
    [hipW * 0.46, 0],
    [hipW * 0.5 * (1+definition*.09), half * 0.32],
    [shoulderW * 0.5 * (1+definition*.095), half * 0.72],
    [shoulderW * 0.46 * (1+definition*.055), half * 0.94],
    [shoulderW * 0.3, half],
  ];
  const geometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),inkFit?32:44);
  const bodyGeo=inkFit?geometry:sculptTorsoSurface(geometry, { half, torsoLength, hipW, shoulderW });
  const body = new THREE.Mesh(bodyGeo, inkFit?materials.skin:clothing.shirt);
  // Deliberately NOT `garment-*`: this lathe is the torso surface the fit
  // inspector measures the outer garments against. Naming it a garment would
  // remove the only body surface in the torso from the clearance check.
  body.name = 'studio-torso-shell';
  body.scale.z = sex === 'female' ? 0.62 : 0.66;
  body.castShadow = true;
  body.receiveShadow = true;
  torso.add(body);
  if(inkFit){
    const radiusAt=y=>{
      for(let i=1;i<profile.length;i++)if(y<=profile[i][1]){
        const [ra,ya]=profile[i-1],[rb,yb]=profile[i];
        return THREE.MathUtils.lerp(ra,rb,THREE.MathUtils.clamp((y-ya)/(yb-ya),0,1));
      }
      return profile.at(-1)[0];
    };
    const coords=[];
    const sectors=32;
    // Same angular resolution as the exposed torso so the open collar is flush.
    const surface=(a,y,extra)=>{
      const r=radiusAt(y)+extra;
      return [Math.sin(a)*r,y,Math.cos(a)*r*body.scale.z];
    };
    for(let i=0;i<sectors;i++){
      const a=i*Math.PI*2/sectors,b=(i+1)*Math.PI*2/sectors;
      const collar=t=>half*(.40+.56*Math.pow(Math.abs(Math.sin(t)),1.5));
      const levels=[-half,-half*.72,-half*.35,0,half*.32,half*.72,half*.94];
      for(let j=0;j<levels.length;j++){
        const y=levels[j],next=levels[j+1]??half;
        if(y>=Math.max(collar(a),collar(b)))break;
        const A=surface(a,Math.min(y,collar(a)),.0055),B=surface(b,Math.min(y,collar(b)),.0055),
          C=surface(b,Math.min(next,collar(b)),.0055),D=surface(a,Math.min(next,collar(a)),.0055);
        coords.push(...A,...B,...C,...A,...C,...D);
      }
    }
    const vest=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    vest.computeVertexNormals();
    const piece = new THREE.Mesh(vest,clothing.shirt);
    piece.name='garment-ink-tank';torso.add(piece);
    const mark=buildAvatarInk({id:inkChest,placement:'chest',project:(x,y)=>surface(x*.43,half*(.68+y*.125),.0022)});
    if(mark)torso.add(mark);
    return {torso,body};
  }

  // Round deltoid caps close the shoulder line. Without them the profile ends
  // in a hard corner and the figure reads as a blocky mannequin.
  [-1, 1].forEach((side) => {
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(shoulderW * 0.19 * (1+definition*.13), 22, 16), clothing.sleeve);
    deltoid.scale.set(1, 0.88, 0.94);
    deltoid.position.set(side * shoulderW * 0.4, half * 0.84, 0);
    deltoid.castShadow = true;
    deltoid.receiveShadow = true;
    torso.add(deltoid);
  });

  if (clothing.kind === 'suit' || clothing.kind === 'punk') {
    // Jacket shell over the shirt, open at the front with two lapels.
    const jacketProfile = profile.map(([r, y]) => new THREE.Vector2(r * 1.035, y));
    const jacketGeo = sculptTorsoSurface(new THREE.LatheGeometry(jacketProfile, 44), { half, torsoLength, hipW, shoulderW });
    const jacket = new THREE.Mesh(jacketGeo, clothing.jacket);
    jacket.name = 'garment-jacket';
    jacket.scale.z = (sex === 'female' ? 0.62 : 0.66) * 1.04;
    jacket.castShadow = true;
    torso.add(jacket);
    const shirtShape = new THREE.Shape();
    const shirtHalf = shoulderW * 0.082;
    const shirtHeight = torsoLength * 0.36;
    shirtShape.moveTo(-shirtHalf, shirtHeight / 2);
    shirtShape.lineTo(shirtHalf, shirtHeight / 2);
    shirtShape.lineTo(shirtHalf * 0.32, -shirtHeight / 2);
    shirtShape.lineTo(-shirtHalf * 0.32, -shirtHeight / 2);
    shirtShape.closePath();
    const shirtV = new THREE.Mesh(new THREE.ShapeGeometry(shirtShape), clothing.shirt);
    shirtV.position.set(0, half * 0.58, shoulderW * 0.312);
    torso.add(shirtV);
    if (clothing.kind === 'suit' && !lod) {
      for (let i = 0; i < 2; i += 1) {
        const button = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 10), clothing.accent);
        button.rotation.x = Math.PI / 2;
        button.position.set(0, half * 0.18 - i * 0.085, shoulderW * 0.315);
        torso.add(button);
      }
    }
    if (clothing.kind === 'suit') {
      const knot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.034, 0.012), clothing.tie);
      knot.position.set(0, half * 0.57, shoulderW * 0.318);
      torso.add(knot);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.036, torsoLength * 0.34, 0.008), clothing.tie);
      tie.position.set(0, half * 0.3, shoulderW * 0.318);
      torso.add(tie);
    }
  } else if (clothing.kind === 'hoodie') {
    const hood = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderW * 0.2, shoulderW * 0.085, 10, 24, Math.PI * 1.4),
      clothing.jacket,
    );
    hood.rotation.set(Math.PI / 2, 0, Math.PI * 0.8);
    hood.position.set(0, half * 0.9, -shoulderW * 0.09);
    torso.add(hood);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(shoulderW * 0.34, torsoLength * 0.22, 0.02), clothing.jacket);
    pocket.position.set(0, -half * 0.56, shoulderW * 0.31);
    torso.add(pocket);
    [-1, 1].forEach((side) => {
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, torsoLength * 0.22, 6), clothing.accent);
      string.position.set(side * shoulderW * 0.1, half * 0.58, shoulderW * 0.3);
      torso.add(string);
    });
  }

  // Collar and waistband. The old collar was a fat accent torus that read as a
  // life ring under the chin; a slimmer garment-coloured ring with an inner rib
  // reads as a crew neck instead.
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(shoulderW * 0.145, shoulderW * 0.02, 10, 32),
    clothing.kind === 'suit' ? clothing.shirt : clothing.jacket,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = half * 0.965;
  torso.add(collar);
  const neckRib = new THREE.Mesh(
    new THREE.TorusGeometry(shoulderW * 0.115, shoulderW * 0.012, 8, 26),
    clothing.kind === 'suit' ? clothing.shirt : clothing.accent,
  );
  neckRib.rotation.x = Math.PI / 2;
  neckRib.position.y = half * 0.975;
  torso.add(neckRib);

  // Garment construction: shoulder seams, a zip, the pocket lip and hem
  // ribbing. A smooth lathe is what reads as a mannequin in closeup, so the
  // clothing carries the same construction lines a real hoodie or jacket has.
  const seamMat = clothing.jacketEdge;
  if (!lod) [-1, 1].forEach((side) => {
    const seam = curveTube([
      [side * shoulderW * 0.2, half * 0.92, shoulderW * 0.2],
      [side * shoulderW * 0.34, half * 0.86, shoulderW * 0.26],
      [side * shoulderW * 0.43, half * 0.78, shoulderW * 0.14],
    ], 0.006, seamMat, 10, 5);
    seam.name = 'garment-shoulder-seam';
    torso.add(seam);
  });
  if (clothing.kind !== 'suit') {
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.012, torsoLength * 0.5, 0.012), clothing.waist);
    zip.name = 'garment-zip';
    zip.position.set(0, half * 0.22, shoulderW * 0.318);
    torso.add(zip);
    if (!lod) {
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.03, 0.008), clothing.accent);
      pull.name = 'garment-zip-pull';
      pull.position.set(0, half * 0.47, shoulderW * 0.325);
      torso.add(pull);
    }
  }
  if (clothing.kind === 'hoodie') {
    if (!lod) {
      const pocketLip = new THREE.Mesh(new THREE.BoxGeometry(shoulderW * 0.32, 0.012, 0.018), clothing.jacketEdge);
      pocketLip.name = 'garment-pocket-lip';
      pocketLip.position.set(0, -half * 0.36, shoulderW * 0.315);
      torso.add(pocketLip);
    }
  }
  const hemRib = new THREE.Mesh(new THREE.TorusGeometry(hipW * 0.545, 0.011, 8, 32), clothing.waist);
  hemRib.name = 'garment-hem-rib';
  hemRib.rotation.x = Math.PI / 2;
  hemRib.scale.z = 0.66;
  hemRib.position.y = -half * 0.99;
  torso.add(hemRib);
  const waistband = new THREE.Mesh(new THREE.TorusGeometry(hipW * 0.5, 0.012, 10, 36), clothing.waist);
  waistband.rotation.x = Math.PI / 2;
  waistband.scale.z = 0.66;
  waistband.position.y = -half * 0.92;
  torso.add(waistband);
  // Belt, buckle and fly. The waistband ring ended the garment with no sign of
  // how it closes; three small parts carry that read at no rig cost.
  if (clothing.kind !== 'suit') {
    const belt = new THREE.Mesh(new THREE.TorusGeometry(hipW * 0.505, 0.009, 6, 30), clothing.waist);
    belt.name = 'garment-belt';
    belt.rotation.x = Math.PI / 2;
    belt.scale.z = 0.66;
    belt.position.y = -half * 0.94;
    torso.add(belt);
    if (!lod) {
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.018, 0.008), clothing.accent);
      buckle.name = 'garment-belt-buckle';
      buckle.position.set(0, -half * 0.94, shoulderW * 0.319);
      torso.add(buckle);
      const fly = new THREE.Mesh(new THREE.BoxGeometry(0.006, torsoLength * 0.1, 0.006), clothing.waist);
      fly.name = 'garment-fly-seam';
      fly.position.set(0, -half * 1.02, shoulderW * 0.315);
      torso.add(fly);
    }
  }
  return { torso, body };
}

// Smooth contoured cross sections keep the existing hip/elbow fit while
// allowing cuff taper, fabric fullness and flatter inner sleeve surfaces.
function tailoredLimb(top, bottom, length, lod, fullness) {
  const points = [];
  const when = [0, .12, .33, .6, .82, 1];
  for (const t of when) {
    const r = THREE.MathUtils.lerp(bottom, top, t) * (1 + fullness * Math.sin(t * Math.PI));
    points.push(new THREE.Vector2(r, (t - .5) * length));
  }
  points.unshift(new THREE.Vector2(0, -length / 2));
  points.push(new THREE.Vector2(0, length / 2));
  const geometry = new THREE.LatheGeometry(points, lod ? 10 : 20);
  geometry.scale(1, 1, .91);
  return geometry;
}

function buildArm({ side, H, build, shoulderW, armLength, sleeve, skin, handMat, clothing, lod = 0, inkFit, inkId }) {
  const upperLength = armLength * 0.52;
  if(inkFit)sleeve=skin;
  const foreLength = armLength * 0.34;
  const shoulder = new THREE.Group();
  shoulder.position.set(side * shoulderW * 0.48, 0, 0);
  shoulder.rotation.z = side * 0.06;

  const cap = new THREE.Mesh(new THREE.SphereGeometry(H * 0.03 * build, 22, 16), sleeve);
  cap.scale.set(1.12, 0.72, 0.9);
  shoulder.add(cap);
  // Tapered cylinders instead of capsules: an arm narrows from deltoid to
  // elbow and wrist, and a constant-radius tube is what reads as a toy.
  const upper = new THREE.Mesh(
    tailoredLimb(H * 0.03 * build, H * 0.024 * build, upperLength, lod, .16),
    sleeve,
  );
  upper.position.y = -upperLength / 2;
  upper.castShadow = true;
  shoulder.add(upper);

  const elbow = new THREE.Group();
  elbow.position.y = -upperLength;
  shoulder.add(elbow);
  const joint = new THREE.Mesh(new THREE.SphereGeometry(H * 0.024 * build, 18, 14), sleeve);
  elbow.add(joint);

  const fore = new THREE.Mesh(
    tailoredLimb(H * 0.022 * build, H * 0.016 * build, foreLength, lod, .12),
    sleeve === clothing.sleeve ? clothing.sleeve : sleeve,
  );
  fore.position.y = -foreLength / 2;
  elbow.add(fore);
  if (inkFit) {
    const mark=buildAvatarInk({id:inkId,placement:side<0?'left-arm':'right-arm',project:(x,y)=>{
      const a=x*.78+side*.36,t=.52+y*.33;
      const radius=H*build*THREE.MathUtils.lerp(.016,.022,t)*(1+.12*Math.sin(Math.PI*t))+.0013;
      return [Math.sin(a)*radius,(t-1)*foreLength,Math.cos(a)*radius*.91];
    }});
    if(mark)elbow.add(mark);
  }

  const wrist = new THREE.Group();
  wrist.name = `studio-wrist-${side < 0 ? 'L' : 'R'}`;
  wrist.position.y = -foreLength;
  elbow.add(wrist);

  const palm = new THREE.Mesh(new THREE.SphereGeometry(H * 0.026, 18, 14), skin);
  palm.name = `studio-palm-${side < 0 ? 'L' : 'R'}`;
  palm.scale.set(0.78, 1.15, 0.42);
  palm.position.y = -H * 0.022;
  wrist.add(palm);
  // Fingers: four capsules and an opposed thumb. A hand reads as a mitten when
  // every finger is the same length and hangs straight down, so the digits are
  // planned individually: index, middle, ring and little differ in length and
  // thickness, fan slightly away from the palm centre, and curl into a relaxed
  // rest pose. Values are fractions of body height, like the rest of the rig.
  const digits = [
    { length: 0.041, radius: 0.0068, spread: -0.0170, curl: 0.09 },
    { length: 0.046, radius: 0.0070, spread: -0.0057, curl: 0.05 },
    { length: 0.042, radius: 0.0065, spread: 0.0057, curl: 0.09 },
    { length: 0.035, radius: 0.0056, spread: 0.0165, curl: 0.15 },
  ];
  // A phone keeps three digits: the fan and the sizes still read, and two
  // capsules per hand are two draw calls the crowd can spend elsewhere.
  for (const [i, digit] of (lod ? digits.slice(0, 3) : digits).entries()) {
    const finger = new THREE.Mesh(
      new THREE.CapsuleGeometry(H * digit.radius, H * digit.length, 6, 10),
      skin,
    );
    // Start the capsule at the palm's lower edge instead of inside it, so the
    // knuckle line is where a hand actually folds.
    finger.position.set(H * digit.spread, -H * (0.052 + digit.length / 2 + digit.radius), H * 0.002);
    finger.rotation.z = H * digit.spread * 0.9;
    finger.rotation.x = -digit.curl;
    finger.name = `studio-finger-${i}`;
    wrist.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(H * 0.007, H * 0.026, 6, 10), skin);
  thumb.position.set(side * H * 0.02, -H * 0.032, H * 0.006);
  thumb.rotation.z = side * -0.7;
  wrist.add(thumb);

  // The cuff is clothing, the hand is skin. Painting the wrist ring with the
  // hand material turned the whole hand orange at any distance, which is how it
  // read in the deployed world.
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(H * 0.023 * build, 0.005, 6, 14), clothing.accent);
  cuff.rotation.x = Math.PI / 2;
  if(!inkFit)wrist.add(cuff);
  else cuff.geometry.dispose();
  return { shoulder, elbow, wrist, palm };
}

function buildLeg({ side, H, build, hipW, legLength, clothing, skin, shoeMat, lod = 0 }) {
  const shinMat = clothing.shorts ? skin : clothing.trousers;
  const thighLength = legLength * 0.5;
  const shinLength = legLength * 0.46;
  const hip = new THREE.Group();
  hip.position.set(side * hipW * 0.29, legLength, 0);

  const thigh = new THREE.Mesh(
    tailoredLimb(H * 0.052 * build, H * 0.038 * build, thighLength, lod, .11),
    clothing.trousers,
  );
  thigh.name = `garment-trouser-thigh-${side < 0 ? 'left' : 'right'}`;
  thigh.position.y = -thighLength / 2;
  thigh.castShadow = true;
  hip.add(thigh);
  if (clothing.cargo) {
    const pocket = new THREE.Mesh(new RoundedBoxGeometry(H*.038,H*.069,H*.049,1,H*.007), clothing.trousers);
    pocket.name = 'garment-cargo-pocket';
    pocket.position.set(side*H*.044,-thighLength*.43,H*.009);
    hip.add(pocket);
  }

  const knee = new THREE.Group();
  knee.position.y = -thighLength;
  hip.add(knee);
  const shin = new THREE.Mesh(
    tailoredLimb(H * 0.038 * build, H * 0.022 * build, shinLength, lod, .14),
    shinMat,
  );
  shin.name = `garment-trouser-shin-${side < 0 ? 'left' : 'right'}`;
  shin.position.y = -shinLength / 2;
  shin.castShadow = true;
  knee.add(shin);
  const kneecap = new THREE.Mesh(new THREE.SphereGeometry(H * 0.036 * build, 20, 14), shinMat);
  kneecap.scale.set(1, 0.85, 0.95);
  kneecap.castShadow = true;
  knee.add(kneecap);
  // Calf swell: straight tubes for legs were the other half of the mannequin
  // read. This keeps the trouser silhouette human without a skinned mesh.
  const calf = new THREE.Mesh(new THREE.SphereGeometry(H * 0.033 * build, 20, 16), shinMat);
  calf.scale.set(0.94, 1.55, 1.02);
  calf.position.set(0, -shinLength * 0.3, -H * 0.004);
  calf.castShadow = true;
  knee.add(calf);

  const ankle = new THREE.Group();
  ankle.position.y = -shinLength;
  knee.add(ankle);
  // The sole hangs H*0.027 below the ankle, which put every built body about
  // 11 mm under the pavement. Lift the ankle by exactly that remainder so the
  // sole lands on y = 0: the hip and knee keep their authored heights and no
  // bone is scaled. `scripts/lib`-free on purpose — this is build-time maths.
  const ankleRootY = legLength - thighLength - shinLength;
  const soleBottom = ankleRootY - H * 0.027;
  if (soleBottom < 0) ankle.position.y -= soleBottom;

  // Shoe: a sole, a shaped upper and a toe. Boots add a shaft.
  const sole = new THREE.Mesh(new RoundedBoxGeometry(H * 0.076, H * 0.022, H * 0.17, lod ? 1 : 2, H * 0.006), clothing.sole || shoeMat);
  sole.name = `garment-shoe-sole-${side < 0 ? 'left' : 'right'}`;
  sole.position.set(0, -H * 0.016, H * 0.038);
  ankle.add(sole);
  const upper = new THREE.Mesh(new THREE.SphereGeometry(H * 0.044, 26, 18), shoeMat);
  upper.name = `garment-shoe-upper-${side < 0 ? 'left' : 'right'}`;
  upper.scale.set(1.0, 0.62, 1.72);
  upper.position.set(0, H * 0.002, H * 0.038);
  ankle.add(upper);
  if (clothing.kind === 'punk') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.042, H * 0.046, H * 0.12, 12), shoeMat);
    shaft.position.set(0, H * 0.055, -H * 0.005);
    ankle.add(shaft);
  }
  if (!lod) {
    const lace = new THREE.Mesh(new THREE.BoxGeometry(H * 0.028, H * 0.006, H * 0.005), clothing.accent);
    lace.position.set(0, H * 0.02, H * 0.09);
    ankle.add(lace);
  }
  // Toe cap and heel counter: the two panels a real shoe shows first, and what
  // stops the upper from reading as one smooth pod.
  const toeCap = new THREE.Mesh(new RoundedBoxGeometry(H * 0.072, H * 0.03, H * 0.028, lod ? 1 : 2, H * 0.008), clothing.shoePanel || shoeMat);
  toeCap.name = `garment-shoe-toe-${side < 0 ? 'left' : 'right'}`;
  toeCap.position.set(0, -H * 0.004, H * 0.095);
  toeCap.rotation.x = -0.22;
  ankle.add(toeCap);
  const heel = new THREE.Mesh(new RoundedBoxGeometry(H * 0.068, H * 0.036, H * 0.02, lod ? 1 : 2, H * 0.007), clothing.shoePanel || shoeMat);
  heel.name = `garment-shoe-heel-${side < 0 ? 'left' : 'right'}`;
  heel.position.set(0, H * 0.006, -H * 0.028);
  ankle.add(heel);
  return { hip, knee, ankle };
}

/**
 * Build the player. Returns a group whose `userData.rig` matches the walk-cycle
 * contract used by `animateAvatar`, plus studio handles for expression/blink.
 */
export function buildStudioCharacter(avatar = {}, { scale = 1, detail = 'hero', seed, physicalSkin = false } = {}) {
  const palette = resolveAvatarPalette(avatar);
  const look = palette.studio || {};
  const face = FACE_PRESETS[look.face] || FACE_PRESETS.oval;
  const faceRig = resolveFaceRig(avatar);
  const faceExpression = resolveFaceExpression(avatar);
  const finish = FINISH[look.skinFinish] || FINISH.satin;
  const eyes = STUDIO_2026.eyes.find((entry) => entry.id === look.eyes) || STUDIO_2026.eyes[0];
  const brow = STUDIO_2026.brow.find((entry) => entry.id === look.brow) || STUDIO_2026.brow[0];
  const H = palette.height * scale;
  const build = clamp(palette.build, 0.8, 1.25);
  const sex = String(avatarOutfitId(avatar)).startsWith('female') ? 'female' : 'male';
  const outfitId = avatarOutfitId(avatar);
  const drip = resolveDrip(avatar.drip);
  const legacyGear = avatar.streetballGear || {};
  const gear = {...legacyGear,
    jacketColor:drip.top.color||legacyGear.jacketColor,
    jacketTrim:drip.top.trim||legacyGear.jacketTrim,
    sneakerColor:drip.sneakers.color||legacyGear.sneakerColor,
  };
  const kind = drip.top.color ? (drip.top.id.endsWith('hoodie') ? 'hoodie' : 'streetwear')
    : outfitId.includes('suit') ? 'suit' : outfitId.includes('punk') ? 'punk' : 'hoodie';
  const inkFit=drip.inkFit.id==='ink-tank';
  const hairPick=drip.hair.id==='original'?palette.hair.id:drip.hair.id;
  const hairColor=drip.hairColor.color||palette.hairColor.color;
  // One lower level of model detail for the phone and for crowd NPCs: the
  // smallest garment furniture, two fingers per hand and a coarser skull.
  // Nothing that carries the silhouette is dropped, and the rig is identical.
  const lod = detail === 'mobile' || detail === 'npc' ? 1 : 0;

  const skinColor = sculptSkinColor(palette.skin.color,faceRig.undertone);
  /*
   * Stylised skin, by decision. Matte, slightly saturated, one specular band:
   * the face is drawn, not photographed, and it says so on purpose. The
   * physical sheen/clearcoat stack was what produced the porcelain read in
   * closeup without ever crossing into realism.
   */
  const SkinMaterial=physicalSkin&&!lod ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const skin = new SkinMaterial({
    color: skinColor,
    map: skinToneTexture(skinColor),
    roughness: clamp(finish.roughness + 0.14, 0.55, 0.96),
    metalness: 0,
    // A lower environment response keeps a face from reading as porcelain under
    // the studio rim while still catching a highlight on the nose and brow.
    envMapIntensity: 0.42,
    ...(physicalSkin&&!lod ? {clearcoat:.15,clearcoatRoughness:.58,ior:1.43} : {}),
  });
  const hair = new THREE.MeshPhysicalMaterial({
    color: hairColor,
    roughness: 0.58,
    metalness: 0.03,
    // Hair is a dielectric with a forward sheen lobe; the standard material made
    // it read as a moulded plastic cap under the same lights as the skin.
    sheen: 0.32,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(mixColor(hairColor, '#ffffff', 0.22)),
    // A high environment response turned dark hair mint under the teal rim.
    envMapIntensity: 0.7,
  });
  const hairHighlight = new THREE.MeshPhysicalMaterial({
    color: mixColor(hairColor, '#ffffff', 0.1),
    roughness: 0.52,
    metalness: 0.03,
    sheen: 0.4,
    sheenRoughness: 0.5,
  });

  const clothing = {
    kind,
    shirt: studioMaterial(gear.jacketColor || (kind === 'suit' ? '#bdb6a8' : palette.outfit.top), { roughness: 0.82 }),
    jacket: studioMaterial(gear.jacketColor || (kind === 'suit' ? '#1a1c22' : kind === 'punk' ? '#161419' : palette.outfit.top), { roughness: kind === 'suit' ? 0.62 : 0.9 }),
    jacketEdge: studioMaterial(gear.jacketTrim || (kind === 'suit' ? mixColor(palette.outfit.top, '#ffffff', 0.14) : palette.outfit.top), { roughness: 0.72 }),
    tie: studioMaterial(kind === 'suit' ? mixColor(palette.accent, '#080b12', 0.55) : palette.accent, { roughness: 0.6 }),
    sleeve: studioMaterial(gear.jacketColor || (kind === 'suit' ? '#1a1c22' : kind === 'punk' ? '#161419' : palette.outfit.top), { roughness: 0.72 }),
    trousers: studioMaterial(drip.bottom.color || (kind === 'suit' ? '#23262e' : palette.outfit.bottom), { roughness: 0.8 }),
    sole: drip.sneakers.trim ? studioMaterial(drip.sneakers.trim,{roughness:.72}) : null,
    cargo: drip.bottom.id.endsWith('-cargo'),
    shorts: drip.bottom.id==='uptown-shorts',
    waist: studioMaterial('#17181d', { roughness: 0.6, metalness: 0.2 }),
    accent: studioMaterial(palette.accent || palette.outfit.accent, {
      roughness: 0.5,
      metalness: 0.35,
      emissive: palette.accent || palette.outfit.accent,
      emissiveIntensity: 0.12,
    }),
  };
  const shoeColor=gear.sneakerColor||drip.sneakers.color||(kind==='suit'?'#14161c':palette.outfit.shoes);
  const shoes = studioMaterial(shoeColor, {
    roughness: kind === 'suit' ? 0.32 : 0.7,
    metalness: kind === 'suit' ? 0.08 : 0.02,
  });

  clothing.shoePanel=studioMaterial(mixColor(shoeColor,gear.soleColor||drip.sneakers.trim||
    (kind==='suit'?'#555a65':'#b0a59a'),kind==='suit'?.11:.18),{roughness:kind==='suit'?.46:.70,metalness:0});
  // Only close-range full-quality figures run the derivative-based fabric
  // and skin detail. Mobile still uses the same contours, matte PBR and rig.
  if (!lod) {
    bindOpeningSurface(skin, 'skin', true, 1);
    for (const material of [clothing.shirt, clothing.jacket, clothing.sleeve, clothing.trousers]) {
      bindOpeningSurface(material, 'fabric', true, 1);
    }
  }
  const group = new THREE.Group();
  group.name = `studio-character-${outfitId}`;
  const root = new THREE.Group();
  root.name = 'studio-rig';
  group.add(root);

  // Proportions. Seven heads is the realistic standing ratio; the authored
  // low-poly figure was closer to six and read as a toy. `studioProportions`
  // owns the numbers so the fit inspector and the motion engine can read the
  // same skeleton without re-deriving it.
  const proportions = studioProportions({ H, build, sex, face, wingspanScale:palette.bodySculpt.wingspanScale });
  const { headH, headW, headD, legLength, torsoLength, neckLength, shoulderW, hipW, armLength } = proportions;

  const torsoParts = buildTorso({
    H,
    build,
    torsoLength,
    shoulderW,
    hipW,
    clothing,
    materials: { skin, hair },
    sex,
    lod,inkFit,inkChest:drip.inkChest.id,
    muscle:palette.bodySculpt.muscleDefinition,
  });
  const torsoGroup = torsoParts.torso;
  torsoGroup.position.y = legLength + torsoLength / 2;
  root.add(torsoGroup);

  const legs = [];
  const knees = [];
  const ankles = [];
  [-1, 1].forEach((side) => {
    const leg = buildLeg({ side, H, build, hipW, legLength, clothing, skin, shoeMat: shoes, lod });
    // The hip pivot is already at legLength in world; the torso sits above it.
    leg.hip.position.y = legLength;
    root.add(leg.hip);
    legs.push(leg.hip);
    knees.push(leg.knee);
    ankles.push(leg.ankle);
  });

  const arms = [];
  const elbows = [];
  const wrists = [];
  const palms = [];
  [-1, 1].forEach((side) => {
    const arm = buildArm({
      side,
      H,
      build:build*(1+(palette.bodySculpt.muscleDefinition-.5)*.19),
      shoulderW,
      armLength,
      sleeve: clothing.sleeve,
      skin,
      handMat: skin,
      clothing,
      lod,inkFit,inkId:side<0?drip.inkLeft.id:drip.inkRight.id,
    });
    // Arms hang from the shoulder line, in the torso group's local space.
    arm.shoulder.position.y = torsoLength / 2 - H * 0.015;
    torsoGroup.add(arm.shoulder);
    arms.push(arm.shoulder);
    elbows.push(arm.elbow);
    wrists.push(arm.wrist);
    palms.push(arm.palm);
  });

  // Neck and head.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(headW * 0.26, headW * 0.31, neckLength * 1.35, 24), skin);
  neck.name = 'studio-neck';
  neck.position.y = legLength + torsoLength + neckLength * 0.35;
  neck.castShadow = true;
  root.add(neck);
  const neckMark=buildAvatarInk({id:drip.inkNeck.id,placement:'neck',project:(x,y)=>{
    const a=x*.56,py=neckLength*(.14+y*.31);
    const r=headW*(.31-.05*((py+neckLength*.675)/(neckLength*1.35)))+.0015;
    return [Math.sin(a)*r,py,Math.cos(a)*r];
  }});
  if(neckMark)neck.add(neckMark);
  // Trapezius wedges. The neck used to meet the shoulders in a hard step that
  // read as a doll joint whenever the collar sat low.
  [-1, 1].forEach((side) => {
    const trap = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.26, 12, 8), skin);
    trap.scale.set(1.15, 0.46, 0.8);
    trap.position.set(side * shoulderW * 0.22, legLength + torsoLength - headW * 0.02, 0);
    root.add(trap);
  });

  const headGroup = new THREE.Group();
  headGroup.position.y = legLength + torsoLength + neckLength + headH * 0.5;
  headGroup.name = 'studio-head-group';
  const head = buildHead(
    {
      headW,
      headH,
      headD,
      face,
      faceRig,
      physicalSkin,
      hairStyle: hairPick,
      hairColor,drip,
      eyeColor: eyes.color,
      brow,
      facialHair: drip.beard.id==='original'?look.facialHair||'clean':drip.beard.id,
      skullSegments: lod ? 22 : 34,
      seed: seed || `${avatar.name || 'player'}:${outfitId}`,
    },
    { skin, skinColor, hair, hairHighlight, hairColor },
  );
  headGroup.add(head);
  root.add(headGroup);

  // Wardrobe accessories.
  if (palette.accessory.id === 'cap'&&!drip.hat.color) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), clothing.accent);
    cap.position.y = headH * 0.1;
    headGroup.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(headW * 0.52, headH * 0.02, headD * 0.34), clothing.accent);
    brim.position.set(0, headH * 0.08, headD * 0.24);
    headGroup.add(brim);
  }
  if (palette.accessory.id === 'glasses') {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(headW * 0.62, headH * 0.09, headH * 0.015),
      new THREE.MeshPhysicalMaterial({ color: '#14161b', metalness: 0.7, roughness: 0.18 }),
    );
    frame.position.set(0, headW * 0.02, headD * 0.41);
    headGroup.add(frame);
  }
  if (palette.accessory.id === 'phones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(headW * 0.5, headW * 0.035, 6, 18, Math.PI), clothing.accent);
    band.position.y = headH * 0.16;
    headGroup.add(band);
    [-1, 1].forEach((side) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(headW * 0.19, headW * 0.19, headW * 0.08, 14), clothing.accent);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * headW * 0.5, 0, 0);
      headGroup.add(cup);
    });
  }
  if (palette.accessory.id === 'chain') {
    const chain = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderW * 0.2, 0.006, 6, 22),
      new THREE.MeshStandardMaterial({ color: '#e8c76a', metalness: 0.95, roughness: 0.2 }),
    );
    chain.rotation.x = Math.PI / 2.2;
    chain.position.set(0, torsoLength * 0.32, shoulderW * 0.17);
    torsoGroup.add(chain);
  }

  const rig = {
    legs,
    arms,
    knees,
    ankles,
    elbows,
    wrists,
    palms,
    headGroup,
    root,
    torso: torsoParts.body,
    proportions,
    height: H,
    torsoLength,
    legLength,
    studio: {
      head,
      eyes: head.userData.eyes,
      mouth: head.userData.mouth,
      face: head.userData.face,
      blink: 0,
      expression: faceExpression,
      phase: 0,
    },
    faceRig,
  };
  group.userData.rig = rig;
  group.userData.palette = palette;
  group.userData.faceRig = faceRig;
  group.userData.faceExpression = faceExpression;
  group.userData.proportions = proportions;
  group.userData.bodySculpt=palette.bodySculpt;
  group.userData.studio2026 = { outfitId, length: H, face: look.face, eyes: look.eyes, faceRig: true };
  setStudioFace(group, { expression: faceExpression });
  return group;
}

/**
 * The six runtime expressions are combinations of four real pivots: jaw,
 * eyelids, brows and the mouth/lower-lip group. Nothing here is a blendshape
 * or a morphed mesh; it is a small FK face rig on the procedural head.
 */
const EXPRESSION_POSE = {
  neutral: { jaw: 0, brow: 0, browTilt: 0, smile: 0, lid: 0 },
  smile: { jaw: 0.02, brow: 0.07, browTilt: -0.05, smile: 1, lid: 0.16 },
  frown: { jaw: 0, brow: -0.11, browTilt: 0.12, smile: -1, lid: 0.04 },
  surprised: { jaw: 0.38, brow: 0.18, browTilt: 0, smile: 0, lid: -0.04 },
  thinking: { jaw: 0.03, brow: -0.04, browTilt: 0.18, smile: -0.18, lid: 0.08 },
  listen: { jaw: 0.01, brow: 0.1, browTilt: -0.03, smile: 0.22, lid: 0.02 },
};

/**
 * Pose the procedural face from named controls.
 *
 * `jawOpen`, `blink`, `lookX`/`lookY` and `smile` are rig inputs; the preset
 * sets their resting values. Licensed heads have no face handles and return
 * false rather than pretending to animate.
 */
export function setStudioFace(character, {
  expression = 'neutral',
  blink = 0,
  jawOpen,
  lookX = 0,
  lookY = 0,
  smile,
} = {}) {
  const studio = character?.userData?.rig?.studio;
  const face = studio?.face;
  if (!face) return false;
  const preset = EXPRESSION_POSE[expression] || EXPRESSION_POSE.neutral;
  const jaw = Math.max(0, Math.min(0.55, jawOpen == null ? preset.jaw : Number(jawOpen) || 0));
  const lid = Math.max(0, Math.min(1, Math.max(Number(blink) || 0, preset.lid || 0)));
  const mouthSmile = smile == null ? preset.smile : Math.max(-1, Math.min(1, Number(smile) || 0));
  const mouth = face.mouth;

  face.jawPivot.rotation.x = jaw * 0.45;
  face.jawPivot.rotation.z = mouthSmile * 0.008;
  face.eyes.forEach((eye) => {
    eye.rotation.y = Math.max(-1, Math.min(1, Number(lookX) || 0)) * 0.34;
    eye.rotation.x = Math.max(-1, Math.min(1, Number(lookY) || 0)) * 0.22;
  });
  face.lids.forEach((lids) => {
    // The lid is a shutter inside the aperture: it closes by height rather
    // than by rotating a shell around the eyeball.
    if (lids?.upper) lids.upper.scale.y = Math.max(0.0001, lid);
  });
  face.brows.forEach((brow) => {
    const side = brow.userData.side || 1;
    brow.position.y = brow.userData.baseY + preset.brow * 0.12;
    brow.rotation.z = preset.browTilt * side;
  });
  mouth.upperLip.rotation.z = mouthSmile * -0.16;
  mouth.lowerLip.rotation.z = mouthSmile * -0.14;
  mouth.mouthLine.rotation.z = mouthSmile * -0.16;
  mouth.upperLip.scale.x = (mouth.upperLip.userData.baseScaleX || 1) * (1 + Math.max(0, mouthSmile) * 0.04);
  mouth.lowerLip.scale.x = (mouth.lowerLip.userData.baseScaleX || 1) * (1 + Math.max(0, mouthSmile) * 0.04);
  mouth.mouthLine.scale.x = (mouth.mouthLine.userData.baseScaleX || 1) * (1 + Math.max(0, mouthSmile) * 0.04);
  studio.expression = expression;
  studio.blink = lid;
  return true;
}

/** Change the face's expression without rebuilding the body. */
export function setStudioExpression(character, expression = 'neutral') {
  return setStudioFace(character, { expression });
}

/**
 * A small idle performance layer: periodic blink, a talk jaw cycle and optional
 * gaze. Callers can override the expression while a vehicle or a conversation
 * owns the performance.
 */
export function updateStudioFace(character, {
  time = 0,
  expression = 'neutral',
  talking = false,
  lookX = 0,
  lookY = 0,
} = {}) {
  if (!character?.userData?.rig?.studio?.face) return false;
  const phase = ((Number(time) || 0) % 4.2 + 4.2) % 4.2;
  const blink = phase > 3.88 && phase < 4.12 ? Math.sin(((phase - 3.88) / 0.24) * Math.PI) : 0;
  const jawOpen = talking ? 0.16 + 0.08 * (0.5 + 0.5 * Math.sin((Number(time) || 0) * 10)) : undefined;
  return setStudioFace(character, { expression, blink, jawOpen, lookX, lookY });
}

/** True when a character was built by this module, not the legacy rig. */
export function isStudioCharacter(node) {
  return Boolean(node?.userData?.studio2026);
}
