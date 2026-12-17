// A presentation-only two-bone reach and tuck. The interaction owns the save;
// this layer borrows its already-rendered shelf props and never grants items.
import { Euler, Quaternion, Vector3 } from 'three';
import { AUTHORED_GROUPS, boneFor, solveTwoBoneReach } from './driving-animation.js';

const ITEM_SECONDS = .82;
const GRASP = .42;
const TUCK = .89;
const UP = new Vector3(0, 1, 0);
const ease = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

function pickupArm(actor, figure) {
  const rig = actor?.userData?.rig;
  if (figure) {
    const upper = boneFor(figure, AUTHORED_GROUPS.upperArm[1]);
    const lower = boneFor(figure, AUTHORED_GROUPS.lowerArm[1]);
    const hand = boneFor(figure, AUTHORED_GROUPS.contact[1]) || boneFor(figure, AUTHORED_GROUPS.hand[1]);
    if (upper && lower && hand) return {
      upper, lower, hand, torso: boneFor(figure, AUTHORED_GROUPS.spine1) || boneFor(figure, AUTHORED_GROUPS.spine),
    };
  }
  if (rig?.arms?.[1] && rig.elbows?.[1] && (rig.palms?.[1] || rig.wrists?.[1])) {
    return { upper: rig.arms[1], lower: rig.elbows[1], hand: rig.palms?.[1] || rig.wrists[1], torso: rig.arms[1].parent };
  }
  return null;
}

export function createLivePickup() {
  let take = null;
  let last = { active: false, elapsed: 0, items: [], hand: null, gripGap: null };
  let savedPose = [];
  const localYaw = new Euler(0, 0, 0, 'YXZ');
  const base = new Vector3(), facing = new Vector3(), reach = new Vector3(), palm = new Vector3();
  const shoulder = new Vector3(), pocket = new Vector3(), slide = new Vector3(), pole = new Vector3();
  const tiltAxis = new Vector3();
  const parentRotation = new Quaternion(), turn = new Quaternion(), tilt = new Quaternion(), pocketRotation = new Quaternion();

  // The next mixer or procedural avatar update must read an unmodified pose,
  // even on assets whose idle clips don't key every joint we own.
  function restorePose() {
    for (const [node, quaternion] of savedPose) node.quaternion.copy(quaternion);
    savedPose = [];
  }

  function updateReceipt() {
    if (!take) return;
    last = {
      active: true, elapsed: take.elapsed,
      hand: take.gripGap == null ? null : palm.toArray(),
      gripGap: take.gripGap,
      items: take.items.map(({ node }) => ({
        id: node.name, visible: node.visible, position: node.getWorldPosition(new Vector3()).toArray(),
      })),
    };
  }

  function cancel() {
    if (!take) return;
    restorePose();
    for (const { node, local, rotation } of take.items) {
      node.visible = false;
      node.position.copy(local);
      node.quaternion.copy(rotation);
    }
    updateReceipt();
    last.active = false;
    take = null;
  }

  function start({ actor, figure, items, reducedMotion = false } = {}) {
    if (take) return false; // Syncing unrelated save fields cannot restart the take.
    const available = (items || []).filter(node => node?.isObject3D && node.parent && node.visible);
    const arm = reducedMotion ? null : pickupArm(actor, figure);
    // On unavailable/replaced player rigs, or with Reduced Motion, the
    // collected props disappear immediately and ownership still advances.
    if (!arm || !available.length) {
      available.forEach(node => { node.visible = false; });
      last = { active: false, elapsed: 0, items: [], hand: null, gripGap: null };
      return false;
    }
    take = {
      actor, arm, elapsed: 0, gripGap: null,
      items: available.map(node => ({
        node, local: node.position.clone(), rotation: node.quaternion.clone(),
        world: node.getWorldPosition(new Vector3()),
      })),
    };
    updateReceipt();
    return true;
  }

  function update(dt, actor) {
    if (!take) return false;
    restorePose();
    if (actor !== take.actor || !actor?.parent || !actor.visible) { cancel(); return false; }
    take.elapsed += Math.max(0, Number(dt) || 0);
    const index = Math.floor(take.elapsed / ITEM_SECONDS);
    if (index >= take.items.length) { cancel(); return false; }
    for (let i = 0; i < index; i++) take.items[i].node.visible = false;
    const { node, world, rotation } = take.items[index];
    if (!node.parent) { cancel(); return false; }
    const stage = (take.elapsed - index * ITEM_SECONDS) / ITEM_SECONDS;
    const { upper, lower, hand, torso } = take.arm;
    const progress = ease(stage / GRASP) * (1 - ease((stage - TUCK) / (1 - TUCK)));

    // Turn only the rendered body toward the shelf; feet, capsule, camera,
    // camera heading, movement input and save are deliberately left alone.
    actor.getWorldPosition(base);
    facing.copy(world).sub(base).setY(0);
    const targetYaw = Math.atan2(facing.x, facing.z);
    const bodyYaw = localYaw.setFromQuaternion(actor.quaternion, 'YXZ').y;
    const relativeYaw = Math.atan2(Math.sin(targetYaw - bodyYaw), Math.cos(targetYaw - bodyYaw));
    savedPose = [actor, torso, upper, lower].filter(Boolean).map(joint => [joint, joint.quaternion.clone()]);
    actor.quaternion.premultiply(turn.setFromAxisAngle(UP, relativeYaw * progress));
    actor.updateWorldMatrix(true, false);
    if (torso?.parent && facing.lengthSq() > .01) {
      const torsoLean = (1 - ease((stage - GRASP) / .23)) * progress;
      tiltAxis.crossVectors(UP, facing.normalize());
      torso.parent.getWorldQuaternion(parentRotation).invert();
      tiltAxis.applyQuaternion(parentRotation);
      torso.quaternion.premultiply(tilt.setFromAxisAngle(tiltAxis, .23 * torsoLean));
    }

    // Reach down to the actual prop first; retract to the side of the jacket,
    // then relax the arm. A short lift keeps the cover and keys above the oak.
    upper.getWorldPosition(shoulder);
    const bodyHeight = actor.worldToLocal(shoulder).y;
    pocket.set(.16, bodyHeight * .64, .07);
    actor.localToWorld(pocket);
    const lift = ease((stage - GRASP) / .19);
    const tuck = ease((stage - .56) / (TUCK - .56));
    reach.copy(world);
    reach.y += Math.sin(lift * Math.PI * .5) * .12;
    reach.lerp(pocket, tuck);
    pole.set(.72, -.62, .16).applyQuaternion(actor.quaternion);
    const solved = solveTwoBoneReach({ upper, lower, effector: hand, target: reach, weight: progress, pole });
    hand.getWorldPosition(palm);
    take.gripGap = solved?.gap ?? null;
    if (stage > GRASP) {
      // Blend through the last centimetres of grip convergence instead of
      // snapping or detaching a second copy of the prop. Keys retain scale.
      const catchUp = ease((stage - GRASP) / .13);
      slide.copy(world).lerp(palm, catchUp);
      slide.y += Math.sin(catchUp * Math.PI) * .055;
      node.position.copy(node.parent.worldToLocal(slide));
      node.quaternion.copy(rotation).slerp(pocketRotation.setFromAxisAngle(UP, .25)
        .multiply(tilt.setFromAxisAngle(tiltAxis.set(1, 0, 0), Math.PI * .44)), tuck);
      node.visible = stage < TUCK;
    }
    return true;
  }

  // Debug evidence is sampled on demand, not allocated every game frame.
  function snapshot() {
    updateReceipt();
    return {
      ...last, hand: last.hand && [...last.hand],
      items: last.items.map(item => ({ ...item, position: [...item.position] })),
    };
  }

  return {
    get active() { return !!take; },
    owns: node => take?.items.some(item => item.node === node) || false,
    start, update, restorePose, cancel, snapshot,
  };
}
