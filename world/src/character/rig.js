/**
 * Rig utilities shared by motion capture, posing tools and procedural clips.
 * Bones keep their bind orientation; everything is expressed as world-space
 * aims relative to a character, which is what landmark tracking produces.
 */
import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _parentQ = new THREE.Quaternion();
const _dirWorld = new THREE.Vector3();

export const RIG_BONES = [
  'Hips',
  'Spine',
  'Chest',
  'Neck',
  'Head',
  'ShoulderL',
  'UpperArmL',
  'ForearmL',
  'HandL',
  'ShoulderR',
  'UpperArmR',
  'ForearmR',
  'HandR',
  'ThighL',
  'ShinL',
  'FootL',
  'ThighR',
  'ShinR',
  'FootR',
];

export function boneOf(char, name) {
  return char?.bones?.[name] || null;
}

export function boneWorldPosition(char, name, target = new THREE.Vector3()) {
  const bone = boneOf(char, name);
  if (!bone) return target;
  return bone.getWorldPosition(target);
}

export function boneWorldDirection(char, name, target = new THREE.Vector3()) {
  const bone = boneOf(char, name);
  if (!bone) return target.set(0, 1, 0);
  const child = bone.children.find((c) => c.isBone);
  const start = bone.getWorldPosition(new THREE.Vector3());
  const end = child ? child.getWorldPosition(new THREE.Vector3()) : start.clone().add(new THREE.Vector3(0, 0.1, 0));
  return target.copy(end).sub(start).normalize();
}

/**
 * Rotate a bone so its local +Y axis points along a world direction.
 * Must be applied parent-first for chains.
 */
export function aimBone(char, name, worldDir) {
  const bone = boneOf(char, name);
  if (!bone || !worldDir || worldDir.lengthSq() < 1e-10) return;
  const parent = bone.parent;
  if (parent) {
    parent.getWorldQuaternion(_parentQ);
    _parentQ.invert();
    _dirWorld.copy(worldDir).normalize().applyQuaternion(_parentQ).normalize();
  } else {
    _dirWorld.copy(worldDir).normalize();
  }
  bone.quaternion.setFromUnitVectors(Y, _dirWorld);
}

/**
 * Aim a bone at a world-space target point.
 */
export function aimBoneAt(char, name, worldPoint) {
  const bone = boneOf(char, name);
  if (!bone) return;
  const origin = bone.getWorldPosition(new THREE.Vector3());
  aimBone(char, name, worldPoint.clone().sub(origin));
}

/**
 * Two-bone IK. Places the chain so the end reaches `target` with a pole hint.
 * Used for hands/feet planted by the mocap solver and for posing.
 */
export function solveTwoBone(char, upperName, lowerName, targetWorld, poleDirection = new THREE.Vector3(0, 0, 1)) {
  const upper = boneOf(char, upperName);
  const lower = boneOf(char, lowerName);
  if (!upper || !lower) return;

  const rootPos = upper.getWorldPosition(new THREE.Vector3());
  const jointPos = lower.getWorldPosition(new THREE.Vector3());
  const endBone = lower.children.find((c) => c.isBone);
  const endPos = endBone
    ? endBone.getWorldPosition(new THREE.Vector3())
    : jointPos.clone().add(new THREE.Vector3(0, 0.2, 0));

  const l1 = jointPos.distanceTo(rootPos);
  const l2 = endPos.distanceTo(jointPos);
  let target = targetWorld.clone();
  const dist = THREE.MathUtils.clamp(rootPos.distanceTo(target), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  const toTarget = target.clone().sub(rootPos).normalize();
  target = rootPos.clone().addScaledVector(toTarget, dist);

  const cosA = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const angleA = Math.acos(cosA);
  const axis = new THREE.Vector3().crossVectors(toTarget, poleDirection).normalize();
  if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
  const upperDir = toTarget.clone().applyAxisAngle(axis, -angleA).normalize();

  const elbow = rootPos.clone().addScaledVector(upperDir, l1);
  aimBone(char, upperName, elbow.clone().sub(rootPos));
  char.group.updateMatrixWorld(true);
  const newJoint = lower.getWorldPosition(new THREE.Vector3());
  aimBone(char, lowerName, target.clone().sub(newJoint));
  char.group.updateMatrixWorld(true);
}

/**
 * Solve one leg (thigh + shin + foot) so the foot reaches `footTarget` in world
 * space. `side` is 'L' or 'R'. `poleDirection` controls which way the knee bends
 * (defaults to +Z forward). Returns the resolved knee and ankle world positions.
 */
export function solveLegIK(char, side, footTarget, poleDirection = new THREE.Vector3(0, 0, 1)) {
  const upper = side === 'L' ? 'ThighL' : 'ThighR';
  const lower = side === 'L' ? 'ShinL' : 'ShinR';
  if (!char.bones[upper] || !char.bones[lower]) return null;
  const hip = char.bones.Hips.getWorldPosition(new THREE.Vector3());
  solveTwoBone(char, upper, lower, footTarget, poleDirection);
  char.group.updateMatrixWorld(true);
  const knee = char.bones[lower].getWorldPosition(new THREE.Vector3());
  const footBone = char.bones[lower].children.find((c) => c.isBone);
  const ankle = footBone ? footBone.getWorldPosition(new THREE.Vector3()) : knee.clone();
  return { side, knee, ankle, hip, foot: footTarget.clone() };
}

/**
 * Solve both legs simultaneously. Returns { left, right } each with knee/ankle/hip.
 */
export function solveBothLegs(char, footTargetL, footTargetR, poleDirection = new THREE.Vector3(0, 0, 1)) {
  const left = solveLegIK(char, 'L', footTargetL, poleDirection);
  const right = solveLegIK(char, 'R', footTargetR, poleDirection);
  return { left, right };
}

/**
 * Compute foot targets for a walking gait cycle. `phase` is 0..1, `speed` is m/s,
 * `hipPosition` is the character's hip world position, `heading` is the travel
 * direction in radians. Returns { left, right } foot targets in world space.
 */
export function computeWalkFootTargets(phase, speed, hipPosition, heading, { strideLength = 0.75, stepHeight = 0.08 } = {}) {
  const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  const right = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  const cycle = (phase + 0.5) % 1;
  const swing = Math.sin(cycle * Math.PI);
  const leftOffset = forward.clone().multiplyScalar((cycle - 0.5) * strideLength);
  const rightOffset = forward.clone().multiplyScalar(((cycle + 0.5) % 1 - 0.5) * strideLength);
  const leftLift = Math.abs(Math.sin(phase * Math.PI)) * stepHeight * speed;
  const rightLift = Math.abs(Math.sin(((phase + 0.5) % 1) * Math.PI)) * stepHeight * speed;
  const leftTarget = hipPosition.clone().add(leftOffset).add(new THREE.Vector3(0, leftLift, 0));
  const rightTarget = hipPosition.clone().add(rightOffset).add(new THREE.Vector3(0, rightLift, 0));
  return { left: leftTarget, right: rightTarget };
}

/**
 * Validate that each foot reached its target within `tolerance` metres.
 */
export function validateFootPlant(char, side, footTarget, tolerance = 0.03) {
  const lower = side === 'L' ? 'ShinL' : 'ShinR';
  const bone = char.bones[lower];
  if (!bone) return { ok: false, error: `missing ${lower}` };
  const footBone = bone.children.find((c) => c.isBone);
  const actual = footBone ? footBone.getWorldPosition(new THREE.Vector3()) : bone.getWorldPosition(new THREE.Vector3());
  const error = actual.distanceTo(footTarget);
  return { ok: error <= tolerance, error, actual, target: footTarget };
}

export function setBoneEuler(char, name, x = 0, y = 0, z = 0) {
  const bone = boneOf(char, name);
  if (!bone) return;
  const rest = char.rest?.[name];
  const offset = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  bone.quaternion.copy(rest ? rest.clone().multiply(offset) : offset);
}

export function poseFromBoneEulers(char, eulerMap = {}) {
  char.resetPose();
  Object.entries(eulerMap).forEach(([name, angles]) => {
    setBoneEuler(char, name, angles[0] || 0, angles[1] || 0, angles[2] || 0);
  });
  char.group.updateMatrixWorld(true);
}

export function listDeformBones(char) {
  return RIG_BONES.filter((name) => !!boneOf(char, name));
}

/**
 * Landmark -> rig mapping used by mocap. Landmark coordinates should already be
 * converted into three.js space (y up, z toward camera).
 */
export function applyBodyLandmarks(char, landmarks, options = {}) {
  if (!char || !landmarks) return;
  const L = landmarks;
  const get = (i) => (L[i] ? new THREE.Vector3(L[i].x, L[i].y, L[i].z) : null);
  const hipsMid = get(23) && get(24) ? get(23).clone().add(get(24)).multiplyScalar(0.5) : null;
  const shoulderMid = get(11) && get(12) ? get(11).clone().add(get(12)).multiplyScalar(0.5) : null;
  const hipL = get(23);
  const hipR = get(24);
  const shoulderL = get(11);
  const shoulderR = get(12);
  const elbowL = get(13);
  const elbowR = get(14);
  const wristL = get(15);
  const wristR = get(16);
  const kneeL = get(25);
  const kneeR = get(26);
  const ankleL = get(27);
  const ankleR = get(28);
  const nose = get(0);

  char.group.updateMatrixWorld(true);

  if (hipsMid) {
    const scale = options.scale || 1;
    const rootY = options.ground ?? 0;
    const restHipY = char.restPositions?.Hips?.y ?? 1;
    const hipsY = THREE.MathUtils.clamp(hipsMid.y * scale + restHipY, 0.1, 3);
    char.group.position.x = options.origin?.x ?? char.group.position.x;
    char.group.position.y = rootY;
    char.group.position.z = options.origin?.z ?? char.group.position.z;
    char.bones.Hips.position.y = hipsY;
    if (hipL && hipR && options.allowTurn) {
      const hipDir = hipL.clone().sub(hipR);
      char.group.rotation.y = Math.atan2(hipDir.z, hipDir.x) - Math.PI / 2;
    }
  }

  // spine chain: hips -> shoulders gives the lean, nose gives head aim.
  if (hipsMid && shoulderMid) {
    aimBone(char, 'Spine', shoulderMid.clone().sub(hipsMid));
    char.group.updateMatrixWorld(true);
    aimBone(char, 'Chest', shoulderMid.clone().sub(hipsMid));
    char.group.updateMatrixWorld(true);
  }
  if (shoulderMid && nose) {
    aimBone(char, 'Neck', nose.clone().sub(shoulderMid));
    char.group.updateMatrixWorld(true);
    aimBone(char, 'Head', nose.clone().sub(shoulderMid));
    char.group.updateMatrixWorld(true);
  }

  const arm = (suffix, shoulder, elbow, wrist) => {
    if (shoulder && elbow) {
      aimBone(char, `UpperArm${suffix}`, elbow.clone().sub(shoulder));
      char.group.updateMatrixWorld(true);
    }
    if (elbow && wrist) {
      aimBone(char, `Forearm${suffix}`, wrist.clone().sub(elbow));
      char.group.updateMatrixWorld(true);
    }
  };
  arm('L', shoulderL, elbowL, wristL);
  arm('R', shoulderR, elbowR, wristR);

  const leg = (suffix, hip, knee, ankle) => {
    if (hip && knee) {
      aimBone(char, `Thigh${suffix}`, knee.clone().sub(hip));
      char.group.updateMatrixWorld(true);
    }
    if (knee && ankle) {
      aimBone(char, `Shin${suffix}`, ankle.clone().sub(knee));
      char.group.updateMatrixWorld(true);
    }
    if (ankle && knee) {
      const forward = new THREE.Vector3(0, -0.1, 0.2);
      aimBone(char, `Foot${suffix}`, forward);
      char.group.updateMatrixWorld(true);
    }
  };
  leg('L', hipL, kneeL, ankleL);
  leg('R', hipR, kneeR, ankleR);

  char.group.updateMatrixWorld(true);
}

/* ------------------------------------------------------------------ *
 * Rig inspection and persistence
 * ------------------------------------------------------------------ */

export function boneHierarchy(char) {
  if (!char?.boneList) return [];
  return char.boneList.map((bone) => ({
    name: bone.name,
    parent: bone.parent?.isBone ? bone.parent.name : null,
    children: bone.children.filter((child) => child.isBone).map((child) => child.name),
    restPosition: (char.restPositions?.[bone.name] || bone.position).toArray(),
    restQuaternion: (char.rest?.[bone.name] || bone.quaternion).toArray(),
  }));
}

/**
 * Read one component of an attribute, interleaved or tightly packed.
 *
 * A glTF loader may hand back an InterleavedBufferAttribute when the exporter
 * shares one buffer across POSITION/JOINTS_0/WEIGHTS_0. Its `.array` is the
 * whole interleaved buffer, so indexing it as if it were tightly packed reads
 * the neighbouring vertices' bytes and invents stray bone references. The
 * attribute's own accessors know the stride.
 */
function attributeComponent(attribute, index, component) {
  const getter = ['getX', 'getY', 'getZ', 'getW'][component];
  if (typeof attribute[getter] === 'function') return attribute[getter](index);
  return attribute.array[index * attribute.itemSize + component];
}

/**
 * Inspect the real skinIndex/skinWeight attributes on a character mesh.
 * Returns counts and structural errors rather than assuming the weights are valid.
 */
export function inspectSkinWeights(mesh, boneCount = 0) {
  const warnings = [];
  const errors = [];
  const skinIndex = mesh?.geometry?.attributes?.skinIndex;
  const skinWeight = mesh?.geometry?.attributes?.skinWeight;
  const position = mesh?.geometry?.attributes?.position;
  const base = {
    vertices: position?.count || 0,
    weightedVertices: 0,
    unweightedVertices: 0,
    nonNormalizedVertices: 0,
    nonFiniteWeights: 0,
    invalidBoneReferences: 0,
    maxInfluences: 0,
    bonesUsed: 0,
    boneCount: boneCount || mesh?.skeleton?.bones?.length || 0,
  };
  if (!skinIndex || !skinWeight) {
    errors.push('The mesh is missing skinIndex/skinWeight attributes.');
    return { ok: false, errors, warnings, stats: base };
  }
  if (!position) {
    errors.push('The mesh is missing a position attribute.');
    return { ok: false, errors, warnings, stats: base };
  }
  const used = new Set();
  for (let i = 0; i < position.count; i += 1) {
    let sum = 0;
    let influences = 0;
    for (let component = 0; component < skinWeight.itemSize; component += 1) {
      const weight = attributeComponent(skinWeight, i, component);
      const boneIndex = attributeComponent(skinIndex, i, component);
      if (!Number.isFinite(weight)) {
        base.nonFiniteWeights += 1;
        continue;
      }
      if (weight <= 1e-6) continue;
      sum += weight;
      influences += 1;
      used.add(boneIndex);
      if (!Number.isInteger(boneIndex) || boneIndex < 0 || boneIndex >= base.boneCount) {
        base.invalidBoneReferences += 1;
      }
    }
    base.maxInfluences = Math.max(base.maxInfluences, influences);
    if (sum < 1e-5) base.unweightedVertices += 1;
    else base.weightedVertices += 1;
    if (sum > 0 && Math.abs(sum - 1) > 0.01) base.nonNormalizedVertices += 1;
  }
  base.bonesUsed = used.size;
  if (base.unweightedVertices) errors.push(`${base.unweightedVertices} vertices have no skin influence.`);
  if (base.invalidBoneReferences) errors.push(`${base.invalidBoneReferences} weights reference missing bones.`);
  if (base.nonFiniteWeights) errors.push(`${base.nonFiniteWeights} skin weights are not finite.`);
  if (base.nonNormalizedVertices) warnings.push(`${base.nonNormalizedVertices} vertices are not normalized to 1.`);
  if (!base.boneCount) errors.push('The skeleton has no bones.');
  if (base.weightedVertices === 0) errors.push('No vertex has a usable skin influence.');
  return { ok: errors.length === 0, errors, warnings, stats: base };
}

export function describeRig(char) {
  if (!char) return null;
  return {
    version: 1,
    boneCount: char.boneList?.length || 0,
    bones: boneHierarchy(char),
    skin: inspectSkinWeights(char.mesh, char.boneList?.length || 0),
    blendshapes: (char.blendshapes || []).map((shape) => ({ ...shape })),
  };
}

export function validateRigDescriptor(descriptor) {
  const errors = [];
  const warnings = [];
  if (!descriptor || typeof descriptor !== 'object') {
    return { ok: false, errors: ['Rig data is missing.'], warnings };
  }
  if (descriptor.version !== 1) errors.push(`Unsupported rig version ${descriptor.version}.`);
  if (!Array.isArray(descriptor.bones) || !descriptor.bones.length) errors.push('Rig data has no bones.');
  const names = new Set();
  (descriptor.bones || []).forEach((bone) => {
    if (!bone?.name) errors.push('A rig bone has no name.');
    else if (names.has(bone.name)) errors.push(`Duplicate bone "${bone.name}".`);
    else names.add(bone.name);
    if (bone?.parent && !descriptor.bones.some((candidate) => candidate.name === bone.parent)) {
      errors.push(`Bone "${bone.name}" references missing parent "${bone.parent}".`);
    }
    if (bone?.restPosition?.length !== 3) errors.push(`Bone "${bone.name}" has no valid rest position.`);
    if (bone?.restQuaternion?.length !== 4) errors.push(`Bone "${bone.name}" has no valid rest rotation.`);
  });
  if (descriptor.skin && !descriptor.skin.ok) {
    errors.push(...(descriptor.skin.errors || ['Skin weights failed validation.']));
  }
  if (descriptor.skin?.warnings?.length) warnings.push(...descriptor.skin.warnings);
  if (!descriptor.blendshapes?.length) warnings.push('No facial blendshape channels are declared.');
  return { ok: errors.length === 0, errors, warnings, stats: { bones: descriptor?.bones?.length || 0 } };
}

export function poseToClip(char, frames, { name = 'Motion Capture', fps = 30, duration } = {}) {
  if (!char || !frames.length) return null;
  const trackMap = new Map();
  frames.forEach((frame) => {
    const t = frame.t;
    Object.entries(frame.quat || {}).forEach(([bone, q]) => {
      const key = `bone:${bone}`;
      if (!trackMap.has(key)) trackMap.set(key, { bone, path: 'quaternion', keys: [] });
      trackMap.get(key).keys.push({ t, v: q });
    });
    if (frame.hipsPos) {
      const key = 'bonePos:Hips';
      if (!trackMap.has(key)) trackMap.set(key, { bone: 'Hips', path: 'position', keys: [] });
      trackMap.get(key).keys.push({ t, v: frame.hipsPos });
    }
    Object.entries(frame.expr || {}).forEach(([expr, value]) => {
      const key = `expr:${expr}`;
      if (!trackMap.has(key)) trackMap.set(key, { path: `expr:${expr}`, keys: [] });
      trackMap.get(key).keys.push({ t, v: value });
    });
  });
  const tracks = [...trackMap.values()].map((track) => ({ ...track, targetId: char.id }));
  return {
    id: `clip_${Date.now().toString(36)}`,
    name,
    duration: duration || Math.max(...frames.map((f) => f.t), 0.1),
    fps,
    loop: false,
    tracks,
    source: 'mocap',
  };
}
