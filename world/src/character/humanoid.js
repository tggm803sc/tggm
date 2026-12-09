/**
 * TGG Character Engine.
 *
 * A full procedural humanoid: parametric body proportions, a 19-bone rig with
 * automatic distance-based skin weights, a morphable head with attachable face
 * parts, wardrobe materials, hairstyles and a live expression layer.
 *
 * Characters are rebuilt from `params`, which keeps projects tiny and lets the
 * AI director, the scanner and the mocap stage all drive the same asset.
 */
import * as THREE from 'three';
import {
  app,
  commit,
  disposeObject,
  newId,
  registerObject,
  setSelection,
  unregisterObject,
} from '../core/state.js';
import { view } from '../core/scene.js';
import { makeMaterial } from '../create/materials.js';
import { describeRig } from './rig.js';

export const DEFAULT_FACE = {
  headWidth: 0.5,
  jaw: 0.5,
  cheek: 0.5,
  brow: 0.5,
  nose: 0.5,
  lips: 0.5,
  eyeSize: 0.5,
  eyeSpacing: 0.5,
  chin: 0.5,
};

export const DEFAULT_EXPRESSION = {
  smile: 0.18,
  jaw: 0.02,
  browRaise: 0,
  blink: 0,
  browAngle: 0,
  pucker: 0,
  frown: 0,
};

export const HAIR_STYLES = ['short', 'long', 'bun', 'afro', 'mohawk', 'ponytail', 'none'];
export const TOP_STYLES = [
  { id: 'tee', label: 'Tee' },
  { id: 'long-sleeve', label: 'Long sleeve' },
  { id: 'jacket', label: 'Jacket' },
  { id: 'tank', label: 'Tank' },
];
export const ACCESSORY_STYLES = [
  { id: 'earrings', label: 'Earrings' },
  { id: 'none', label: 'None' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'cap', label: 'Cap' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'chain', label: 'Chain' },
];
export const FABRIC_FINISHES = [
  { id: 'matte', label: 'Matte', roughness: 0.88, metalness: 0 },
  { id: 'satin', label: 'Satin', roughness: 0.5, metalness: 0.06 },
  { id: 'leather', label: 'Leather', roughness: 0.38, metalness: 0.12 },
];

export const FACIAL_BLENDSHAPES = ['smile', 'jaw', 'pucker', 'frown'];

export function defaultCharacterParams(overrides = {}) {
  return {
    name: 'Nova',
    height: 1.78,
    build: 0.5,
    shoulders: 0.5,
    hips: 0.5,
    headSize: 0.5,
    armLength: 0.5,
    legLength: 0.5,
    skin: '#8d5a3b',
    top: '#1f7a6f',
    pants: '#1b2433',
    shoes: '#0d1016',
    hair: '#171118',
    hairStyle: 'short',
    eyes: '#5b8def',
    topStyle: 'tee',
    accessory: 'earrings',
    fabric: 'matte',
    accessoryColor: '#e6b34a',
    ...overrides,
    face: { ...DEFAULT_FACE, ...(overrides.face || {}) },
    expression: { ...DEFAULT_EXPRESSION, ...(overrides.expression || {}) },
  };
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/* ------------------------------------------------------------------ *
 * Joint layout
 * ------------------------------------------------------------------ */

function computeJoints(p) {
  const h = p.height;
  const hipY = h * (0.46 + (p.legLength - 0.5) * 0.08);
  const torso = h * 0.28;
  const neckY = hipY + torso * 0.98;
  const headR = h * 0.066 * (0.88 + p.headSize * 0.34);
  const headW = headR * (1.42 + (p.face.headWidth - 0.5) * 0.35);
  const headD = headR * 1.62;
  const headH = headR * 2.05;
  const headCenter = new THREE.Vector3(0, neckY + headR * 1.35, 0);
  const shoulderY = neckY - h * 0.028;
  const chestY = hipY + torso * 0.62;
  const spineY = hipY + torso * 0.28;
  const hipHalf = h * 0.088 * (0.86 + p.hips * 0.36);
  const shoulderHalf = h * 0.118 * (0.88 + p.shoulders * 0.36);
  const girth = 0.9 + p.build * 0.32;
  const waist = h * 0.078 * girth;
  const chest = h * 0.104 * girth;
  const armLen = h * (0.295 + p.armLength * 0.1);
  const elbowY = shoulderY - armLen * 0.47;
  const wristY = shoulderY - armLen * 0.92;
  const armOut = shoulderHalf * 0.22;

  const P = {
    hips: new THREE.Vector3(0, hipY, 0),
    spine: new THREE.Vector3(0, spineY, 0),
    chest: new THREE.Vector3(0, chestY, 0),
    neck: new THREE.Vector3(0, neckY, 0),
    head: new THREE.Vector3(0, neckY + headR * 0.12, 0),
    headTop: new THREE.Vector3(0, neckY + headR * 1.12, 0),
    headCenter,
    headR,
    headW,
    headH,
    headD,
    shoulderBaseL: new THREE.Vector3(0.02, shoulderY, 0),
    shoulderBaseR: new THREE.Vector3(-0.02, shoulderY, 0),
    shoulderL: new THREE.Vector3(shoulderHalf, shoulderY, 0),
    shoulderR: new THREE.Vector3(-shoulderHalf, shoulderY, 0),
    elbowL: new THREE.Vector3(shoulderHalf + armOut, elbowY, -0.01),
    elbowR: new THREE.Vector3(-shoulderHalf - armOut, elbowY, -0.01),
    wristL: new THREE.Vector3(shoulderHalf + armOut * 1.7, wristY, 0.015),
    wristR: new THREE.Vector3(-shoulderHalf - armOut * 1.7, wristY, 0.015),
    handTipL: new THREE.Vector3(shoulderHalf + armOut * 2.2, wristY - h * 0.075, 0.03),
    handTipR: new THREE.Vector3(-shoulderHalf - armOut * 2.2, wristY - h * 0.075, 0.03),
    hipL: new THREE.Vector3(hipHalf * 0.86, hipY * 0.99, 0),
    hipR: new THREE.Vector3(-hipHalf * 0.86, hipY * 0.99, 0),
    kneeL: new THREE.Vector3(hipHalf * 0.9, hipY * 0.53, 0.015),
    kneeR: new THREE.Vector3(-hipHalf * 0.9, hipY * 0.53, 0.015),
    ankleL: new THREE.Vector3(hipHalf * 0.92, h * 0.06, 0.02),
    ankleR: new THREE.Vector3(-hipHalf * 0.92, h * 0.06, 0.02),
    toeL: new THREE.Vector3(hipHalf * 0.92, h * 0.028, h * 0.085),
    toeR: new THREE.Vector3(-hipHalf * 0.92, h * 0.028, h * 0.085),
    hipHalf,
    shoulderHalf,
    waistR: waist,
    chestR: chest,
    torsoR: torso,
  };
  return P;
}

const BONE_TREE = [
  ['Hips', null, 'hips', 'spine'],
  ['Spine', 'Hips', 'spine', 'chest'],
  ['Chest', 'Spine', 'chest', 'neck'],
  ['Neck', 'Chest', 'neck', 'head'],
  ['Head', 'Neck', 'head', 'headTop'],
  ['ShoulderL', 'Chest', 'shoulderBaseL', 'shoulderL'],
  ['UpperArmL', 'ShoulderL', 'shoulderL', 'elbowL'],
  ['ForearmL', 'UpperArmL', 'elbowL', 'wristL'],
  ['HandL', 'ForearmL', 'wristL', 'handTipL'],
  ['ShoulderR', 'Chest', 'shoulderBaseR', 'shoulderR'],
  ['UpperArmR', 'ShoulderR', 'shoulderR', 'elbowR'],
  ['ForearmR', 'UpperArmR', 'elbowR', 'wristR'],
  ['HandR', 'ForearmR', 'wristR', 'handTipR'],
  ['ThighL', 'Hips', 'hipL', 'kneeL'],
  ['ShinL', 'ThighL', 'kneeL', 'ankleL'],
  ['FootL', 'ShinL', 'ankleL', 'toeL'],
  ['ThighR', 'Hips', 'hipR', 'kneeR'],
  ['ShinR', 'ThighR', 'kneeR', 'ankleR'],
  ['FootR', 'ShinR', 'ankleR', 'toeR'],
];

function buildSkeleton(P) {
  const bones = [];
  const byName = {};
  const qWorld = {};
  const startKeys = Object.fromEntries(BONE_TREE.map(([name, , startKey]) => [name, startKey]));

  BONE_TREE.forEach(([name, parentName, startKey, endKey]) => {
    const start = P[startKey];
    const end = P[endKey];
    if (!start?.isVector3 || !end?.isVector3) {
      throw new TypeError(
        `Skeleton joint "${name}" is invalid: ${startKey}=${start?.constructor?.name || typeof start}, ${endKey}=${end?.constructor?.name || typeof end}`,
      );
    }
    const dir = end.clone().sub(start);
    if (dir.lengthSq() < 1e-10) dir.set(0, 1, 0);
    dir.normalize();
    const parentBone = parentName ? byName[parentName] : null;
    const parentQ = parentName ? qWorld[parentName] : new THREE.Quaternion();
    const dirLocal = dir.clone().applyQuaternion(parentQ.clone().invert()).normalize();
    const qBase = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dirLocal);
    const bone = new THREE.Bone();
    bone.name = name;
    if (parentBone) parentBone.add(bone);
    bone.quaternion.copy(qBase);
    if (parentName) {
      const parentStart = P[startKeys[parentName]];
      const delta = start.clone().sub(parentStart);
      bone.position.copy(delta.applyQuaternion(parentQ.clone().invert()));
    } else {
      bone.position.copy(start);
    }
    qWorld[name] = parentQ.clone().multiply(qBase);
    byName[name] = bone;
    bones.push(bone);
  });
  return { bones, byName };
}

/* ------------------------------------------------------------------ *
 * Geometry builder
 * ------------------------------------------------------------------ */

class MeshBuilder {
  constructor() {
    this.positions = [];
    this.uvs = [];
    this.indices = [];
    this.hints = [];
    this.groups = [];
  }

  addPart(part, materialIndex, hint) {
    const offset = this.positions.length / 3;
    part.positions.forEach((p, i) => {
      this.positions.push(p[0], p[1], p[2]);
      const uv = part.uvs?.[i] || [0, 0];
      this.uvs.push(uv[0], uv[1]);
      const h = typeof hint === 'function' ? hint(p, i) : hint;
      this.hints.push(Array.isArray(h) ? h : [h]);
    });
    const start = this.indices.length;
    part.indices.forEach((idx) => this.indices.push(idx + offset));
    this.groups.push({ start, count: part.indices.length, materialIndex });
  }

  addThreeGeo(geo, matrix, materialIndex, hint) {
    const g = geo.index ? geo : geo;
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const part = { positions: [], uvs: [], indices: [] };
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      part.positions.push([v.x, v.y, v.z]);
      part.uvs.push(uv ? [uv.getX(i), uv.getY(i)] : [0, 0]);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i += 1) part.indices.push(g.index.getX(i));
    } else {
      for (let i = 0; i < pos.count; i += 1) part.indices.push(i);
    }
    this.addPart(part, materialIndex, hint);
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    this.groups.forEach((g) => geo.addGroup(g.start, g.count, g.materialIndex));
    geo.computeVertexNormals();
    return { geometry: geo, hints: this.hints };
  }
}

function makeTube(points, radiiX, radiiZ, radialSegments = 12, hint, capStart = true, capEnd = true) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const rings = [];
  for (let i = 0; i < points.length; i += 1) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tangent = next.clone().sub(prev);
    if (tangent.lengthSq() < 1e-9) tangent.set(0, 1, 0);
    tangent.normalize();
    const up = Math.abs(tangent.y) > 0.92 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, tangent).normalize();
    const forward = new THREE.Vector3().crossVectors(tangent, right).normalize();
    const ring = [];
    for (let j = 0; j < radialSegments; j += 1) {
      const a = (j / radialSegments) * Math.PI * 2;
      const rx = radiiX[i];
      const rz = radiiZ[i];
      const p = points[i]
        .clone()
        .addScaledVector(right, Math.cos(a) * rx)
        .addScaledVector(forward, Math.sin(a) * rz);
      positions.push([p.x, p.y, p.z]);
      uvs.push([j / radialSegments, i / Math.max(1, points.length - 1)]);
      ring.push(positions.length - 1);
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const j2 = (j + 1) % radialSegments;
      const a = rings[i][j];
      const b = rings[i + 1][j];
      const c = rings[i + 1][j2];
      const d = rings[i][j2];
      indices.push(a, d, c, a, c, b);
    }
  }
  if (capStart) {
    const center = positions.length;
    const p = points[0];
    positions.push([p.x, p.y, p.z]);
    uvs.push([0.5, 0.5]);
    for (let j = 0; j < radialSegments; j += 1) {
      const j2 = (j + 1) % radialSegments;
      indices.push(center, rings[0][j2], rings[0][j]);
    }
  }
  if (capEnd) {
    const center = positions.length;
    const p = points[points.length - 1];
    positions.push([p.x, p.y, p.z]);
    uvs.push([0.5, 0.5]);
    const last = rings[rings.length - 1];
    for (let j = 0; j < radialSegments; j += 1) {
      const j2 = (j + 1) % radialSegments;
      indices.push(center, last[j], last[j2]);
    }
  }
  return { positions, uvs, indices, hint };
}

function makeSphereSurface({
  center,
  rx,
  ry,
  rz,
  segments = 28,
  rings = 18,
  thetaStart = 0,
  thetaLength = Math.PI,
  hint,
  deform,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iy = 0; iy <= rings; iy += 1) {
    const v = iy / rings;
    const theta = thetaStart + v * thetaLength;
    for (let ix = 0; ix <= segments; ix += 1) {
      const u = ix / segments;
      const phi = u * Math.PI * 2;
      const nx = Math.sin(theta) * Math.cos(phi);
      const ny = Math.cos(theta);
      const nz = Math.sin(theta) * Math.sin(phi);
      let x = nx * rx;
      let y = ny * ry;
      let z = nz * rz;
      if (deform) {
        const out = deform({ x, y, z, nx, ny, nz });
        x = out.x;
        y = out.y;
        z = out.z;
      }
      positions.push([center.x + x, center.y + y, center.z + z]);
      uvs.push([u, 1 - v]);
    }
  }
  const row = segments + 1;
  for (let iy = 0; iy < rings; iy += 1) {
    for (let ix = 0; ix < segments; ix += 1) {
      const a = iy * row + ix;
      const b = iy * row + ix + 1;
      const c = (iy + 1) * row + ix + 1;
      const d = (iy + 1) * row + ix;
      indices.push(a, b, c, a, c, d);
    }
  }
  return { positions, uvs, indices, hint };
}

function bodyGeometry(P, params) {
  const builder = new MeshBuilder();
  const { hipY: _hipY } = { hipY: P.hips.y };
  const h = params.height;
  const torsoHint = (p) => {
    const y = p[1];
    if (y < P.hips.y + 0.02) return ['Hips', 'Spine'];
    if (y < P.spine.y + (P.chest.y - P.spine.y) * 0.4) return ['Spine', 'Hips'];
    if (y < P.chest.y) return ['Spine', 'Chest'];
    if (y < P.neck.y) return ['Chest', 'Spine'];
    return ['Neck', 'Chest'];
  };

  // torso: rings from hips to the base of the neck
  const torsoPoints = [];
  const torsoRX = [];
  const torsoRZ = [];
  const profile = [
    { t: 0, rx: P.hipHalf * 1.06, rz: P.hipHalf * 0.74 },
    { t: 0.22, rx: P.waistR * 1.02, rz: P.waistR * 0.74 },
    { t: 0.45, rx: P.waistR * 1.06, rz: P.waistR * 0.78 },
    { t: 0.7, rx: P.chestR * 0.98, rz: P.chestR * 0.68 },
    { t: 0.88, rx: P.shoulderHalf * 0.82, rz: P.chestR * 0.58 },
    { t: 1, rx: P.shoulderHalf * 0.5, rz: P.chestR * 0.42 },
  ];
  const torsoTop = P.neck.y + h * 0.004;
  for (let i = 0; i < 14; i += 1) {
    const t = i / 13;
    let prev = profile[0];
    let next = profile[profile.length - 1];
    for (let k = 0; k < profile.length - 1; k += 1) {
      if (t >= profile[k].t && t <= profile[k + 1].t) {
        prev = profile[k];
        next = profile[k + 1];
        break;
      }
    }
    const local = next.t === prev.t ? 0 : (t - prev.t) / (next.t - prev.t);
    const ease = local * local * (3 - 2 * local);
    torsoPoints.push(new THREE.Vector3(0, P.hips.y - h * 0.03 + (torsoTop - P.hips.y + h * 0.03) * t, 0));
    torsoRX.push(THREE.MathUtils.lerp(prev.rx, next.rx, ease));
    torsoRZ.push(THREE.MathUtils.lerp(prev.rz, next.rz, ease));
  }
  builder.addPart(makeTube(torsoPoints, torsoRX, torsoRZ, 20, torsoHint, true, true), 1, torsoHint);

  // neck
  builder.addPart(
    makeTube(
      [new THREE.Vector3(0, P.neck.y - h * 0.01, 0), new THREE.Vector3(0, P.head.y + h * 0.02, 0)],
      [P.hipHalf * 0.34, P.hipHalf * 0.32],
      [P.hipHalf * 0.3, P.hipHalf * 0.28],
      12,
      ['Neck', 'Head'],
      false,
      true,
    ),
    0,
    ['Neck', 'Head'],
  );

  // head skull
  const fp = params.face;
  const headDeform = ({ x, y, z, ny }) => {
    const t = Math.max(0, -ny);
    let sx = 1;
    let sz = 1;
    let dz = 0;
    const jaw = (fp.jaw - 0.5) * 0.7;
    const chin = (fp.chin - 0.5) * 0.6;
    const cheek = (fp.cheek - 0.5) * 0.5;
    const brow = (fp.brow - 0.5) * 0.45;
    if (ny < 0) {
      const taper = Math.pow(t, 0.9);
      sx *= 1 - Math.max(-0.25, jaw) * taper;
      sz *= 1 - Math.max(-0.2, jaw) * taper * 0.6;
      if (ny < -0.45) dz += chin * Math.pow((-ny - 0.45) / 0.55, 2) * P.headR * 0.35;
    }
    sx *= 1 + cheek * Math.exp(-Math.pow((ny + 0.05) * 3.2, 2)) * 0.14;
    sz *= 1 + cheek * Math.exp(-Math.pow((ny + 0.05) * 3.2, 2)) * 0.1;
    if (ny > 0.05 && ny < 0.55 && z > 0) {
      dz += brow * Math.exp(-Math.pow((ny - 0.3) * 5.5, 2)) * P.headR * 0.22;
    }
    return { x: x * sx, y, z: z * sz + dz };
  };
  builder.addPart(
    makeSphereSurface({
      center: P.headCenter,
      rx: P.headW * 0.86,
      ry: P.headH * 0.5,
      rz: P.headD * 0.5,
      segments: 32,
      rings: 22,
      hint: ['Head'],
      deform: headDeform,
    }),
    0,
    ['Head'],
  );

  // ears
  const earGeo = new THREE.SphereGeometry(1, 12, 10);
  [-1, 1].forEach((side) => {
    const m = new THREE.Matrix4()
      .compose(
        new THREE.Vector3(side * P.headW * 0.84, P.headCenter.y - P.headH * 0.02, -P.headD * 0.03),
        new THREE.Quaternion(),
        new THREE.Vector3(P.headW * 0.11, P.headH * 0.14, P.headD * 0.08),
      );
    builder.addThreeGeo(earGeo, m, 0, ['Head']);
  });

  // nose
  const noseGeo = new THREE.ConeGeometry(P.headW * 0.13 * (0.7 + fp.nose * 0.8), P.headH * 0.2 * (0.7 + fp.nose * 0.7), 7);
  {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(0, P.headCenter.y - P.headH * 0.055, P.headD * 0.47),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.46, 0, 0)),
      new THREE.Vector3(1, 1, 0.7),
    );
    builder.addThreeGeo(noseGeo, m, 0, ['Head']);
  }

  // arms
  [-1, 1].forEach((side) => {
    const suffix = side > 0 ? 'L' : 'R';
    const shoulder = side > 0 ? P.shoulderL : P.shoulderR;
    const elbow = side > 0 ? P.elbowL : P.elbowR;
    const wrist = side > 0 ? P.wristL : P.wristR;
    const handTip = side > 0 ? P.handTipL : P.handTipR;
    const matIndex = ['long-sleeve', 'jacket'].includes(params.topStyle) ? 1 : 0;
    const armHint = [`Shoulder${suffix}`, `UpperArm${suffix}`, `Forearm${suffix}`, `Hand${suffix}`];
    const pts = [shoulder.clone().lerp(elbow, 0.0), shoulder.clone().lerp(elbow, 0.5), elbow, elbow.clone().lerp(wrist, 0.55), wrist];
    const rx = [P.hipHalf * 0.43, P.hipHalf * 0.4, P.hipHalf * 0.31, P.hipHalf * 0.28, P.hipHalf * 0.2];
    const rz = [P.hipHalf * 0.44, P.hipHalf * 0.38, P.hipHalf * 0.3, P.hipHalf * 0.26, P.hipHalf * 0.19];
    builder.addPart(makeTube(pts, rx, rz, 12, armHint, true, false), matIndex, armHint);
    const handGeo = new THREE.SphereGeometry(1, 12, 10);
    const m = new THREE.Matrix4().compose(
      wrist.clone().lerp(handTip, 0.45),
      new THREE.Quaternion(),
      new THREE.Vector3(P.hipHalf * 0.23, P.hipHalf * 0.34, P.hipHalf * 0.2),
    );
    builder.addThreeGeo(handGeo, m, 0, [`Hand${suffix}`, `Forearm${suffix}`]);
    const shoulderGeo = new THREE.SphereGeometry(1, 14, 10);
    const sm = new THREE.Matrix4().compose(
      shoulder,
      new THREE.Quaternion(),
      new THREE.Vector3(P.hipHalf * 0.5, P.hipHalf * 0.48, P.hipHalf * 0.5),
    );
    builder.addThreeGeo(shoulderGeo, sm, params.topStyle === 'tank' ? 0 : 1, [`Shoulder${suffix}`, `UpperArm${suffix}`, 'Chest']);
  });

  // legs
  [-1, 1].forEach((side) => {
    const suffix = side > 0 ? 'L' : 'R';
    const hip = side > 0 ? P.hipL : P.hipR;
    const knee = side > 0 ? P.kneeL : P.kneeR;
    const ankle = side > 0 ? P.ankleL : P.ankleR;
    const toe = side > 0 ? P.toeL : P.toeR;
    const legHint = [`Thigh${suffix}`, `Shin${suffix}`, `Foot${suffix}`, 'Hips'];
    const pts = [hip.clone(), hip.clone().lerp(knee, 0.45), knee, knee.clone().lerp(ankle, 0.5), ankle];
    const rx = [P.hipHalf * 0.62, P.hipHalf * 0.56, P.hipHalf * 0.43, P.hipHalf * 0.4, P.hipHalf * 0.28];
    const rz = [P.hipHalf * 0.62, P.hipHalf * 0.54, P.hipHalf * 0.42, P.hipHalf * 0.38, P.hipHalf * 0.27];
    builder.addPart(makeTube(pts, rx, rz, 14, legHint, true, true), 2, legHint);
    const hipGeo = new THREE.SphereGeometry(1, 14, 10);
    const hm = new THREE.Matrix4().compose(
      hip,
      new THREE.Quaternion(),
      new THREE.Vector3(P.hipHalf * 0.6, P.hipHalf * 0.55, P.hipHalf * 0.6),
    );
    builder.addThreeGeo(hipGeo, hm, 2, [`Thigh${suffix}`, 'Hips']);
    const footGeo = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
    const fm = new THREE.Matrix4().compose(
      ankle.clone().lerp(toe, 0.45).add(new THREE.Vector3(0, -params.height * 0.018, 0)),
      new THREE.Quaternion(),
      new THREE.Vector3(P.hipHalf * 0.46, params.height * 0.055, params.height * 0.16),
    );
    builder.addThreeGeo(footGeo, fm, 3, [`Foot${suffix}`, `Shin${suffix}`]);
  });

  return builder.build();
}

/* ------------------------------------------------------------------ *
 * Skinning
 * ------------------------------------------------------------------ */

function segmentFor(P, name) {
  const map = {
    Hips: ['hips', 'spine'],
    Spine: ['spine', 'chest'],
    Chest: ['chest', 'neck'],
    Neck: ['neck', 'head'],
    Head: ['head', 'headTop'],
    ShoulderL: ['shoulderBaseL', 'shoulderL'],
    UpperArmL: ['shoulderL', 'elbowL'],
    ForearmL: ['elbowL', 'wristL'],
    HandL: ['wristL', 'handTipL'],
    ShoulderR: ['shoulderBaseR', 'shoulderR'],
    UpperArmR: ['shoulderR', 'elbowR'],
    ForearmR: ['elbowR', 'wristR'],
    HandR: ['wristR', 'handTipR'],
    ThighL: ['hipL', 'kneeL'],
    ShinL: ['kneeL', 'ankleL'],
    FootL: ['ankleL', 'toeL'],
    ThighR: ['hipR', 'kneeR'],
    ShinR: ['kneeR', 'ankleR'],
    FootR: ['ankleR', 'toeR'],
  };
  const [a, b] = map[name] || ['hips', 'spine'];
  return { a: P[a], b: P[b] };
}

function distanceToSegment(p, a, b) {
  const ab = b.clone().sub(a);
  const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-8), 0, 1);
  return p.distanceTo(a.clone().addScaledVector(ab, t));
}

function buildSkinWeights(geometry, hints, boneNames, P) {
  const position = geometry.attributes.position;
  const skinIndices = [];
  const skinWeights = [];
  const segments = {};
  boneNames.forEach((name) => {
    segments[name] = segmentFor(P, name);
  });
  for (let i = 0; i < position.count; i += 1) {
    const p = new THREE.Vector3(position.getX(i), position.getY(i), position.getZ(i));
    const allowed = (hints[i] || ['Hips']).filter((name) => segments[name]);
    const list = allowed.length ? allowed : ['Hips'];
    const scored = list.map((name) => {
      const seg = segments[name];
      const d = distanceToSegment(p, seg.a, seg.b);
      return { name, d };
    });
    scored.sort((a, b) => a.d - b.d);
    const top = scored.slice(0, 2);
    const weights = top.map((s) => 1 / Math.pow(s.d + 0.022, 3.1));
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    const pair = [0, 1].map((k) => {
      const entry = top[k] || top[0];
      return { index: boneNames.indexOf(entry.name), weight: (weights[k] || 0) / sum };
    });
    if (pair[1].weight < 0.02) {
      pair[0].weight += pair[1].weight;
      pair[1].weight = 0;
    }
    skinIndices.push(Math.max(0, pair[0].index), Math.max(0, pair[1].index), 0, 0);
    skinWeights.push(pair[0].weight, pair[1].weight, 0, 0);
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

/* ------------------------------------------------------------------ *
 * Face parts, hair, expressions
 * ------------------------------------------------------------------ */

function buildFaceParts(P, params, materials, charId) {
  const parts = {};
  const fp = params.face;
  const skin = materials[0];
  const hairMat = materials[4];
  const gaze = new THREE.Group();
  const eyeWhite = new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.32, metalness: 0 });
  const irisMat = new THREE.MeshStandardMaterial({
    color: params.eyes,
    roughness: 0.22,
    metalness: 0.25,
    emissive: new THREE.Color(params.eyes).multiplyScalar(0.12),
  });
  const eyeR = P.headW * 0.115 * (0.72 + fp.eyeSize * 0.8);
  const eyeX = P.headW * 0.34 * (0.8 + fp.eyeSpacing * 0.45);
  const eyeY = P.headCenter.y + P.headH * 0.075;
  const eyeZ = P.headD * 0.48;
  [-1, 1].forEach((side) => {
    const group = new THREE.Group();
    group.name = side > 0 ? 'Eye.L' : 'Eye.R';
    group.userData.id = `${charId}:${side > 0 ? 'eyeL' : 'eyeR'}`;
    const white = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 18, 14), eyeWhite);
    white.scale.set(1, 1, 0.55);
    group.add(white);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.52, 16, 12), irisMat);
    iris.position.z = eyeR * 0.52;
    iris.scale.set(1, 1, 0.45);
    group.add(iris);
    group.position.set(side * eyeX, eyeY, eyeZ);
    parts[side > 0 ? 'eyeL' : 'eyeR'] = group;
    gaze.add(group);
  });

  const browMat = new THREE.MeshStandardMaterial({ color: params.hair, roughness: 0.9 });
  [-1, 1].forEach((side) => {
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(eyeR * 0.13, eyeR * 1.1, 4, 8), browMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(side * eyeX, eyeY + P.headH * 0.085, eyeZ + P.headD * 0.04);
    brow.scale.z = 0.4;
    brow.name = side > 0 ? 'Brow.L' : 'Brow.R';
    brow.userData.id = `${charId}:${side > 0 ? 'browL' : 'browR'}`;
    parts[side > 0 ? 'browL' : 'browR'] = brow;
    gaze.add(brow);
  });

  // Lips as a morphing mesh: smile / open are real morph targets.
  const lipGeo = new THREE.SphereGeometry(1, 26, 14);
  const base = lipGeo.attributes.position;
  const smile = new Float32Array(base.count * 3);
  const open = new Float32Array(base.count * 3);
  const pucker = new Float32Array(base.count * 3);
  const frown = new Float32Array(base.count * 3);
  for (let i = 0; i < base.count; i += 1) {
    const x = base.getX(i);
    const y = base.getY(i);
    const z = base.getZ(i);
    smile[i * 3] = x;
    smile[i * 3 + 1] = y + x * x * 0.55 + Math.abs(x) * 0.1;
    smile[i * 3 + 2] = z * 0.9;
    open[i * 3] = x;
    open[i * 3 + 1] = y - 0.35 + y * 0.15;
    open[i * 3 + 2] = z;
    pucker[i * 3] = x * 0.48;
    pucker[i * 3 + 1] = y * 0.82;
    pucker[i * 3 + 2] = z * 1.35 + 0.12;
    frown[i * 3] = x;
    frown[i * 3 + 1] = y - x * x * 0.32 - Math.abs(x) * 0.04;
    frown[i * 3 + 2] = z;
  }
  lipGeo.morphAttributes.position = [
    new THREE.Float32BufferAttribute(smile, 3),
    new THREE.Float32BufferAttribute(open, 3),
    new THREE.Float32BufferAttribute(pucker, 3),
    new THREE.Float32BufferAttribute(frown, 3),
  ];
  const lipMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(params.skin).multiplyScalar(0.66),
    roughness: 0.5,
    metalness: 0,
  });
  const mouth = new THREE.Mesh(lipGeo, lipMat);
  mouth.name = 'Mouth';
  mouth.userData.id = `${charId}:mouth`;
  const mouthW = P.headW * 0.36 * (0.75 + fp.lips * 0.5);
  mouth.scale.set(mouthW, P.headH * 0.045 * (0.7 + fp.lips * 0.6), P.headD * 0.055);
  mouth.position.set(0, P.headCenter.y - P.headH * 0.115, P.headD * 0.462);
  mouth.morphTargetDictionary = { smile: 0, jaw: 1, pucker: 2, frown: 3 };
  mouth.morphTargetInfluences = [params.expression.smile, params.expression.jaw, params.expression.pucker || 0, params.expression.frown || 0];
  parts.mouth = mouth;
  gaze.add(mouth);

  const hairGroup = buildHair(P, params, hairMat);
  hairGroup.userData.id = `${charId}:hair`;
  parts.hair = hairGroup;
  parts.gaze = gaze;

  const accessories = buildAccessories(P, params, charId);
  parts.accessoryHead = accessories.head;
  parts.accessoryChest = accessories.chest;
  parts.accessories = accessories;

  return { parts, skin };
}

function buildHair(P, params, hairMat) {
  const group = new THREE.Group();
  group.name = 'Hair';
  const style = params.hairStyle || 'short';
  if (style === 'none') return group;
  const cap = new THREE.Mesh(
    (() => {
      const geo = new THREE.SphereGeometry(1, 30, 20, 0, Math.PI * 2, 0, Math.PI * 0.38);
      geo.scale(P.headW * 0.92, P.headH * 0.52, P.headD * 0.54);
      return geo;
    })(),
    hairMat,
  );
  cap.position.copy(P.headCenter).add(new THREE.Vector3(0, P.headH * 0.015, -P.headD * 0.01));
  group.add(cap);

  if (style === 'long' || style === 'bun' || style === 'ponytail') {
    const back = new THREE.Mesh(
      new THREE.CapsuleGeometry(P.headW * 0.44, P.headH * (style === 'long' ? 0.9 : 0.35), 8, 16),
      hairMat,
    );
    back.position.copy(P.headCenter).add(new THREE.Vector3(0, -P.headH * (style === 'long' ? 0.4 : 0.2), -P.headD * 0.32));
    back.scale.set(1.05, 1, 0.55);
    group.add(back);
  }
  if (style === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(P.headH * 0.19, 16, 12), hairMat);
    bun.position.copy(P.headCenter).add(new THREE.Vector3(0, P.headH * 0.42, -P.headD * 0.22));
    group.add(bun);
  }
  if (style === 'ponytail') {
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(P.headW * 0.12, P.headH * 0.6, 6, 12), hairMat);
    tail.position.copy(P.headCenter).add(new THREE.Vector3(0.03, -P.headH * 0.1, -P.headD * 0.5));
    tail.rotation.x = 0.35;
    group.add(tail);
  }
  if (style === 'afro') {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(P.headH * 0.62, 2), hairMat);
    puff.position.copy(P.headCenter).add(new THREE.Vector3(0, P.headH * 0.12, -P.headD * 0.04));
    puff.scale.set(1.02, 0.95, 0.98);
    group.add(puff);
  }
  if (style === 'mohawk') {
    for (let i = 0; i < 7; i += 1) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(P.headW * 0.055, P.headH * 0.22, 6), hairMat);
      const t = i / 6;
      spike.position.copy(P.headCenter).add(
        new THREE.Vector3(0, P.headH * 0.48, -P.headD * 0.38 + P.headD * 0.72 * t),
      );
      spike.rotation.x = -0.15 + t * 0.25;
      group.add(spike);
    }
  }
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}

function buildAccessories(P, params, charId) {
  const head = new THREE.Group();
  head.name = 'Head accessories';
  const chest = new THREE.Group();
  chest.name = 'Chest accessories';
  const style = params.accessory || 'earrings';
  if (style === 'none') return { head, chest };

  const accessoryMat = new THREE.MeshStandardMaterial({
    color: params.accessoryColor || '#e6b34a',
    metalness: style === 'cap' ? 0.08 : 0.82,
    roughness: style === 'cap' ? 0.72 : 0.28,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#111318', metalness: 0.35, roughness: 0.35 });
  const add = (group, mesh, id) => {
    mesh.userData.id = `${charId}:${id}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  if (style === 'earrings') {
    [-1, 1].forEach((side) => {
      const earring = new THREE.Mesh(new THREE.TorusGeometry(P.headW * 0.045, P.headW * 0.012, 6, 14), accessoryMat);
      earring.position.set(side * P.headW * 0.86, P.headCenter.y - P.headH * 0.16, 0);
      add(head, earring, side > 0 ? 'earringL' : 'earringR');
    });
  } else if (style === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(P.headW * 0.9, P.headW * 0.035, 8, 30, Math.PI), accessoryMat);
    band.position.copy(P.headCenter).add(new THREE.Vector3(0, P.headH * 0.04, 0));
    add(head, band, 'headphoneBand');
    [-1, 1].forEach((side) => {
      const cup = new THREE.Mesh(new THREE.SphereGeometry(P.headW * 0.22, 14, 12), darkMat);
      cup.scale.set(0.65, 1, 0.9);
      cup.position.set(side * P.headW * 0.98, P.headCenter.y - P.headH * 0.02, 0);
      add(head, cup, side > 0 ? 'headphoneCupL' : 'headphoneCupR');
      const trim = new THREE.Mesh(new THREE.TorusGeometry(P.headW * 0.14, P.headW * 0.02, 6, 16), accessoryMat);
      trim.rotation.y = Math.PI / 2;
      trim.position.copy(cup.position).add(new THREE.Vector3(side * -P.headW * 0.04, 0, 0));
      add(head, trim, side > 0 ? 'headphoneTrimL' : 'headphoneTrimR');
    });
  } else if (style === 'cap') {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(P.headW * 0.96, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
      accessoryMat,
    );
    crown.scale.set(1, P.headH * 0.48 / (P.headW * 0.96), 1);
    crown.position.copy(P.headCenter).add(new THREE.Vector3(0, P.headH * 0.2, 0));
    add(head, crown, 'capCrown');
    const brim = new THREE.Mesh(new THREE.BoxGeometry(P.headW * 1.05, P.headH * 0.035, P.headD * 0.52), accessoryMat);
    brim.position.copy(P.headCenter).add(new THREE.Vector3(0, P.headH * 0.2, P.headD * 0.46));
    brim.rotation.x = -0.12;
    add(head, brim, 'capBrim');
  } else if (style === 'glasses') {
    const eyeX = P.headW * 0.34;
    const eyeY = P.headCenter.y + P.headH * 0.075;
    const eyeZ = P.headD * 0.47;
    const lensMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.15,
    });
    [-1, 1].forEach((side) => {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(P.headW * 0.17, P.headW * 0.014, 6, 20), accessoryMat);
      frame.position.set(side * eyeX, eyeY, eyeZ);
      frame.scale.y = 0.78;
      add(head, frame, side > 0 ? 'glassL' : 'glassR');
      const lens = new THREE.Mesh(new THREE.CircleGeometry(P.headW * 0.15, 20), lensMat);
      lens.position.set(side * eyeX, eyeY, eyeZ + 0.002);
      lens.scale.y = 0.78;
      add(head, lens, side > 0 ? 'lensL' : 'lensR');
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(P.headW * 0.28, P.headW * 0.018, P.headW * 0.02), accessoryMat);
    bridge.position.set(0, eyeY, eyeZ);
    add(head, bridge, 'glassBridge');
  } else if (style === 'chain') {
    const chain = new THREE.Mesh(
      new THREE.TorusGeometry(P.chestR * 0.58, P.headW * 0.012, 6, 30),
      accessoryMat,
    );
    chain.rotation.x = Math.PI / 2;
    chain.scale.z = 0.72;
    chain.position.set(0, P.neck.y - params.height * 0.045, P.chestR * 0.12);
    add(chest, chain, 'chain');
    const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(P.headW * 0.08, 0), accessoryMat);
    pendant.position.set(0, P.neck.y - params.height * 0.13, P.chestR * 0.36);
    add(chest, pendant, 'chainPendant');
  }
  return { head, chest };
}

function attachToBone(bone, group, characterGroup) {
  characterGroup.updateMatrixWorld(true);
  const toAttach = [...group.children];
  toAttach.forEach((child) => {
    group.remove(child);
    bone.attach(child);
  });
  bone.updateMatrixWorld(true);
}

function attachToHead(headBone, group, characterGroup) {
  attachToBone(headBone, group, characterGroup);
}

/* ------------------------------------------------------------------ *
 * Character assembly
 * ------------------------------------------------------------------ */

export function createCharacter(input = {}) {
  const params = defaultCharacterParams(input);
  const id = input.id || newId('char');
  const group = new THREE.Group();
  group.name = params.name || 'Character';
  group.userData.id = id;
  group.userData.character = { params: { ...params } };
  group.userData.type = 'character';

  const P = computeJoints(params);
  const { bones, byName } = buildSkeleton(P);
  const hips = byName.Hips;
  group.add(hips);

  const builder = bodyGeometry(P, params);
  const boneNames = bones.map((b) => b.name);
  buildSkinWeights(builder.geometry, builder.hints, boneNames, P);

  const fabric = FABRIC_FINISHES.find((f) => f.id === params.fabric) || FABRIC_FINISHES[0];
  const skinMat = makeMaterial({ color: params.skin, roughness: 0.62, metalness: 0 });
  skinMat.name = 'Skin';
  const topMat = makeMaterial({ color: params.top, roughness: fabric.roughness, metalness: fabric.metalness });
  topMat.name = 'Top';
  const pantsMat = makeMaterial({
    color: params.pants,
    roughness: fabric.id === 'matte' ? 0.95 : Math.min(0.98, fabric.roughness + 0.1),
    metalness: fabric.metalness * 0.5,
  });
  pantsMat.name = 'Pants';
  const shoesMat = makeMaterial({ color: params.shoes, roughness: 0.5, metalness: 0.1 });
  shoesMat.name = 'Shoes';
  const hairMat = makeMaterial({ color: params.hair, roughness: 0.88, metalness: 0 });
  hairMat.name = 'Hair';
  const materials = [skinMat, topMat, pantsMat, shoesMat, hairMat];

  const mesh = new THREE.SkinnedMesh(builder.geometry, materials);
  mesh.name = 'Body';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  mesh.updateMatrixWorld(true);

  const { parts } = buildFaceParts(P, params, materials, id);
  const headBone = byName.Head;
  group.add(parts.gaze);
  attachToHead(headBone, parts.gaze, group);
  group.add(parts.hair);
  attachToHead(headBone, parts.hair, group);
  group.add(parts.accessoryHead);
  attachToHead(headBone, parts.accessoryHead, group);
  group.add(parts.accessoryChest);
  attachToBone(byName.Chest, parts.accessoryChest, group);

  const rest = {};
  bones.forEach((b) => {
    rest[b.name] = b.quaternion.clone();
  });
  const restPositions = {};
  bones.forEach((b) => {
    restPositions[b.name] = b.position.clone();
  });

  const expressionBase = {
    eyeLY: parts.eyeL.position.y,
    eyeRY: parts.eyeR.position.y,
    browLY: parts.browL.position.y,
    browRY: parts.browR.position.y,
    browLZ: parts.browL.rotation.z,
    browRZ: parts.browR.rotation.z,
  };
  const blendshapes = FACIAL_BLENDSHAPES.map((name, index) => ({ name, index, target: 'Mouth' }));

  const char = {
    id,
    group,
    mesh,
    bones: byName,
    boneList: bones,
    rest,
    restPositions,
    params,
    parts,
    expression: { ...DEFAULT_EXPRESSION, ...(params.expression || {}) },
    headGeometry: P,
    skeleton,
    blendshapes,
    getRigDescriptor() {
      return describeRig(this);
    },
    setExpression(expr = {}) {
      this.expression = { ...this.expression, ...expr };
      this.params.expression = { ...this.expression };
      const e = this.expression;
      const blink = THREE.MathUtils.clamp(e.blink ?? 0, 0, 1);
      [this.parts.eyeL, this.parts.eyeR].forEach((eye) => {
        eye.scale.y = 1 - blink * 0.92;
      });
      const raise = (e.browRaise ?? 0) * P.headH * 0.05;
      const smile = THREE.MathUtils.clamp(e.smile ?? 0, 0, 1);
      const browLift = raise + smile * P.headH * 0.012;
      this.parts.browL.position.y = expressionBase.browLY + browLift;
      this.parts.browR.position.y = expressionBase.browRY + browLift;
      const tilt = (e.browAngle ?? 0) * 0.35;
      this.parts.browL.rotation.z = expressionBase.browLZ + tilt;
      this.parts.browR.rotation.z = expressionBase.browRZ - tilt;
      if (this.parts.mouth?.morphTargetInfluences) {
        this.parts.mouth.morphTargetInfluences[0] = smile;
        this.parts.mouth.morphTargetInfluences[1] = THREE.MathUtils.clamp(e.jaw ?? 0, 0, 1);
        this.parts.mouth.morphTargetInfluences[2] = THREE.MathUtils.clamp(e.pucker ?? 0, 0, 1);
        this.parts.mouth.morphTargetInfluences[3] = THREE.MathUtils.clamp(e.frown ?? 0, 0, 1);
      }
      return this.expression;
    },
    applyPose(pose) {
      if (!pose) return;
      Object.entries(pose.quat || {}).forEach(([name, q]) => {
        const bone = this.bones[name];
        if (bone) bone.quaternion.fromArray(q);
      });
      Object.entries(pose.pos || {}).forEach(([name, p]) => {
        const bone = this.bones[name];
        if (bone) bone.position.fromArray(p);
      });
      this.group.updateMatrixWorld(true);
    },
    capturePose() {
      const quat = {};
      const pos = {};
      this.boneList.forEach((bone) => {
        quat[bone.name] = bone.quaternion.toArray();
        pos[bone.name] = bone.position.toArray();
      });
      return { quat, pos };
    },
    resetPose() {
      this.boneList.forEach((bone) => {
        bone.quaternion.copy(this.rest[bone.name]);
        bone.position.copy(this.restPositions[bone.name]);
      });
      this.group.updateMatrixWorld(true);
    },
    dispose() {
      disposeObject(this.group);
    },
  };
  char.setExpression(char.expression);
  char.group.userData.characterInstance = char;
  registerObject(group);
  app.characters.set(id, char);
  return char;
}

export function addCharacter(overrides = {}) {
  const char = createCharacter(overrides);
  groupPlaceInFront(char.group);
  view.world.add(char.group);
  registerObject(char.group);
  app.characters.set(char.id, char);
  setSelection([char.group]);
  commit(`Add character ${char.params.name}`);
  return char;
}

function groupPlaceInFront(group) {
  const target = view.controls.target;
  group.position.set(target.x, 0, target.z);
  if (view.camera) {
    const dir = new THREE.Vector3().subVectors(view.camera.position, target);
    dir.y = 0;
    if (dir.lengthSq() > 0.0001) {
      group.rotation.y = Math.atan2(dir.x, dir.z);
    }
  }
}

export function rebuildCharacter(char, patch = {}, { silent = false } = {}) {
  const parent = char.group.parent;
  const position = char.group.position.clone();
  const quaternion = char.group.quaternion.clone();
  const scale = char.group.scale.clone();
  const pose = char.capturePose();
  const expression = { ...char.expression };
  const next = createCharacter({ ...char.params, ...patch, id: char.id });
  next.group.position.copy(position);
  next.group.quaternion.copy(quaternion);
  next.group.scale.copy(scale);
  next.applyPose(pose);
  next.setExpression(expression);
  unregisterObject(char.group);
  char.group.userData.characterInstance = null;
  parent?.remove(char.group);
  char.dispose();
  parent?.add(next.group);
  registerObject(next.group);
  app.characters.set(next.id, next);
  if (app.selection.includes(char.group) || app.selection.length === 0) setSelection([next.group]);
  if (!silent) commit('Character updated');
  return next;
}

export function randomCharacter(overrides = {}) {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const skinTones = ['#f2d0b5', '#e0ac86', '#c68863', '#a06a45', '#8d5a3b', '#6b4229', '#4b2c1d', '#3a2418'];
  const outfitPalettes = [
    ['#1f7a6f', '#1b2433', '#0d1016'],
    ['#8b1e3f', '#20242e', '#111318'],
    ['#d97706', '#1f2937', '#0b0d10'],
    ['#4c1d95', '#111827', '#0a0b0f'],
    ['#0ea5e9', '#0f172a', '#020617'],
    ['#f5f5f4', '#374151', '#111827'],
    ['#15803d', '#1c1917', '#0c0a09'],
    ['#be123c', '#27272a', '#09090b'],
  ];
  const palette = pick(outfitPalettes);
  const hairColors = ['#171118', '#2b1b12', '#6b4423', '#d8b26a', '#8a2b2b', '#d1d5db', '#3b2f6b'];
  const face = {
    headWidth: Math.random(),
    jaw: 0.25 + Math.random() * 0.7,
    cheek: Math.random(),
    brow: Math.random(),
    nose: Math.random(),
    lips: Math.random(),
    eyeSize: Math.random(),
    eyeSpacing: Math.random(),
    chin: Math.random(),
  };
  const hairstyle = pick(HAIR_STYLES);
  return defaultCharacterParams({
    name: pick(['Nova', 'Kairo', 'Sable', 'Imani', 'Rune', 'Vex', 'Ayo', 'Lyric', 'Juno', 'Tariq', 'Sena', 'Kira']),
    height: 1.58 + Math.random() * 0.38,
    build: Math.random(),
    shoulders: Math.random(),
    hips: Math.random(),
    headSize: 0.3 + Math.random() * 0.5,
    armLength: Math.random(),
    legLength: Math.random(),
    skin: pick(skinTones),
    top: palette[0],
    pants: palette[1],
    shoes: palette[2],
    hair: pick(hairColors),
    hairStyle: hairstyle,
    eyes: pick(['#5b8def', '#2f6f4e', '#6b4226', '#2a2a2a', '#7c3aed', '#0ea5e9']),
    topStyle: pick(TOP_STYLES).id,
    accessory: pick(ACCESSORY_STYLES).id,
    fabric: pick(FABRIC_FINISHES).id,
    accessoryColor: pick(['#e6b34a', '#d1d5db', '#7dd3fc', '#f472b6', '#84cc16']),
    face,
    expression: { ...DEFAULT_EXPRESSION, smile: 0.2 + Math.random() * 0.4 },
    ...overrides,
  });
}

export function characterSummary(char) {
  if (!char) return 'No character';
  const p = char.params;
  return `${p.name} · ${p.height.toFixed(2)}m · ${p.hairStyle} hair · ${p.topStyle || 'tee'} · ${p.accessory || 'earrings'}`;
}

export function currentCharacter() {
  const selected = app.selection[0];
  if (!selected) return null;
  let node = selected;
  while (node) {
    if (node.userData?.characterInstance) return node.userData.characterInstance;
    node = node.parent;
  }
  if (selected.userData?.id && app.characters.has(selected.userData.id)) {
    return app.characters.get(selected.userData.id);
  }
  return null;
}

export function anyCharacter() {
  return app.selection.length ? currentCharacter() || [...app.characters.values()][0] : [...app.characters.values()][0];
}

/* ------------------------------------------------------------------ *
 * Realistic clothed NPCs
 * ------------------------------------------------------------------ */

export const NPC_NAMES = [
  'Aris', 'Benn', 'Cass', 'Dari', 'Elan', 'Finn', 'Gale', 'Halo', 'Idris', 'Joss',
  'Kira', 'Lumi', 'Mira', 'Nico', 'Oren', 'Pax', 'Quin', 'Remi', 'Sage', 'Tari',
  'Uma', 'Vale', 'Wren', 'Xiao', 'Yara', 'Zane',
];

// Realistic clothed outfit combinations: [top, pants, shoes] with matching fabric.
export const NPC_OUTFIT_PALETTES = [
  ['#1f7a6f', '#1b2433', '#0d1016'],   // teal / charcoal / black
  ['#8b1e3f', '#20242e', '#111318'],   // maroon / slate / near-black
  ['#d97706', '#1f2937', '#0b0d10'],   // amber / dark-gray / black
  ['#4c1d95', '#111827', '#0a0b0f'],   // violet / navy / black
  ['#0ea5e9', '#0f172a', '#020617'],   // sky / deep-navy / black
  ['#f5f5f4', '#374151', '#111827'],   // off-white / gray / near-black
  ['#15803d', '#1c1917', '#0c0a09'],   // green / brown-black / black
  ['#be123c', '#27272a', '#09090b'],   // rose / warm-gray / black
  ['#0891b2', '#1e293b', '#0f172a'],   // cyan / slate / dark-slate
  ['#7c3aed', '#312e81', '#1e1b4b'],   // purple / indigo / dark-indigo
];

export const NPC_BODY_TYPES = [
  { height: 1.60, build: 0.35, shoulders: 0.40, hips: 0.45, legLength: 0.55, headSize: 0.45 },
  { height: 1.72, build: 0.50, shoulders: 0.55, hips: 0.50, legLength: 0.50, headSize: 0.50 },
  { height: 1.84, build: 0.65, shoulders: 0.60, hips: 0.45, legLength: 0.60, headSize: 0.55 },
  { height: 1.58, build: 0.40, shoulders: 0.45, hips: 0.55, legLength: 0.45, headSize: 0.50 },
  { height: 1.90, build: 0.55, shoulders: 0.70, hips: 0.40, legLength: 0.65, headSize: 0.45 },
];

function pickNPC(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Generate params for a realistic clothed NPC. Body proportions and clothing
 * are drawn from curated presets so NPCs look like grounded pedestrians rather
 * than player avatars. Pass `overrides` to pin any field (e.g. a specific
 * height or outfit).
 */
export function createNPC(overrides = {}) {
  const body = pickNPC(NPC_BODY_TYPES);
  const palette = pickNPC(NPC_OUTFIT_PALETTES);
  const hairColors = ['#171118', '#2b1b12', '#6b4423', '#d8b26a', '#8a2b2b', '#d1d5db', '#3b2f6b', '#4a3f35'];
  const eyeColors = ['#5b8def', '#2f6f4e', '#6b4226', '#2a2a2a', '#7c3aed', '#0ea5e9', '#9ca3af'];
  const fabrics = ['matte', 'satin', 'leather'];
  const face = {
    headWidth: 0.4 + Math.random() * 0.4,
    jaw: 0.25 + Math.random() * 0.7,
    cheek: Math.random(),
    brow: Math.random(),
    nose: Math.random(),
    lips: Math.random(),
    eyeSize: Math.random(),
    eyeSpacing: Math.random(),
    chin: Math.random(),
  };
  const params = defaultCharacterParams({
    name: pickNPC(NPC_NAMES),
    ...body,
    skin: ['#f2d0b5', '#e0ac86', '#c68863', '#a06a45', '#8d5a3b', '#6b4229', '#4b2c1d', '#3a2418'][Math.floor(Math.random() * 8)],
    top: palette[0],
    pants: palette[1],
    shoes: palette[2],
    hair: pickNPC(hairColors),
    eyes: pickNPC(eyeColors),
    topStyle: pickNPC(TOP_STYLES).id,
    accessory: pickNPC(['none', 'earrings', 'glasses', 'cap']).id,
    fabric: pickNPC(fabrics),
    accessoryColor: pickNPC(['#e6b34a', '#d1d5db', '#7dd3fc', '#f472b6', '#84cc16']),
    face,
    expression: { ...DEFAULT_EXPRESSION, smile: 0.1 + Math.random() * 0.3 },
  });
  return { ...params, ...overrides };
}

/**
 * Generate params for a small clothed crowd. Each NPC gets a distinct body and
 * outfit so the group reads as individual pedestrians, not clones.
 */
export function createNPCCrowd(count = 6, overrides = {}) {
  const npcs = [];
  const usedPalettes = [...NPC_OUTFIT_PALETTES].sort(() => Math.random() - 0.5);
  const usedBodies = [...NPC_BODY_TYPES].sort(() => Math.random() - 0.5);
  const usedNames = [...NPC_NAMES].sort(() => Math.random() - 0.5);
  for (let i = 0; i < count; i += 1) {
    const body = usedBodies[i % usedBodies.length];
    const palette = usedPalettes[i % usedPalettes.length];
    npcs.push(createNPC({ ...body, name: usedNames[i % usedNames.length], top: palette[0], pants: palette[1], shoes: palette[2], ...overrides }));
  }
  return npcs;
}
