import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { readableSignMaterial } from './meshes.js';
import { mountChesterCourtLife } from './streetball-court-life.js';

const venue = (id, kind, label, x, z) => Object.freeze({ id, kind, label, x, z, radius: 1.8 });

export const CHESTER_COURT = venue('chester-court', 'court', 'Chester Park Pickup', 54, 25.2);
export const WEST_END_COURT = venue('west-end-court', 'court', 'West End Pickup', -79, 23);
export const TGG_BOUTIQUE = venue('tgg-boutique', 'boutique', 'TGG Boutique', -103, 34);

const COURTS = {
  [CHESTER_COURT.id]: { x: 54, z: 30, turn: 0, length: 20, width: 12, y: 0.08, surface: 0x315b53, keys: 0x703f39, lane: 0xc1a285, path: { x: 54, z: 21.4, w: 2.8, d: 7.6 }, sign: { x: 56.5, z: 23.7, turn: Math.PI } },
  [WEST_END_COURT.id]: { x: -69.5, z: 23, turn: Math.PI / 2, length: 24, width: 16, y: 0.22, surface: 0x303c59, keys: 0x68475f, lane: 0xb9ae98, path: { x: -78.55, z: 23, w: 2.5, d: 3.0 }, sign: { x: -78.4, z: 20.4, turn: -Math.PI / 2 } },
};

// Derived from the very slab the venue builds; changing the court's size
// or orientation moves the vegetation exclusion with it.
export function streetballCourtPerimeter(venueId, margin=3) {
  const plan=COURTS[venueId];
  if(!plan)return null;
  const c=Math.abs(Math.cos(plan.turn)),s=Math.abs(Math.sin(plan.turn));
  const x=(plan.length*c+plan.width*s)*.5+margin;
  const z=(plan.length*s+plan.width*c)*.5+margin;
  return {minX:plan.x-x,maxX:plan.x+x,minZ:plan.z-z,maxZ:plan.z+z};
}

const colors = new Map();
function material(color, marker = false) {
  const key = String(color) + marker;
  if (!colors.has(key)) colors.set(key, marker
    ? new THREE.MeshBasicMaterial({ color })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.88 }));
  return colors.get(key);
}

function addBoard(root, label, x, y, z, angle, width, height, options) {
  const board = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    readableSignMaterial(label, { width: 512, height: 144, ...options }));
  board.position.set(x, y, z);
  board.rotation.y = angle;
  board.userData.tggSignText = label;
  board.name = 'streetball-label';
  root.add(board);
}

function footprint(x, z, w, d, top, kind) {
  return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y: top, top, kind };
}

// One mesh per material for all paint strokes, poles and rims. No runtime
// lights, animated dressing, texture downloads, or physics bodies for paint.
function staticGeometry(root) {
  const batches = new Map();
  function place(mat, geometry, x, y, z, rx = 0, ry = 0, rz = 0) {
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(geometry);
  }
  function box(mat, x, y, z, w, h, d) {
    place(mat, new THREE.BoxGeometry(w, h, d), x, y, z);
  }
  function finish() {
    for (const [mat, parts] of batches) {
      const mesh = new THREE.Mesh(mergeGeometries(parts), mat);
      mesh.receiveShadow = !mat.isMeshBasicMaterial;
      root.add(mesh);
      for (const part of parts) part.dispose();
    }
  }
  return { box, place, finish };
}

export function buildStreetballCourt(parent, anchor) {
  const plan = COURTS[anchor.id];
  const { x, z, length, width, y, turn, path, sign } = plan;
  const root = new THREE.Group();
  root.name = 'streetball-venue-' + anchor.id;
  root.position.set(x, 0, z);
  root.rotation.y = turn;
  parent.add(root);
  const grounds = [
    footprint(x, z, turn ? width : length, turn ? length : width, y, 'streetball-floor'),
    footprint(path.x, path.z, path.w, path.d, y - 0.012, 'streetball-path'),
  ];
  const pathPaint = new THREE.Mesh(new THREE.BoxGeometry(path.w, 0.08, path.d), material(plan.lane));
  pathPaint.position.set(path.x, y - 0.052, path.z);
  pathPaint.receiveShadow = true;
  parent.add(pathPaint);

  const { box, place, finish } = staticGeometry(root);
  const paint = material(0xf0e9d8, true);
  const stand = material(0x303539);
  const board = material(0xf1e9d8);
  const rim = material(0xee7a3b);
  box(material(plan.surface), 0, y - 0.075, 0, length, 0.15, width);
  const line = (lx, lz, w, d) => box(paint, lx, y + 0.016, lz, w, 0.012, d);
  const edgeX = length / 2 - 0.56;
  const edgeZ = width / 2 - 0.56;
  line(0, -edgeZ, 2 * edgeX, 0.07);
  line(0, edgeZ, 2 * edgeX, 0.07);
  for (const side of [-1, 1]) line(side * edgeX, 0, 0.07, 2 * edgeZ);
  line(0, 0, 0.07, 2 * edgeZ);
  const ring = (lx, radius, start = 0, span = Math.PI * 2) => place(paint,
    new THREE.RingGeometry(radius - 0.035, radius + 0.035, 32, 1, start, span),
    lx, y + 0.024, 0, -Math.PI / 2);
  ring(0, 1.55);

  const colliders = [];
  const support = (sx, sz, w, d, kind = 'streetball-fixture') => colliders.push({
    ...footprint(sx, sz, w, d, 0, kind), tag: kind, minY: 0, maxY: 3.8,
  });

  for (const side of [-1, 1]) {
    const post = side * (length / 2 - 0.28);
    const face = side * (edgeX - 0.82);
    const basket = face - side * 0.32;
    const foul = side * (edgeX - 3.75);
    box(material(plan.keys), side * (edgeX - 1.875), y + 0.005, 0, 3.75, 0.008, 3.7);
    for (const zLine of [-1.86, 1.86]) line(side * (edgeX - 1.875), zLine, 3.75, 0.055);
    line(foul, 0, 0.055, 3.72);
    ring(foul, 1.66);
    const arc = Math.min(edgeZ - 0.24, 5.35);
    ring(basket, arc, side > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI);

    box(stand, post, y + 1.8, 0, 0.21, 3.6, 0.21);
    box(stand, (post + face) / 2, y + 3.55, 0, Math.abs(post - face), 0.115, 0.14);
    box(board, face, y + 3.58, 0, 0.065, 0.9, 1.62);
    const front = face - side * 0.04;
    for (const nz of [-0.27, 0.27]) box(stand, front, y + 3.33, nz, 0.02, 0.43, 0.045);
    for (const ny of [3.12, 3.54]) box(stand, front, y + ny, 0, 0.02, 0.045, 0.58);
    place(rim, new THREE.TorusGeometry(0.228, 0.024, 5, 18), basket, y + 3.05, 0, -Math.PI / 2);
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      place(board, new THREE.CylinderGeometry(0.009, 0.009, 0.32, 4),
        basket + Math.cos(a) * 0.18, y + 2.88, Math.sin(a) * 0.18, 0.28 * Math.sin(a), 0, -0.28 * Math.cos(a));
    }
    support(x + post * Math.cos(turn), z - post * Math.sin(turn), 0.34, 0.34);
  }

  finish();
  const plaquePost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), stand);
  plaquePost.position.set(sign.x, y + 1.1, sign.z);
  parent.add(plaquePost);
  support(sign.x, sign.z, 0.21, 0.21);
  addBoard(parent, anchor.label, sign.x + Math.sin(sign.turn) * 0.09, y + 2.03,
    sign.z + Math.cos(sign.turn) * 0.09, sign.turn, 3.15, 0.58, { bg: '#273637' });
  const life = mountChesterCourtLife(root,{...plan,label:anchor.id===CHESTER_COURT.id?'CHESTER PARK':'WEST END'});
  if (life) for (const dx of [-1.64,1.64]) {
    const dz=width/2+.75;
    support(x+dx*Math.cos(turn)+dz*Math.sin(turn),z-dx*Math.sin(turn)+dz*Math.cos(turn),.15,.15,'streetball-scoreboard-post');
  }
  return { grounds, colliders, life };
}

// Fits against the existing West End Shops shell, facing its public sidewalk.
// This counter's interaction does not open a fake door or teleport Jordan.
export function buildStreetballBoutique(parent, anchor = TGG_BOUTIQUE) {
  const root = new THREE.Group();
  root.name = 'streetball-venue-' + anchor.id;
  root.position.set(-105.84, 0.25, anchor.z);
  parent.add(root);
  const { box, finish } = staticGeometry(root);
  box(material(0x20232c), 0.03, 1.73, 0, 0.27, 3.46, 4.8);
  box(material(0x86482a), 0.24, 2.64, 0, 0.66, 0.15, 4.94);
  // Display lighting is emissive paint, not a new dynamic light.
  box(material(0xffba69, true), 0.585, 2.62, 0, 0.012, 0.05, 4.8);
  for (const side of [-1, 1]) {
    box(material(0x675767, true), 0.18, 1.38, side * 1.56, 0.055, 1.66, 1.31);
    box(material(0x302c38), 0.22, 0.78, side * 1.56, 0.09, 0.105, 1.25);
    box(material(0xe6d7be), 0.278, 0.9, side * 1.56, 0.06, 0.12, 0.65);
    box(material(side === 1 ? 0x4e9d90 : 0xeb843a), 0.282, 1, side * 1.56 - 0.06, 0.065, 0.13, 0.47);
  }
  box(material(0x434052), 0.18, 1.255, 0, 0.055, 2.5, 1.43);
  box(material(0xc48659), 0.24, 1.18, -0.44, 0.08, 0.24, 0.055);
  finish();
  addBoard(root, 'TGG BOUTIQUE', 0.2, 3.0, 0, Math.PI / 2, 4.2, 0.66, { bg: '#222233' });
  addBoard(root, 'SNEAKERS • CREW APPAREL', 0.237, 1.87, 0, Math.PI / 2, 1.26, 0.36, { bg: '#302535' });
}
