import { Quaternion, Vector3 } from 'three';
import { AUTHORED_GROUPS, boneFor, solveTwoBoneReach } from './driving-animation.js';

const UP = new Vector3(0, 1, 0);

/** Two furniture-only leg targets in front of the sofa, independent of the
 * vehicle pose. Read the footwear offsets and rest tilt from the current rig. */
export function createFurnitureFootPlant({ root, model, seat, floorY }) {
  if (!root || !model || seat?.colliderTag !== 'sofa' || !Number.isFinite(floorY)) return null;
  const rootInverse = root.getWorldQuaternion(new Quaternion()).invert();
  const seatFacing = new Quaternion().setFromAxisAngle(UP, seat.heading);
  const pole = new Vector3(0, 0, 1).applyQuaternion(seatFacing);
  const right = new Vector3(1, 0, 0).applyQuaternion(seatFacing);
  const rootScale = Math.abs(root.getWorldScale(new Vector3()).y) || 1;
  const rootFloor = root.getWorldPosition(new Vector3()).y;
  const ankle = new Vector3();
  const current = new Quaternion();
  const parentInverse = new Quaternion();
  const limbs = AUTHORED_GROUPS.foot.map((names, index) => {
    const upper = boneFor(model, AUTHORED_GROUPS.upperLeg[index]);
    const lower = boneFor(model, AUTHORED_GROUPS.lowerLeg[index]);
    const foot = boneFor(model, names);
    if (!upper || !lower || !foot || !foot.parent) return null;
    foot.getWorldPosition(ankle);
    const ankleHeight = Math.min(0.105 * rootScale, Math.max(0.065 * rootScale, ankle.y - rootFloor));
    const side = Math.sign(root.worldToLocal(ankle).x) || (index ? 1 : -1);
    const toe = boneFor(model, AUTHORED_GROUPS.toe[index]);
    const toeRest = toe?.quaternion.clone();
    const target = new Vector3(seat.x, floorY + ankleHeight + 0.02 * rootScale, seat.z)
      .addScaledVector(pole, 0.56)
      .addScaledVector(right, side * 0.133);
    // Make the ankle face as it did while standing, but in the seat's heading.
    // This prevents the inherited shin rotation from pointing shoes through the floor.
    const flat = seatFacing.clone().multiply(rootInverse).multiply(foot.getWorldQuaternion(new Quaternion()));
    return { upper, lower, effector: foot, foot, toe, toeRest, target, flat };
  });
  if (limbs.some(limb => !limb)) return null;

  return {
    moveBody(position, weight) {
      // The cushion center is too far behind its front seam for this rig's
      // thighs to clear it. Ease the rendered pelvis toward the edge without
      // moving the gameplay capsule or any seat/stand target.
      position.addScaledVector(pole, 0.16 * weight);
    },
    apply(weight) {
      // Follow the clip on the way down/up; keep both ankles fixed at full
      // seat weight. The walker remains at the checked stand-up position.
      const reachWeight = Math.max(0, Math.min(1, (weight - 0.18) / 0.82));
      if (reachWeight === 0) return;
      for (const limb of limbs) {
        solveTwoBoneReach({ ...limb, weight: reachWeight, pole });
        limb.foot.getWorldQuaternion(current).slerp(limb.flat, reachWeight);
        limb.foot.parent.getWorldQuaternion(parentInverse).invert();
        limb.foot.quaternion.copy(parentInverse.multiply(current));
        if (limb.toeRest) limb.toe.quaternion.slerp(limb.toeRest, reachWeight);
        limb.foot.updateWorldMatrix(false, true);
      }
    },
  };
}
