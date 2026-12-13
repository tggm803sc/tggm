import { Quaternion, Vector3 } from 'three';
import { AUTHORED_GROUPS, boneFor, solveTwoBoneReach } from './driving-animation.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = v => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
const wrap = v => ((v % 1) + 1) % 1;
const angle = v => Math.atan2(Math.sin(v), Math.cos(v));
const MAX_CORRECTION = 0.14;
// From the shipped one-second Casual Man loop: the contact toe travels about
// 0.65 m in 0.45 s. It is already animated in place, not a 3.5 m/s root-motion walk.
export const AUTHORED_WALK_SPEED = 1.45;

export function calibratedWalkRate(speed, direction) {
  if (!Number.isFinite(speed) || speed < 0.16) return 0;
  return clamp(speed / AUTHORED_WALK_SPEED, 0.22, 1.40) * (direction < 0 ? -1 : 1);
}

export function contactAtPhase(phase) {
  if (!Number.isFinite(phase)) return null;
  // Stable ground intervals sampled from the shared full/mobile animation:
  // left toe around frames 7–19 of 24; right toe wraps across the seam.
  for (const [side, start, span] of [[0, 0.29, 0.49], [1, 0.80, 0.49]]) {
    const elapsed = wrap(phase - start);
    if (elapsed < span) {
      return { side, weight: smooth(elapsed / 0.075) * smooth((span - elapsed) / 0.085) };
    }
  }
  return null;
}

export function stepWalkFacing(current, target, delta) {
  const dt = clamp(Number(delta) || 0, 0, 0.10);
  if (!Number.isFinite(current)) return { heading: target, twist: 0 };
  const gap = angle(target - current);
  return {
    heading: current + clamp(gap * (1 - Math.exp(-14 * dt)), -7 * dt, 7 * dt),
    twist: clamp(gap * 0.18, -0.105, 0.105),
  };
}

/** Presentation-only layer after the mixer samples authored animation. */
export function createPlayerWalkContact(root, model) {
  const legs = AUTHORED_GROUPS.foot.map((names, i) => ({
    upper: boneFor(model, AUTHORED_GROUPS.upperLeg[i]),
    lower: boneFor(model, AUTHORED_GROUPS.lowerLeg[i]),
    foot: boneFor(model, names),
    toe: boneFor(model, AUTHORED_GROUPS.toe[i]),
  }));
  if (legs.some(({upper,lower,foot,toe}) => !upper || !lower || !foot || !toe)) return null;
  const chest = boneFor(model, AUTHORED_GROUPS.chest);
  const axis = new Vector3(0, 1, 0);
  const turn = new Quaternion();
  const ankle = new Vector3(), toe = new Vector3(), target = new Vector3(), correction = new Vector3();
  const footWorld = new Quaternion(), parentInverse = new Quaternion();
  const anchor = new Vector3();
  let side = null, heading = null, twist = 0, anchorHeading = 0, released = false;
  let info = null;
  return {
    reset() { side = null; heading = null; info = null; },
    state() { return info; },
    face(targetHeading, dt) {
      const next = stepWalkFacing(heading, targetHeading, dt);
      ({ heading, twist } = next);
      return heading;
    },
    apply({ phase, speed, direction, grounded, floorY }) {
      info = null;
      if (chest && speed > 0.16 && Math.abs(twist) > 0.001) {
        // The existing weighted bomber jacket follows the chest and arm swing
        // during this small turn counter-rotation. No independent cloth solver.
        chest.quaternion.multiply(turn.setFromAxisAngle(axis, twist));
        chest.updateWorldMatrix(false, true);
      }
      const contact = contactAtPhase(phase);
      if (!contact || !grounded || direction < 0 || speed < 0.24 || speed > 2.45) {
        side = null;
        return;
      }

      const leg = legs[contact.side];
      leg.toe.getWorldPosition(toe);
      leg.foot.getWorldPosition(ankle);
      if (side !== contact.side) {
        side = contact.side;
        anchor.copy(toe);
        if (Number.isFinite(floorY)) anchor.y = floorY + 0.032 * Math.abs(root.scale.y || 1);
        anchorHeading = heading ?? root.rotation.y;
        released = false;
      }
      if (Math.abs(angle((heading ?? root.rotation.y) - anchorHeading)) > 0.40 || toe.distanceTo(anchor) > 0.23) released = true;
      if (released) return;
      const weight = contact.weight * (1 - smooth((speed - 2.0) / 0.45));
      if (weight < 0.02) return;
      const before = toe.distanceTo(anchor);
      correction.copy(anchor).sub(toe).clampLength(0, MAX_CORRECTION);
      target.copy(ankle).add(correction);
      // Preserve animated foot roll and the authored knee-bend side. Move the
      // ankle using the toe's current offset, then restore its world rotation.
      leg.foot.getWorldQuaternion(footWorld);
      solveTwoBoneReach({ upper: leg.upper, lower: leg.lower, effector: leg.foot, target, weight });
      leg.foot.parent.getWorldQuaternion(parentInverse).invert();
      leg.foot.quaternion.copy(parentInverse.multiply(footWorld));
      leg.foot.updateWorldMatrix(false, true);
      info = { side: contact.side === 0 ? 'left' : 'right', weight, before, after: leg.toe.getWorldPosition(toe).distanceTo(anchor) };
    },
  };
}
