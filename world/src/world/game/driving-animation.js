/**
 * A small procedural driving layer layered over the seated authored rig.
 *
 * The shared clip library has no driving animation. The seated clip plants the
 * hips and knees; this module adds the missing driver performance on top:
 * hands forward to the wheel, steering response, pedal feet, a gear hand where
 * the rig exposes one, and a mirror glance. It is explicitly a procedural
 * animation layer, not an authored driving clip.
 *
 * Bones are reset to the sampled seated pose every frame before the driving
 * offset is applied, so a mixer update cannot accumulate the previous frame.
 * The procedural Studio 2026 rig uses its shoulder/elbow/hip/knee handles; the
 * authored rigs use the bones both licensed families expose.
 */
import * as THREE from 'three';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const AUTHORED_GROUPS = Object.freeze({
  upperArm: [['UpperArm.L', 'LeftArm'], ['UpperArm.R', 'RightArm']],
  lowerArm: [['LowerArm.L', 'LeftForeArm'], ['LowerArm.R', 'RightForeArm']],
  hand: [['Hand.L', 'LeftHand'], ['Hand.R', 'RightHand']],
  // The proximal middle-finger joint is where the rim sits in a closed grip.
  contact: [['HandMiddle2.L', 'LeftHandMiddle2'], ['HandMiddle2.R', 'RightHandMiddle2']],
  upperLeg: [['UpperLeg.L', 'LeftUpLeg'], ['UpperLeg.R', 'RightUpLeg']],
  lowerLeg: [['LowerLeg.L', 'LeftLeg'], ['LowerLeg.R', 'RightLeg']],
  foot: [['Foot.L', 'LeftFoot'], ['Foot.R', 'RightFoot']],
  // The toe joint, not the ankle, is what presses a pedal. Casual Man and the
  // cast rigs expose it; the procedural fallback does not, so it gets no foot IK.
  toe: [['Toe.L', 'LeftToeBase'], ['Toe.R', 'RightToeBase']],
  head: ['Head', 'head'],
  neck: ['Neck', 'neck'],
  chest: ['Chest', 'Spine01'],
  hips: ['Hips'],
  // The fitted seat pose rotates the pelvis and spine, never scales them.
  spine: ['Spine'],
  spine1: ['Spine1', 'Spine01'],
  spine2: ['Spine2'],
});

function findBones(root, names) {
  const result = [];
  if (!root) return result;
  root.traverse((node) => {
    if (node.isBone && names.includes(node.name)) result.push(node);
  });
  return result;
}

export function boneFor(root, names) {
  if (!root) return null;
  for (const name of names) {
    let found = null;
    root.traverse((node) => {
      if (!found && node.isBone && node.name === name) found = node;
    });
    if (found) return found;
  }
  return null;
}

const scratchEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const scratchQuaternion = new THREE.Quaternion();
const scratchJoint = new THREE.Vector3();
const scratchEffector = new THREE.Vector3();
const scratchToEffector = new THREE.Vector3();
const scratchToTarget = new THREE.Vector3();
const scratchStart = new THREE.Vector3();
const scratchGoal = new THREE.Vector3();
const scratchAim = new THREE.Vector3();
const scratchEnd = new THREE.Vector3();

const scratchAxis = new THREE.Quaternion();
const scratchWorld = new THREE.Quaternion();
const scratchRoot = new THREE.Vector3();
const scratchKnee = new THREE.Vector3();
const scratchEndEffector = new THREE.Vector3();
const scratchDirection = new THREE.Vector3();
const scratchSide = new THREE.Vector3();
const scratchKneeTarget = new THREE.Vector3();
  const scratchClosest = new THREE.Vector3();
  const scratchPole = new THREE.Vector3();


/** Rotate one arm joint so the effector moves toward the target. */
function aimJointAt(joint, effector, target) {
  if (!joint || !effector || !target) return;
  joint.updateWorldMatrix(true, false);
  const jointPoint = joint.getWorldPosition(scratchJoint);
  const effectorPoint = effector.getWorldPosition(scratchEffector);
  const toEffector = scratchToEffector.copy(effectorPoint).sub(jointPoint);
  const toTarget = scratchToTarget.copy(target).sub(jointPoint);
  if (toEffector.lengthSq() < 1e-8 || toTarget.lengthSq() < 1e-8) return;
  const delta = scratchAxis.setFromUnitVectors(toEffector.normalize(), toTarget.normalize());
  const world = joint.getWorldQuaternion(scratchWorld);
  delta.multiply(world);
  if (joint.parent) {
    joint.parent.getWorldQuaternion(world).invert();
    joint.quaternion.copy(world.multiply(delta));
  } else {
    joint.quaternion.copy(delta);
  }
  joint.updateWorldMatrix(false, true);
}

/**
 * Two-bone reach solved as a triangle, not as an iterative sweep. The effector
 * is rigid to the lower joint, so the hip/elbow, knee/elbow and toe/hand form a
 * fixed triangle that only the two joints rotate. Placing the middle joint on
 * that triangle and aiming each bone once lands the effector on the target in a
 * single pass. A fixed-iteration CCD sweep stalled near full extension and left
 * the licensed right toe 12 mm short of the accelerator.
 */
export function solveTwoBoneReach({ upper, lower, effector, target, weight = 1, pole = null }) {
  if (!upper || !effector || !target) return null;
  const start = effector.getWorldPosition(scratchStart);
  const goal = scratchGoal.copy(target);
  const blend = clamp(Number(weight), 0, 1);
  if (blend <= 0) return { gap: start.distanceTo(goal) };
  const aimPoint = scratchAim.copy(start).lerp(goal, blend);

  const root = upper.getWorldPosition(scratchRoot);
  const knee = lower.getWorldPosition(scratchKnee);
  const end = effector.getWorldPosition(scratchEndEffector);
  const upperLength = root.distanceTo(knee);
  const lowerLength = knee.distanceTo(end);
  if (upperLength < 1e-6 || lowerLength < 1e-6) {
    aimJointAt(upper, effector, aimPoint);
    return { gap: effector.getWorldPosition(scratchEnd).distanceTo(goal) };
  }

  const reach = root.distanceTo(aimPoint);
  const minReach = Math.abs(upperLength - lowerLength) + 1e-4;
  const maxReach = upperLength + lowerLength - 1e-4;
  const distance = clamp(reach, minReach, maxReach);
  const direction = scratchDirection.copy(aimPoint).sub(root);
  if (direction.lengthSq() < 1e-10) return { gap: end.distanceTo(goal) };
  direction.normalize();

  // A fitted seat can supply a knee pole. Without one, keep the knee/elbow on
  // its current side of the hip-to-target line, as the seated pose does.
  const side = scratchSide.copy(knee).sub(root);
  side.addScaledVector(direction, -side.dot(direction));
  if (pole && (pole.x || pole.y || pole.z)) {
    const hint = scratchPole.copy(pole);
    hint.addScaledVector(direction, -hint.dot(direction));
    if (hint.lengthSq() > 1e-8) side.copy(hint);
  }
  if (side.lengthSq() < 1e-10) {
    side.set(0, 1, 0).addScaledVector(direction, -direction.y);
    if (side.lengthSq() < 1e-10) side.set(1, 0, 0).addScaledVector(direction, -direction.x);
  }
  side.normalize();
  const cosine = clamp(
    (upperLength * upperLength + distance * distance - lowerLength * lowerLength) / (2 * upperLength * distance),
    -1,
    1,
  );
  const sine = Math.sqrt(Math.max(0, 1 - cosine * cosine));
  const kneeTarget = scratchKneeTarget.copy(root)
    .addScaledVector(direction, upperLength * cosine)
    .addScaledVector(side, upperLength * sine);
  aimJointAt(upper, lower, kneeTarget);

  const closest = scratchClosest.copy(root).addScaledVector(direction, distance);
  aimJointAt(lower, effector, distance === reach ? aimPoint : closest);
  // Measured against the unmatched target, so an unreachable pedal still
  // reports a gap instead of being rounded into contact.
  return { gap: effector.getWorldPosition(scratchEnd).distanceTo(goal) };
}

/**
 * Put the toe joint on the pedal contact. The toe is rigidly attached to the
 * foot, so rotating the upper/lower leg moves it like any other effector; the
 * ankle automatically ends up behind the pad where a real footwell puts it.
 * No bone is scaled. The returned gap is the measured toe-to-contact distance.
 */
function solveFootToPedal({ upper, lower, foot, toe = null, target, weight = 1, pole = null }) {
  if (!upper || !lower || !foot || !target) return null;
  const blend = clamp(Number(weight), 0, 1);
  if (blend <= 0) return null;
  // The procedural fallback has no toe joint; keep its old ankle placement.
  const effector = toe || foot;
  const solved = solveTwoBoneReach({ upper, lower, effector, target, weight: blend, pole });
  // During the door slide the pose is blended, so a gap would measure the
  // blend rather than a real contact and must not be reported as one.
  if (blend <= 0.999 || !toe) return null;
  return solved ? solved.gap : null;
}

function recordDriverTelemetry(animator, { steer, throttle, brake, speed, look, bodyPitch, bodyRoll, driverState }) {
  const last = animator.last;
  last.steer = Number(steer.toFixed(2));
  last.throttle = Number(throttle.toFixed(2));
  last.brake = Number(brake.toFixed(2));
  last.speed = Number((Number(speed) || 0).toFixed(2));
  last.look = Number(look.toFixed(2));
  last.bodyPitch = Number(bodyPitch.toFixed(3));
  last.bodyRoll = Number(bodyRoll.toFixed(3));
  last.state = driverState?.state || 'manual';
  last.stateLabel = driverState?.label || 'Manual';
  last.mirror = driverState ? Number(driverState.weights.mirror.toFixed(2)) : 0;
  last.direction = driverState?.direction || 'N';
}

function recordHandGap(animator, gaps) {
  if (!animator.last) animator.last = {};
  let largest = -1;
  for (let index = 0; index < gaps.length; index += 1) {
    const gap = gaps[index];
    if (gap != null && gap > largest) largest = gap;
  }
  if (largest < 0) return;
  animator.last.handGap = Number(largest.toFixed(3));
}

function applyDelta(bone, x, y = 0, z = 0) {
  if (!bone || !bone.userData.driverRestQuaternion) return false;
  scratchEuler.set(x, y, z, 'XYZ');
  scratchQuaternion.setFromEuler(scratchEuler);
  bone.quaternion.copy(bone.userData.driverRestQuaternion).multiply(scratchQuaternion);
  return true;
}

function capture(bones) {
  bones.filter(Boolean).forEach((bone) => {
    bone.userData.driverRestQuaternion = bone.quaternion.clone();
  });
}

function restore(bones) {
  bones.filter(Boolean).forEach((bone) => {
    if (bone.userData.driverRestQuaternion) bone.quaternion.copy(bone.userData.driverRestQuaternion);
  });
}

class AuthoredDrivingAnimator {
  constructor(figure) {
    this.kind = 'authored';
    this.figure = figure;
    const root = figure?.model;
    this.bones = {
      upperArm: AUTHORED_GROUPS.upperArm.map((names) => boneFor(root, names)),
      lowerArm: AUTHORED_GROUPS.lowerArm.map((names) => boneFor(root, names)),
      hand: AUTHORED_GROUPS.hand.map((names) => boneFor(root, names)),
      contact: AUTHORED_GROUPS.contact.map((names) => boneFor(root, names)),
      upperLeg: AUTHORED_GROUPS.upperLeg.map((names) => boneFor(root, names)),
      lowerLeg: AUTHORED_GROUPS.lowerLeg.map((names) => boneFor(root, names)),
      foot: AUTHORED_GROUPS.foot.map((names) => boneFor(root, names)),
      toe: AUTHORED_GROUPS.toe.map((names) => boneFor(root, names)),
      head: boneFor(root, AUTHORED_GROUPS.head),
      neck: boneFor(root, AUTHORED_GROUPS.neck),
      chest: boneFor(root, AUTHORED_GROUPS.chest),
      hips: boneFor(root, AUTHORED_GROUPS.hips),
      spine: boneFor(root, AUTHORED_GROUPS.spine),
      spine1: boneFor(root, AUTHORED_GROUPS.spine1),
      spine2: boneFor(root, AUTHORED_GROUPS.spine2),
    };
    this.allBones = Object.values(this.bones).flat().filter(Boolean);
    this.gaps = [null, null];
    this.last = {};
    capture(this.allBones);
    this.active = true;
  }

  update({ steer = 0, throttle = 0, brake = 0, speed = 0, time = 0, entry = 1, handTargets = null, footTargets = null, kneePole = null, grip = 1, driverState = null } = {}) {
    if (!this.active) return false;
    const blend = clamp(Number(entry), 0, 1);
    const direction = clamp(Number(steer), -1, 1);
    const throttleAmount = clamp(Number(throttle), 0, 1);
    const brakeAmount = clamp(Number(brake), 0, 1);
    const look = driverState ? Number(driverState.lookYaw) || 0 : Math.sin((Number(time) || 0) * 0.34) * 0.14;
    const bodyPitch = driverState ? Number(driverState.bodyPitch) || 0 : 0;
    const bodyRoll = driverState ? Number(driverState.bodyRoll) || 0 : -direction * 0.035;

    // Reset every frame to the sampled sit pose. This is what makes the layer
    // safe after a mixer update and keeps a long drive from drifting. The bone
    // list is flattened once in the constructor, not allocated every frame.
    this.allBones.forEach((bone) => {
      if (bone.userData.driverRestQuaternion) bone.quaternion.copy(bone.userData.driverRestQuaternion);
    });

    this.bones.upperArm.forEach((bone, index) => {
      if (!bone) return;
      const side = index === 0 ? -1 : 1;
      // The upper arm hangs down in the sit pose. Rotating around local X swings
      // it forward toward the wheel; a touch of side rotation narrows the grip.
      applyDelta(bone, -1.08 * blend, side * 0.22 * blend, side * 0.12 * blend);
    });
    this.bones.lowerArm.forEach((bone, index) => {
      if (!bone) return;
      const side = index === 0 ? -1 : 1;
      applyDelta(bone, 1.14 * blend + direction * side * 0.18 * blend, 0, 0);
    });
    this.bones.hand.forEach((bone, index) => {
      if (!bone) return;
      const side = index === 0 ? -1 : 1;
      applyDelta(bone, -0.18 * blend, side * 0.08 * blend, direction * 0.12 * blend);
    });

    // Right foot works the accelerator, left foot the brake. Keep the foot
    // rotations small: the seated clip already folds the legs.
    this.bones.foot.forEach((bone, index) => {
      if (!bone) return;
      const throttleFoot = index === 1 ? throttleAmount * 0.3 : 0;
      const brakeFoot = index === 0 ? brakeAmount * 0.24 : 0;
      applyDelta(bone, (throttleFoot + brakeFoot) * blend, 0, 0);
    });

    applyDelta(this.bones.head, -0.03 * blend - bodyPitch * 0.45 * blend, look * blend, direction * 0.04 * blend);
    applyDelta(this.bones.neck, bodyPitch * 0.25 * blend, look * 0.35 * blend, 0);
    applyDelta(this.bones.chest, 0.03 * blend + bodyPitch * blend, 0, bodyRoll * blend);
    recordDriverTelemetry(this, {
      steer: direction,
      throttle: throttleAmount,
      brake: brakeAmount,
      speed,
      look,
      bodyPitch,
      bodyRoll,
      driverState,
    });
    if (handTargets) {
      this.bones.hand.forEach((hand, index) => {
        const solved = solveTwoBoneReach({
          upper: this.bones.upperArm[index],
          lower: this.bones.lowerArm[index],
          // The proximal middle-finger joint is the authored contact point on
          // the rim; the hand bone itself is the wrist and sits behind it.
          effector: this.bones.contact[index] || hand,
          target: handTargets[index],
          weight: blend * clamp(Number(grip), 0, 1),
        });
        this.gaps[index] = solved ? solved.gap : null;
      });
      recordHandGap(this, this.gaps);
    }
    // The generated sit clip folds the feet under the seat. Two-bone leg reach
    // puts each ankle over its real pedal; only rotations change, never bone
    // scale, and the foot press rotation above still works around the ankle.
    if (footTargets) {
      let toeGap = null;
      this.bones.foot.forEach((foot, index) => {
        if (!foot) return;
        const gap = solveFootToPedal({
          upper: this.bones.upperLeg[index],
          lower: this.bones.lowerLeg[index],
          foot,
          toe: this.bones.toe?.[index] || null,
          target: footTargets[index],
          weight: blend,
          pole: kneePole,
        });
        if (index === 0) this.last.toeGapLeft = gap == null ? null : Number(gap.toFixed(3));
        else this.last.toeGapRight = gap == null ? null : Number(gap.toFixed(3));
        if (gap != null && (toeGap == null || gap > toeGap)) toeGap = gap;
      });
      this.last.toeGap = toeGap == null ? null : Number(toeGap.toFixed(3));
    }
    return true;
  }

  reset() {
    restore(this.allBones);
    this.active = false;
  }
}

class ProceduralDrivingAnimator {
  constructor(mesh) {
    this.kind = 'procedural';
    this.rig = mesh?.userData?.rig;
    if (!this.rig) {
      this.active = false;
      return;
    }
    this.bones = {
      arms: this.rig.arms || [],
      elbows: this.rig.elbows || [],
      wrists: this.rig.wrists || [],
      palms: this.rig.palms || [],
      legs: this.rig.legs || [],
      knees: this.rig.knees || [],
      head: this.rig.headGroup || null,
    };
    this.rest = {
      arms: this.bones.arms.map((node) => node.rotation.clone()),
      elbows: this.bones.elbows.map((node) => node.rotation.clone()),
      legs: this.bones.legs.map((node) => node.rotation.clone()),
      knees: this.bones.knees.map((node) => node.rotation.clone()),
      head: this.bones.head?.rotation.clone() || null,
    };
    this.gaps = [null, null];
    this.last = {};
    this.active = true;
  }

  update({ steer = 0, throttle = 0, brake = 0, speed = 0, time = 0, entry = 1, handTargets = null, grip = 1, driverState = null } = {}) {
    if (!this.active) return false;
    const blend = clamp(Number(entry), 0, 1);
    const direction = clamp(Number(steer), -1, 1);
    const throttleAmount = clamp(Number(throttle), 0, 1);
    const brakeAmount = clamp(Number(brake), 0, 1);
    const look = driverState ? Number(driverState.lookYaw) || 0 : Math.sin((Number(time) || 0) * 0.34) * 0.12;
    const bodyPitch = driverState ? Number(driverState.bodyPitch) || 0 : 0;
    this.bones.arms.forEach((arm, index) => {
      const rest = this.rest.arms[index];
      const side = index === 0 ? -1 : 1;
      arm.rotation.set(rest.x - 1.02 * blend, rest.y + side * 0.2 * blend, rest.z + side * 0.15 * blend);
    });
    this.bones.elbows.forEach((elbow, index) => {
      const rest = this.rest.elbows[index];
      const side = index === 0 ? -1 : 1;
      elbow.rotation.set(rest.x + 0.82 * blend + direction * side * 0.16 * blend, rest.y, rest.z);
    });
    this.bones.legs.forEach((leg, index) => {
      const rest = this.rest.legs[index];
      const foot = index === 0 ? brakeAmount * 0.18 : throttleAmount * 0.22;
      leg.rotation.set(rest.x - foot * blend, rest.y, rest.z);
    });
    this.bones.knees.forEach((knee, index) => {
      const rest = this.rest.knees[index];
      const foot = index === 0 ? brakeAmount * 0.16 : throttleAmount * 0.2;
      knee.rotation.set(rest.x + foot * blend, rest.y, rest.z);
    });
    if (this.bones.head && this.rest.head) {
      this.bones.head.rotation.set(
        this.rest.head.x - bodyPitch * 0.25 * blend,
        this.rest.head.y + look * 0.7 * blend,
        this.rest.head.z,
      );
    }
    recordDriverTelemetry(this, {
      steer: direction,
      throttle: throttleAmount,
      brake: brakeAmount,
      speed,
      look,
      bodyPitch,
      bodyRoll: driverState ? Number(driverState.bodyRoll) || 0 : 0,
      driverState,
    });
    if (handTargets) {
      this.bones.palms.forEach((palm, index) => {
        const solved = solveTwoBoneReach({
          upper: this.bones.arms[index],
          lower: this.bones.elbows[index],
          effector: palm || this.bones.wrists[index],
          target: handTargets[index],
          weight: blend * clamp(Number(grip), 0, 1),
        });
        this.gaps[index] = solved ? solved.gap : null;
      });
      recordHandGap(this, this.gaps);
    }
    return true;
  }

  reset() {
    if (!this.active) return;
    this.bones.arms.forEach((arm, index) => arm.rotation.copy(this.rest.arms[index]));
    this.bones.elbows.forEach((elbow, index) => elbow.rotation.copy(this.rest.elbows[index]));
    this.bones.legs.forEach((leg, index) => leg.rotation.copy(this.rest.legs[index]));
    this.bones.knees.forEach((knee, index) => knee.rotation.copy(this.rest.knees[index]));
    if (this.bones.head && this.rest.head) this.bones.head.rotation.copy(this.rest.head);
    this.active = false;
  }
}

/** Create a driver layer for an authored figure or the procedural fallback. */
export function createDrivingAnimator({ figure = null, mesh = null } = {}) {
  if (figure?.model && figure.role === 'sit') return new AuthoredDrivingAnimator(figure);
  if (mesh?.userData?.rig) return new ProceduralDrivingAnimator(mesh);
  return null;
}
