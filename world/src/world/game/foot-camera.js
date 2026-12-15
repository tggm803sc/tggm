/**
 * The on-foot camera, as a pure function.
 *
 * The three tiers (boom, shoulder, eye) and the hysteresis between them were
 * written inside the render loop, where the only way to test them was to play
 * the game and look. That is how the eye tier ended up shipping late: the
 * shoulder rig collapsed to ten centimetres behind the head and the player fell
 * out of frame, and nothing caught it. This module is the same decision with no
 * scene, no clock and no rendering, so the boundaries can be asserted directly.
 *
 * Coordinates are plain numbers: `{ x, y, z }` in world space.
 */
import { resolveCameraCollision } from './vehicle-camera.js';

/** Under this boom there is not enough room behind the player for the normal rig. */
export const MIN_FOOT_BOOM = 1.9;
/** Under this there is not enough room even for a shoulder rig: use the player's eye. */
export const EYE_RIG_BOOM = 0.8;
/**
 * The shoulder rig is sticky: once entered it is only left past this multiple of
 * the minimum boom. A single threshold made the view flip between two framings a
 * centimetre either side of the line while walking a facade.
 */
export const SHOULDER_RELEASE = 1.35;
/** How far ahead the eye rig looks, in metres. */
export const EYE_AIM = 5;
/** How far ahead the shoulder rig looks, in metres. */
export const SHOULDER_AIM = 0.28;
const SIDE_RANGE = 2.05;
const SIDE_MIN = 1.48;
const TIGHT_RELEASE = 1.12;

const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

/**
 * Decide which rig applies and where it puts the lens.
 *
 * `shoulder` is the previous frame's stickiness, passed in and returned so the
 * caller never has to hold hidden state. Everything else is a pure input.
 */
export function resolveFootCamera({
  target,
  desired,
  heading = 0,
  colliders = [],
  shoulder = false,
  side = 0,
  minBoom = MIN_FOOT_BOOM,
  eyeBoom = EYE_RIG_BOOM,
  release = SHOULDER_RELEASE,
} = {}) {
  const tx = num(target?.x);
  const ty = num(target?.y);
  const tz = num(target?.z);
  const dx = num(desired?.x);
  const dy = num(desired?.y);
  const dz = num(desired?.z);
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);

  const wall = resolveCameraCollision({ x: tx, y: ty, z: tz }, { x: dx, y: dy, z: dz }, colliders);
  const px = num(wall.x);
  const py = num(wall.y);
  const pz = num(wall.z);
  const boom = Math.hypot(px - tx, pz - tz);

  // Sticky tier selection: enter below the minimum boom, leave well past it.
  let nextShoulder = shoulder;
  if (!wall.collided) nextShoulder = false;
  else if (boom < minBoom) nextShoulder = true;
  else if (boom > minBoom * release) nextShoulder = false;

  if (!wall.collided || !nextShoulder) {
    return {
      shoulder: nextShoulder,
      tier: 'boom',
      side: 0,
      position: { x: px, y: py, z: pz },
      aim: { x: tx, y: ty, z: tz },
      hideBody: false,
      collision: {
        collided: !!wall.collided,
        fraction: Number(num(wall.fraction, 1).toFixed(3)),
        fallback: null,
        boom: Number(boom.toFixed(2)),
      },
    };
  }

  if (boom < (side ? TIGHT_RELEASE : eyeBoom)) {
    // First try a collision-checked quarter view instead of making the
    // player disappear as soon as a wall shortens the rear boom.
    const back = Math.min(0.38, Math.max(0.08, boom * 0.63));
    const quarter = sign => {
      const lens = resolveCameraCollision({x:tx,y:ty,z:tz},{
        x: tx - sin * back + cos * sign * SIDE_RANGE,
        y: Math.min(dy,ty + 0.52),
        z: tz - cos * back - sin * sign * SIDE_RANGE,
      },colliders);
      return {sign,lens,distance:Math.hypot(lens.x-tx,lens.z-tz)};
    };
    const preferred = quarter(side || 1);
    const chosen = preferred.distance >= SIDE_MIN ? preferred : quarter(-(side || 1));
    if (chosen.distance >= SIDE_MIN) {
      return {
        shoulder:true, side:chosen.sign, tier:'quarter',
        position:{x:chosen.lens.x,y:chosen.lens.y,z:chosen.lens.z},
        aim:{x:tx+sin*0.16,y:ty-0.30,z:tz+cos*0.16},
        fov:70, hideBody:false,
        collision:{collided:true,fraction:Number(chosen.lens.fraction.toFixed(3)),fallback:'quarter',boom:Number(chosen.distance.toFixed(2))},
      };
    }
  }
  if (boom < eyeBoom) {
    // A real alcove has no safe useful external lens on either side. Fall
    // back to the eye only here, so the camera never goes through the wall.
    return {
      shoulder: true,
      tier: 'eye',
      side: 0,
      position: { x: tx - sin * 0.08, y: ty + 0.45, z: tz - cos * 0.08 },
      aim: { x: tx + sin * EYE_AIM, y: ty + 0.20, z: tz + cos * EYE_AIM },
      hideBody: true,
      collision: {
        collided: true,
        fraction: Number(num(wall.fraction, 0).toFixed(3)),
        fallback: 'eye',
        boom: Number(boom.toFixed(2)),
      },
    };
  }

  // Shoulder: lower the aim to keep the feet in frame near a wall.
  const back = Math.max(0.1, boom);
  return {
    shoulder: true,
    tier: 'shoulder',
    side: 0,
    fov: 67,
    position: {
      x: tx - sin * back,
      y: Math.min(dy, ty + 0.70),
      z: tz - cos * back,
    },
    aim: { x: tx + sin * SHOULDER_AIM, y: ty - 0.24, z: tz + cos * SHOULDER_AIM },
    hideBody: false,
    collision: {
      collided: true,
      fraction: Number(num(wall.fraction, 0).toFixed(3)),
      fallback: 'shoulder',
      boom: Number(boom.toFixed(2)),
    },
  };
}

/** A wall `meters` behind the target, as one collider, for tests and fixtures. */
export function wallBehind(target, heading, meters, { halfWidth = 6, top = null } = {}) {
  // The wall sits along the ground at the far end of the boom.
  const x = num(target?.x) - Math.sin(heading) * meters;
  const z = num(target?.z) - Math.cos(heading) * meters;
  const box = {
    minX: x - (Math.abs(Math.cos(heading)) * halfWidth + 0.3),
    maxX: x + (Math.abs(Math.cos(heading)) * halfWidth + 0.3),
    minZ: z - (Math.abs(Math.sin(heading)) * halfWidth + 0.3),
    maxZ: z + (Math.abs(Math.sin(heading)) * halfWidth + 0.3),
    tag: 'wall',
  };
  if (Number.isFinite(top)) box.top = top;
  return box;
}

// Check the actual smoothed indoor lens every frame, not just its destination.
// The previous frame can be above a newly entered room or across a door jamb.
export function constrainIndoorFootLens(target, lens, ceiling, colliders) {
  if (!Number.isFinite(ceiling)) return lens;
  const origin = { x: target.x, y: Math.min(target.y, ceiling - 0.7), z: target.z };
  const candidate = { x: lens.x, y: Math.min(lens.y, ceiling - 0.3), z: lens.z };
  const safe = resolveCameraCollision(origin, candidate, colliders);
  return { x: safe.x, y: safe.y, z: safe.z };
}

// Resolve the lowest applicable ceiling where coverage overlaps (e.g. a door
// header at the edge of a higher room). These volumes affect only the camera.
export function findFootCameraRoom(rooms = [], player) {
  let lowest;
  for (const room of rooms) {
    if (!Number.isFinite(room.ceiling) || player.x < room.minX || player.x > room.maxX ||
        player.z < room.minZ || player.z > room.maxZ || (player.y || 0) >= room.ceiling - 0.6) continue;
    if (!lowest || room.ceiling < lowest.ceiling) lowest = room;
  }
  return lowest;
}
