/**
 * Vehicle-specific occupant fit for the licensed seated rig.
 *
 * The generated sit clip keeps a standing pelvis height. A whole-body root drop
 * clears a low roof but drags the knees and feet through the floor, so the fit
 * moves the pelvis onto the cushion, reclines the pelvis/spine under the roof,
 * and solves each leg to its real target: the pedal contacts for the driver and
 * named footwell points for the passengers. It only rotates bones; it never
 * scales a bone or modifies the source GLB.
 *
 * The fit is applied after the mixer's seated sample and before the driving
 * animator. The animator captures the fitted pose as its rest, so its hand and
 * pedal solves run against the same posture that the roof/floor test measures.
 */
import * as THREE from 'three';
import {
  AUTHORED_GROUPS,
  boneFor,
  solveTwoBoneReach,
} from './driving-animation.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const scratchEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const scratchQuaternion = new THREE.Quaternion();

function rotateBone(bone, angle) {
  if (!bone || !angle) return;
  scratchEuler.set(Number(angle) || 0, 0, 0, 'XYZ');
  scratchQuaternion.setFromEuler(scratchEuler);
  bone.quaternion.multiply(scratchQuaternion);
  bone.updateMatrixWorld(false, true);
}

function seatPoseKind(seatId) {
  if (seatId === 'driver') return 'driver';
  if (typeof seatId === 'string' && seatId.startsWith('rear')) return 'rear';
  return 'passenger';
}

/**
 * Resolve the authored bones once for a seated occupant. Returns null for the
 * procedural fallback, which keeps its existing hip/knee pose and root offset.
 */
export function createOccupantFit({ figure, seatFit, seatId = 'driver' }) {
  const root = figure?.model;
  if (!root || !seatFit) return null;
  const bones = {
    hips: boneFor(root, AUTHORED_GROUPS.hips),
    spine: boneFor(root, AUTHORED_GROUPS.spine),
    spine1: boneFor(root, AUTHORED_GROUPS.spine1),
    spine2: boneFor(root, AUTHORED_GROUPS.spine2),
    chest: boneFor(root, AUTHORED_GROUPS.chest),
    neck: boneFor(root, AUTHORED_GROUPS.neck),
    head: boneFor(root, AUTHORED_GROUPS.head),
    upperArm: AUTHORED_GROUPS.upperArm.map((names) => boneFor(root, names)),
    lowerArm: AUTHORED_GROUPS.lowerArm.map((names) => boneFor(root, names)),
    hand: AUTHORED_GROUPS.hand.map((names) => boneFor(root, names)),
    contact: AUTHORED_GROUPS.contact.map((names) => boneFor(root, names)),
    upperLeg: AUTHORED_GROUPS.upperLeg.map((names) => boneFor(root, names)),
    lowerLeg: AUTHORED_GROUPS.lowerLeg.map((names) => boneFor(root, names)),
    foot: AUTHORED_GROUPS.foot.map((names) => boneFor(root, names)),
    toe: AUTHORED_GROUPS.toe.map((names) => boneFor(root, names)),
  };
  if (!bones.hips && !bones.spine && !bones.upperLeg.some(Boolean)) return null;
  const poseSet = seatFit.pose || {};
  const pose = poseSet[seatPoseKind(seatId)] || poseSet.driver || seatFit;
  let active = true;
  const last = { footGaps: [null, null], handGaps: [null, null], pose: seatPoseKind(seatId) };
  // The sit clip does not write every spine/leg track, so a fit that only adds
  // rotations would accumulate frame after frame. Keep the sampled seated pose
  // and restore it before each application; the fit is then absolute.
  const rest = [];
  const seen = new Set();
  Object.values(bones).flat().forEach((bone) => {
    if (!bone || seen.has(bone)) return;
    seen.add(bone);
    rest.push([bone, bone.quaternion.clone()]);
  });

  function applyPose({ weight = 1, legWeight = weight, handWeight = weight, footTargets = null, handTargets = null, kneePole = null } = {}) {
    if (!active) return last;
    const bodyWeight = clamp(Number(weight) || 0, 0, 1);
    const feetWeight = clamp(Number(legWeight) || 0, 0, 1);
    const handsWeight = clamp(Number(handWeight) || 0, 0, 1);
    // Restore the sampled seated pose so the fit never adds twice to a bone the
    // mixer leaves alone, then apply this frame's absolute posture.
    rest.forEach(([bone, quaternion]) => bone.quaternion.copy(quaternion));
    rotateBone(bones.hips, Number(pose.hips) * bodyWeight);
    rotateBone(bones.spine, Number(pose.spine) * bodyWeight);
    rotateBone(bones.spine1, Number(pose.spine1) * bodyWeight);
    rotateBone(bones.spine2, Number(pose.spine2) * bodyWeight);
    rotateBone(bones.chest, Number(pose.chest) * bodyWeight);
    rotateBone(bones.neck, Number(pose.neck) * bodyWeight);
    rotateBone(bones.head, Number(pose.head) * bodyWeight);

    if (handTargets && handsWeight > 0) {
      for (let side = 0; side < 2; side += 1) {
        const upper = bones.upperArm[side];
        const lower = bones.lowerArm[side];
        const hand = bones.hand[side];
        const target = handTargets[side];
        if (!upper || !lower || !target) continue;
        const solved = solveTwoBoneReach({
          upper,
          lower,
          effector: bones.contact[side] || hand,
          target,
          weight: handsWeight,
        });
        last.handGaps[side] = solved ? Number(solved.gap.toFixed(3)) : null;
      }
    }

    if (footTargets && feetWeight > 0) {
      for (let side = 0; side < 2; side += 1) {
        const upper = bones.upperLeg[side];
        const lower = bones.lowerLeg[side];
        const foot = bones.foot[side];
        const target = footTargets[side];
        if (!upper || !lower || !foot || !target) continue;
        const solved = solveTwoBoneReach({
          upper,
          lower,
          effector: bones.toe[side] || foot,
          target,
          weight: feetWeight,
          pole: kneePole,
        });
        last.footGaps[side] = solved ? Number(solved.gap.toFixed(3)) : null;
      }
    }
    return last;
  }

  function reset() {
    active = false;
  }

  return { bones, applyPose, reset, last };
}
