/**
 * Vehicle camera system for TGG World.
 *
 * Four presentation modes share one pure pose solver:
 *
 *   chase      over the driver's left shoulder, framed past the cargo box at the cab
 *   driver     outside the driver's window, framed on the seated player
 *   cockpit    the driver's eye, looking through the windshield
 *   cinematic  a low front-quarter angle for optional showcase shots
 *
 * The solver is deliberately separate from the session so the acceptance tests
 * can prove the camera is outside the van, at the driver, or inside the cab
 * without a browser. Collision is a 2D segment-vs-AABB solve over the same
 * scene colliders that stop the van and the player.
 */
import * as THREE from 'three';

export const VEHICLE_CAMERA_MODES = Object.freeze([
  Object.freeze({ id: 'chase', label: 'Chase', short: 'CHASE' }),
  Object.freeze({ id: 'driver', label: 'Driver side', short: 'DRIVER' }),
  Object.freeze({ id: 'cockpit', label: 'Cockpit', short: 'COCKPIT' }),
  Object.freeze({ id: 'cinematic', label: 'Cinematic', short: 'CINEMA' }),
]);

export const VEHICLE_CAMERA_IDS = Object.freeze(VEHICLE_CAMERA_MODES.map((entry) => entry.id));

export function vehicleCameraMode(id) {
  return VEHICLE_CAMERA_MODES.find((entry) => entry.id === id) || VEHICLE_CAMERA_MODES[0];
}

/** Rotate a local x/z point by the van's heading and add its position. */
function localToWorld(van, local) {
  const heading = Number(van?.heading) || 0;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  return {
    x: (Number(van?.x) || 0) + local.x * cos + local.z * sin,
    y: local.y,
    z: (Number(van?.z) || 0) - local.x * sin + local.z * cos,
  };
}

function orbitLocal(local, yaw) {
  if (!yaw) return local;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    ...local,
    x: local.x * cos + local.z * sin,
    z: -local.x * sin + local.z * cos,
  };
}

/**
 * @param {object} options
 * @param {string} options.mode
 * @param {{x:number,z:number,heading:number}} options.van
 * @param {number} options.time seconds, used only by the cinematic drift
 * @param {number} options.orbitYaw drag/orbit offset in radians
 * @param {number} options.orbitPitch drag/orbit pitch in radians
 * @param {number} options.distance zoom distance
 * @param {boolean} options.reducedMotion
 * @returns {{mode:string, position:THREE.Vector3, target:THREE.Vector3, fov:number, hideBody:boolean, chase:boolean}}
 */
export function vehicleCameraPose({
  mode = 'chase',
  van = { x: 0, z: 0, heading: 0 },
  time = 0,
  orbitYaw = 0,
  orbitPitch = 0.22,
  distance = 7.2,
  reducedMotion = false,
} = {}) {
  const selected = vehicleCameraMode(mode);
  const pitch = Math.min(0.85, Math.max(-0.12, Number(orbitPitch) || 0));
  const zoom = Math.min(11, Math.max(4.2, Number(distance) || 7.2));
  let localPosition;
  let localTarget;

  if (selected.id === 'driver') {
    localPosition = { x: -4.4, y: 1.72 + pitch * 1.6, z: 1.35 };
    localTarget = { x: -0.55, y: 1.36, z: 1.28 };
  } else if (selected.id === 'cockpit') {
    localPosition = { x: -0.55, y: 1.64 + pitch * 0.16, z: 1.22 };
    // Look forward through the windshield; dragging turns the head/eye view
    // without moving the camera outside the cab.
    const lookYaw = orbitYaw * 0.75;
    // 0.22 is the authored on-foot orbit pitch. Cockpit subtracts it so the
    // default entry looks level through the windshield; dragging still looks up
    // and down around that neutral eye line.
    const lookPitch = (pitch - 0.22) * 0.5;
    // Aim slightly below the eye line so the wheel and instrument binnacle sit
    // in the lower frame while the road still fills the upper two thirds. The
    // old level aim cut every gauge off at the bottom of a wide viewport.
    localTarget = {
      x: -0.55 + Math.sin(lookYaw) * 4,
      y: 1.44 + Math.sin(lookPitch) * 4,
      z: 1.22 + Math.cos(lookYaw) * 4,
    };
  } else if (selected.id === 'cinematic') {
    const drift = reducedMotion ? 0 : Math.sin((Number(time) || 0) * 0.12) * 0.8;
    localPosition = { x: 3.7 + drift, y: 1.55 + pitch * 0.8, z: 5.35 };
    localTarget = { x: -0.55, y: 1.32, z: 1.2 };
  } else {
    // Left shoulder beside the cab. Looking through a point far behind the
    // cargo box makes the box the whole frame, so the chase boom is shortened
    // and offset to the driver's side. The sightline enters the cab at the
    // front side window instead of through the rear doors.
    const chaseDistance = Math.min(0.2, Math.max(-0.1, 0.9 - zoom * 0.1));
    const height = 2.55 + pitch * 1.2;
    localPosition = orbitLocal({ x: -4.6, y: height, z: chaseDistance }, orbitYaw);
    localTarget = { x: -0.55, y: 1.38 + Math.max(0, pitch - 0.22) * 1.2, z: 1.52 };
  }

  const position = localToWorld(van, localPosition);
  const target = localToWorld(van, localTarget);
  return {
    mode: selected.id,
    position: new THREE.Vector3(position.x, Math.max(0.45, position.y), position.z),
    target: new THREE.Vector3(target.x, target.y, target.z),
    fov: selected.id === 'cockpit' ? 72 : selected.id === 'cinematic' ? 46 : selected.id === 'driver' ? 54 : 58,
    hideBody: selected.id === 'cockpit',
    chase: selected.id === 'chase',
  };
}

/** Segment/AABB intersection t in [0,1], or null. Expanded by `pad`. */
function segmentBoxT(ax, az, bx, bz, box, pad = 0.22) {
  const minX = Number(box.minX) - pad;
  const maxX = Number(box.maxX) + pad;
  const minZ = Number(box.minZ) - pad;
  const maxZ = Number(box.maxZ) + pad;
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;
  const slabs = [
    [ax, dx, minX, maxX],
    [az, dz, minZ, maxZ],
  ];
  for (const [start, delta, min, max] of slabs) {
    if (Math.abs(delta) < 1e-6) {
      if (start < min || start > max) return null;
      continue;
    }
    let near = (min - start) / delta;
    let far = (max - start) / delta;
    if (near > far) [near, far] = [far, near];
    t0 = Math.max(t0, near);
    t1 = Math.min(t1, far);
    if (t0 > t1) return null;
  }
  // t0 === 0 means the target itself is inside the padded box. Report the
  // collision at the target rather than claiming the line is clear.
  return t0;
}

/**
 * Pull the camera in front of the first wall between the target and desired
 * position. Returns a plain object plus `collided`/`fraction` for QA.
 */
export function resolveCameraCollision(target, desired, colliders = []) {
  const tx = Number(target?.x) || 0;
  const ty = Number(target?.y) || 0;
  const tz = Number(target?.z) || 0;
  const dx = (Number(desired?.x) || 0) - tx;
  const dy = (Number(desired?.y) || 0) - ty;
  const dz = (Number(desired?.z) || 0) - tz;
  let best = 1;
  for (const box of colliders || []) {
    if (!box || !Number.isFinite(box.minX) || !Number.isFinite(box.minZ)) continue;
    const hit = segmentBoxT(tx, tz, tx + dx, tz + dz, box);
    if (hit != null && hit < best) best = hit;
  }
  if (best >= 1) {
    return { x: tx + dx, y: ty + dy, z: tz + dz, collided: false, fraction: 1 };
  }
  // Keep a little breathing room between the lens and the wall. Never push
  // past `best` to satisfy a minimum boom: a short boom is safer than a camera
  // on the far side of the wall.
  const fraction = Math.min(1, Math.max(0, best - 0.06));
  return {
    x: tx + dx * fraction,
    y: Math.max(0.6, ty + dy * fraction),
    z: tz + dz * fraction,
    collided: true,
    fraction,
  };
}

const MIN_EXTERNAL_BOOM = 1.55;

/**
 * Resolve a vehicle camera against the scene without burying an exterior camera
 * inside the driver. A wall closer than the minimum boom cannot produce a
 * usable over-the-shoulder frame: at that point the camera falls back to the
 * cockpit eye, keeping the selected mode's outside view when there is room and
 * never sliding through the seated body. The fallback is reported so QA can see
 * why a driver/chase frame became an interior frame.
 */
export function resolveVehicleCamera(options = {}, colliders = [], { minBoom = MIN_EXTERNAL_BOOM } = {}) {
  const pose = vehicleCameraPose(options);
  const resolved = resolveCameraCollision(pose.target, pose.position, colliders);
  const boom = Math.hypot(resolved.x - pose.target.x, resolved.z - pose.target.z);
  if (pose.mode !== 'cockpit' && resolved.collided && boom < minBoom) {
    const cockpit = vehicleCameraPose({ ...options, mode: 'cockpit' });
    return {
      pose: cockpit,
      position: cockpit.position,
      target: cockpit.target,
      collided: true,
      fraction: Number(resolved.fraction.toFixed(2)),
      fallback: 'cockpit',
      boom: Number(boom.toFixed(2)),
    };
  }
  return {
    pose,
    position: new THREE.Vector3(resolved.x, resolved.y, resolved.z),
    target: pose.target,
    collided: resolved.collided,
    fraction: Number(resolved.fraction.toFixed(2)),
    fallback: null,
    boom: Number(boom.toFixed(2)),
  };
}

/** Test helpers without exposing session internals. */
export function vehicleCameraStats(pose, van = { x: 0, z: 0 }) {
  const dx = pose.position.x - (Number(van.x) || 0);
  const dz = pose.position.z - (Number(van.z) || 0);
  return {
    mode: pose.mode,
    distance: Number(Math.hypot(dx, dz).toFixed(2)),
    height: Number(pose.position.y.toFixed(2)),
    target: {
      x: Number(pose.target.x.toFixed(2)),
      y: Number(pose.target.y.toFixed(2)),
      z: Number(pose.target.z.toFixed(2)),
    },
  };
}
