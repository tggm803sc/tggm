/**
 * Vehicle camera system for TGG World.
 *
 * Eight presentation modes share one pure pose solver:
 *
 *   chase        over the driver's left shoulder, framed past the cargo box at the cab
 *   chase-close  the same shoulder line pulled tight and low for traffic
 *   chase-far    the same boom pulled back, up and behind to read the street
 *   hood         mounted over the nose, aimed down the road, body in frame
 *   driver       outside the driver's window, framed on the seated player
 *   cockpit      the driver's eye, looking through the windshield
 *   cinematic    a low front-quarter angle for optional showcase shots
 *   rear         mounted on the rear doors looking back, for reversing
 *
 * `chase`, `driver`, `cockpit` and `cinematic` keep their authored 2.4 poses;
 * the close/far/hood/rear additions read their own `vehicle-config` profiles so
 * a new vehicle is still a config change rather than a camera change.
 *
 * Two additions stay inside those authored numbers because visibility at speed
 * was the complaint, not the parked framing: a follow camera lifts its lens and
 * drops its aim as speed builds (so the cab occupies less of the middle of the
 * screen and the road ahead fills it), and every external lens widens by up to
 * `SPEED_LENS_DEGREES` at top speed. At rest every pose is the authored pose.
 *
 * The solver is deliberately separate from the session so the acceptance tests
 * can prove the camera is outside the van, at the driver, or inside the cab
 * without a browser. Collision is a 2D segment-vs-AABB solve over the same
 * scene colliders that stop the van and the player.
 */
import * as THREE from 'three';
import { VEHICLE_TYPES, vehicleConfig } from './vehicle-config.js';
import { MOVING_DAY_STREET_REVEAL } from './cinematic-sequences.js';

// The default camera profile is the authored van profile. Keeping it in the
// shared config means adding a vehicle is a config change, not a camera change.
const DEFAULT_CAMERA = vehicleConfig(VEHICLE_TYPES.CARGO_VAN).camera;

export const VEHICLE_CAMERA_MODES = Object.freeze([
  Object.freeze({ id: 'chase', label: 'Chase', short: 'CHASE' }),
  Object.freeze({ id: 'chase-close', label: 'Close chase', short: 'CLOSE' }),
  Object.freeze({ id: 'chase-far', label: 'Far chase', short: 'FAR' }),
  Object.freeze({ id: 'hood', label: 'Hood', short: 'HOOD' }),
  Object.freeze({ id: 'driver', label: 'Driver side', short: 'DRIVER' }),
  Object.freeze({ id: 'cockpit', label: 'Cockpit', short: 'COCKPIT' }),
  Object.freeze({ id: 'cinematic', label: 'Cinematic', short: 'CINEMA' }),
  Object.freeze({ id: 'rear', label: 'Rear view', short: 'REAR' }),
]);

// The close and far chases reuse the classic chase boom, so one solver branch
// serves all three frame distances.
const CHASE_PROFILE_KEYS = Object.freeze({
  chase: 'chase',
  'chase-close': 'chaseClose',
  'chase-far': 'chaseFar',
});

export const VEHICLE_CAMERA_IDS = Object.freeze(VEHICLE_CAMERA_MODES.map((entry) => entry.id));

/**
 * Extra degrees of lens at top speed. A follow camera that keeps its parked
 * field of view reads as a tunnel once the van is moving: the near lane rushes
 * past the edges of the frame and the next junction is outside it. Eight
 * degrees is enough to bring the junction in and small enough that the slight
 * stretch at the edges is not a fisheye. External lenses only; the cockpit eye
 * and the driver window keep their authored lens.
 */
export const SPEED_LENS_DEGREES = 8;

/** The reference speed the look-ahead and the speed lens are scaled against. */
export const SPEED_REFERENCE = 26;

/** How far a follow camera lifts its lens at top speed, in metres. */
export const SPEED_LIFT = 0.28;

/** How far a follow camera drops its aim at top speed, in metres. */
export const SPEED_AIM_DROP = 0.22;
/** How much the lens tightens at full braking dive. */
export const BRAKE_LENS_DEGREES = 1.4;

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
 * @param {number} options.streetReveal bounded live chase-cue weight (0–1)
 * @param {boolean} options.reducedMotion
 * @param {object} options.profile vehicle camera profile from vehicle-config
 * @param {number|null} options.portraitCockpitAspect driver-only Horizon narrow viewport framing
 * @param {{pitch?:number, roll?:number, heave?:number}|null} options.motion body
 *   pose from `createVehicleMotion`; optional, so every existing caller and the
 *   pinned parked framing are unaffected
 * @returns {{mode:string, position:THREE.Vector3, target:THREE.Vector3, fov:number, hideBody:boolean, chase:boolean, roll:number}}
 */
export function vehicleCameraPose({
  mode = 'chase',
  van = { x: 0, z: 0, heading: 0 },
  time = 0,
  orbitYaw = 0,
  orbitPitch = 0.22,
  distance = 7.2,
  speed = 0,
  reducedMotion = false,
  streetReveal = 0,
  profile = DEFAULT_CAMERA,
  portraitCockpitAspect = null,
  motion = null,
  cabinLook = null,
} = {}) {
  const selected = vehicleCameraMode(mode);
  const reveal = selected.id === 'chase' && !reducedMotion && Number.isFinite(streetReveal)
    ? Math.min(1, Math.max(0, streetReveal)) : 0;
  const camera = profile || DEFAULT_CAMERA;
  // Signed speed preserves actual travel direction: negative is reverse.
  const signedSpeed = Number.isFinite(Number(speed)) ? Number(speed) : 0;
  const speedRatio = Math.min(1, Math.abs(signedSpeed) / SPEED_REFERENCE);
  const travelDirection = signedSpeed < -0.15 ? -1 : 1;
  const pitch = Math.min(0.85, Math.max(-0.12, Number(orbitPitch) || 0));
  const zoom = Math.min(11, Math.max(4.2, Number(distance) || 7.2));
  // Use the full inside-windshield mount in narrow viewports. Interpolating
  // the authored eye at intermediate aspect ratios would cross the dashboard.
  // The session supplies this only for that car's driver seat.
  const portraitRequested = selected.id === 'cockpit' && Number.isFinite(portraitCockpitAspect)
    && portraitCockpitAspect > 0 && portraitCockpitAspect < 0.78 ? 1 : 0;
  const freeLook = selected.id === 'cockpit' && cabinLook &&
    (Math.abs(orbitYaw) > 0.025 || Math.abs(orbitPitch - 0.22) > 0.025);
  const portrait = freeLook ? 0 : portraitRequested;
  let localPosition;
  let localTarget;

  if (selected.id === 'driver') {
    const pose = camera.driver;
    localPosition = { x: pose.position.x, y: pose.position.y + pitch * pose.heightPitch, z: pose.position.z };
    localTarget = { x: pose.target.x, y: pose.target.y, z: pose.target.z };
  } else if (freeLook) {
    const pose = camera.cockpit;
    // A true head rotation, not an orbit around the dashboard. The existing
    // neutral driver/portrait frame is unchanged until deliberately looking.
    const limit = cabinLook.driverMoving ? 1.15 : 2.8;
    const yaw = Math.max(-limit, Math.min(limit, orbitYaw));
    const tilt = Math.max(-0.38, Math.min(0.38, (0.22 - orbitPitch) * 0.9));
    localPosition = { x: pose.eye.x, y: Math.max(1.26, Math.min(1.30, pose.eye.y)), z: pose.eye.z };
    localTarget = {
      x: localPosition.x + Math.sin(yaw) * Math.cos(tilt) * 4,
      y: localPosition.y + Math.sin(tilt) * 4,
      z: localPosition.z + Math.cos(yaw) * Math.cos(tilt) * 4,
    };
  } else if (selected.id === 'cockpit') {
    const pose = camera.cockpit;
    const eye = portrait && pose.portraitEye ? pose.portraitEye : pose.eye;
    const aim = portrait && pose.portraitAim ? pose.portraitAim : pose.aim;
    // Body mount just behind the windshield puts the roadway in view instead
    // of the driver binnacle and mirror. Portrait HUD reads actual instruments.
    localPosition = {
      x: eye.x + portrait * 0.30,
      y: eye.y + pitch * pose.heightPitch + portrait * 0.090,
      z: eye.z + portrait * 0.60,
    };
    // Look forward through the windshield; dragging turns the head/eye view
    // without moving the camera outside the cab.
    const lookYaw = orbitYaw * pose.yawScale;
    // 0.22 is the authored on-foot orbit pitch. Cockpit subtracts it so the
    // default entry looks level through the windshield; dragging still looks up
    // and down around that neutral eye line.
    const lookPitch = (pitch - pose.pitchOffset) * pose.pitchScale;
    // Aim slightly below the eye line so the wheel and instrument binnacle sit
    // in the lower frame while the road still fills the upper two thirds.
    localTarget = {
      x: aim.x + portrait * 0.30 + Math.sin(lookYaw) * pose.lookDistance,
      y: aim.y + portrait * 0.11 + Math.sin(lookPitch) * pose.lookDistance,
      z: aim.z + Math.cos(lookYaw) * pose.lookDistance,
    };
  } else if (selected.id === 'cinematic') {
    const pose = camera.cinematic;
    const drift = reducedMotion ? 0 : Math.sin((Number(time) || 0) * 0.12) * pose.drift;
    localPosition = { x: pose.position.x + drift, y: pose.position.y + pitch * pose.heightPitch, z: pose.position.z };
    localTarget = { x: pose.target.x, y: pose.target.y, z: pose.target.z };
  } else if (selected.id === 'hood' || selected.id === 'rear') {
    // A body-mounted lens looks along the vehicle axis — forward for the hood,
    // backward for the reversing view. Dragging yaws the mount and tilts it
    // around the neutral eye line, so the view turns without leaving the body.
    const pose = selected.id === 'hood' ? camera.hood : camera.rear;
    const along = selected.id === 'hood' ? 1 : -1;
    const lookYaw = orbitYaw * (pose.yawScale ?? 0.6);
    const lookPitch = (pitch - 0.22) * (pose.pitchScale ?? 0.5);
    localPosition = {
      x: pose.position.x,
      y: pose.position.y + pitch * pose.heightPitch,
      z: pose.position.z,
    };
    localTarget = {
      x: pose.position.x + Math.sin(lookYaw) * pose.lookDistance * along,
      y: pose.position.y + Math.sin(lookPitch) * pose.lookDistance,
      z: pose.position.z + Math.cos(lookYaw) * pose.lookDistance * along,
    };
  } else {
    // Chase seats the camera behind the vehicle's own shoulder line. The van
    // uses its driver-side boom; the sedan config moves it to the centre line.
    const pose = camera[CHASE_PROFILE_KEYS[selected.id] || 'chase'] || camera.chase;
    // Only the classic chase takes the shared zoom distance; close and far
    // carry their framing in the authored boom so switching is predictable.
    const chaseDistance = selected.id === 'chase'
      ? Math.min(pose.zoomClamp.max, Math.max(pose.zoomClamp.min, pose.position.z + zoom * pose.zoomZ))
      : pose.position.z;
    localPosition = orbitLocal({ x: pose.position.x, y: pose.position.y + pitch * pose.heightPitch, z: chaseDistance }, orbitYaw);
    // Speed look-ahead: at 26 m/s the chase aims `lookAhead` metres further
    // down the road, so a fast van sees the next junction instead of watching
    // the bonnet. It is clamped at the authored speed and never moves the
    // camera itself, only where it looks. The curve is eased rather than
    // linear so a crawl already looks a little further than a standstill
    // without spending the whole authored allowance on the first few m/s.
    const travel = Math.pow(speedRatio, 0.85) * (pose.lookAhead ?? 0) * travelDirection;
    localTarget = {
      x: pose.target.x,
      // Aim drops as speed builds: the sky above the block leaves the frame and
      // the road surface ahead takes the space it was using.
      y: pose.target.y + Math.max(0, pitch - 0.22) * (pose.targetLift ?? 1) - speedRatio * SPEED_AIM_DROP,
      z: pose.target.z + travel, // negative speed looks behind the vehicle while reversing
    };
    // The lens lifts at speed as well. Parked, the camera is the authored boom;
    // rolling, it rises just enough to see over the cargo roof and down the
    // next stretch of carriageway. This never changes the boom length, so the
    // collision solve and the authored parked frame are exactly as they were.
    localPosition.y += speedRatio * SPEED_LIFT + reveal * MOVING_DAY_STREET_REVEAL.boomLift;
    localTarget.y += reveal * MOVING_DAY_STREET_REVEAL.aimLift;
  }

  const position = localToWorld(van, localPosition);
  const target = localToWorld(van, localTarget);
  // Every mode carries its own lens in the vehicle profile; an older profile
  // without the new keys falls back to the classic chase lens.
  const poseKey = CHASE_PROFILE_KEYS[selected.id]
    || ({ hood: 'hood', rear: 'rear', driver: 'driver', cockpit: 'cockpit', cinematic: 'cinematic' })[selected.id]
    || 'chase';
  const baseFov = camera[poseKey]?.fov ?? camera.chase.fov;
  // The speed lens belongs to the exterior follow cameras only. A cockpit eye
  // that widens with speed frames the dashboard and the windshield frame, and
  // the driver window is a fixed handheld shot; neither gains road.
  const followLens = selected.id === 'chase'
    || selected.id === 'chase-close'
    || selected.id === 'chase-far'
    || selected.id === 'hood';
  const fov = followLens
    ? Math.min(88, baseFov + Math.pow(speedRatio, 0.9) * SPEED_LENS_DEGREES + reveal * MOVING_DAY_STREET_REVEAL.lensDegrees)
    : baseFov + (101 - baseFov) * portrait;

  // Body response. A diving nose (positive pitch) lifts the chase boom a little
  // and drops the aim, the way a camera bolted to the shell would move; braking
  // also tightens the lens. Cornering tilts the horizon by a fraction of the
  // body roll, and the caller applies `roll` to the camera. With no motion the
  // returned frame is bit-for-bit the authored parked pose.
  const body = motion && typeof motion === 'object' ? motion : null;
  const bodyPitch = Math.min(0.12, Math.max(-0.12, Number(body?.pitch) || 0));
  const bodyRoll = Math.min(0.12, Math.max(-0.12, Number(body?.roll) || 0));
  const bodyHeave = Math.min(0.05, Math.max(-0.05, Number(body?.heave) || 0));
  const brakeLens = Math.max(0, bodyPitch) * 18;
  const responseFov = body ? Math.max(baseFov - BRAKE_LENS_DEGREES, fov - brakeLens) : fov;
  const responseY = body ? bodyHeave * 0.8 + bodyPitch * 1.1 : 0;
  const responseAimY = body ? -bodyPitch * 2.6 : 0;
  // Keep the narrow-view eye under the headliner during suspension motion.
  const eyeY = position.y + responseY * (1 - portrait * 0.88);
  const cabEyeY = freeLook ? Math.max(1.17, Math.min(1.31, eyeY)) : portrait ? Math.min(eyeY, 1.29) : eyeY;
  return {
    mode: selected.id,
    position: new THREE.Vector3(position.x, Math.max(0.45, cabEyeY), position.z),
    target: new THREE.Vector3(target.x, target.y + responseAimY * (1 - portrait * 0.82), target.z),
    fov: responseFov,
    roll: body ? bodyRoll * 0.35 : 0,
    hideBody: selected.id === 'cockpit',
    portraitCockpit: portraitRequested > 0,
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
    if (hit == null || hit >= best) continue;
    // A box that publishes a height only blocks the boom while the boom is
    // below it. Colliders without one still mean "solid all the way up", so a
    // building behaves exactly as before, while a parked car, a bench or a
    // placed crate stops dragging the lens in every time the walker passes it.
    // Scenes publish obstacle height as either `top` or `maxY`. Reading only
    // `top` treated every parked car (maxY 1.4) as a wall reaching the sky, so
    // the camera collapsed to a 0.5 m boom whenever the player stood beside one.
    const top = Number.isFinite(Number(box.top)) ? Number(box.top) : Number(box.maxY);
    // The camera rides near 2.5 m. Anything shorter than a person-plus-head is
    // something the lens looks over, not a wall: cars, benches, rails and crates
    // must not drag the boom into the player's collar.
    if (Number.isFinite(top) && top < 1.9) continue;
    if (Number.isFinite(top) && ty + dy * hit > top + 0.05) continue;
    best = hit;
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

// The shortest useful exterior boom. Below this the lens is inside the body or
// pressed against it, and the frame is paint rather than road. The raised
// fallback exists for the cases where a wall leaves no room at all.
const MIN_EXTERNAL_BOOM = 1.8;

/**
 * Resolve a vehicle camera against the scene without burying an exterior camera
 * inside the driver. A wall closer than the minimum boom cannot produce a
 * usable over-the-shoulder frame: at that point the camera falls back to the
 * cockpit eye, keeping the selected mode's outside view when there is room and
 * never sliding through the seated body. The fallback is reported so QA can see
 * why a driver/chase frame became an interior frame.
 */
export function resolveVehicleCamera(options = {}, colliders = [], { minBoom = MIN_EXTERNAL_BOOM } = {}) {
  const posed = vehicleCameraPose(options);
  // The hood and reversing lenses are bolted to the body, and the cockpit eye
  // is already inside the cab: none of them hangs from a boom that a wall could
  // shorten.
  //
  // The cockpit case is not cosmetic. Its collision anchor is the look-ahead
  // point four metres down the road, so resolving it against the scene pulled
  // the eye *forward* onto that point the moment the point entered a wall — the
  // driver's view jumped out through the windshield as the van approached a
  // building. An interior camera is never resolved against the world.
  if (posed.mode === 'hood' || posed.mode === 'rear' || posed.mode === 'cockpit') {
    const mountedBoom = Math.hypot(posed.position.x - posed.target.x, posed.position.z - posed.target.z);
    return { ...posed, collided: false, fraction: 1, fallback: null, boom: Number(mountedBoom.toFixed(2)) };
  }
  const resolved = resolveCameraCollision(posed.target, posed.position, colliders);
  const boom = Math.hypot(resolved.x - posed.target.x, resolved.z - posed.target.z);
  if (resolved.collided && boom < minBoom) {
    // A wall closer than the minimum boom used to drop the camera into the
    // cockpit, which reads as the vehicle swallowing the view. Instead the
    // camera rises over the obstruction and keeps looking down the road: it
    // stays outside the body, never crosses the wall, and the driver can still
    // see where they are going in a garage or an alley.
    const backX = posed.position.x - posed.target.x;
    const backZ = posed.position.z - posed.target.z;
    const backLength = Math.hypot(backX, backZ) || 1;
    // Lifting alone cleared the wall but left the lens pressed against it (a
    // grey slab) or staring at the roof. The useful answer in an alley is the
    // same one a driver uses: get above the obstruction and keep looking down
    // the road. The lens moves above and just behind the vehicle, and the aim
    // point moves several metres ahead of it, so the wall is beside the frame
    // and the road is in it.
    const heading = Number(options.van?.heading) || 0;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const base = options.van || posed.target;
    const lift = Math.max(4.2, posed.position.y + 1.4);
    const position = new THREE.Vector3(base.x - fx * 2.4, lift, base.z - fz * 2.4);
    const aim = new THREE.Vector3(base.x + fx * 7.5, 0.9, base.z + fz * 7.5);
    return {
      ...posed,
      position,
      target: aim,
      collided: true,
      fraction: Number(resolved.fraction.toFixed(2)),
      fallback: 'raised',
      boom: Number(Math.hypot(position.x - posed.target.x, position.z - posed.target.z).toFixed(2)),
    };
  }
  return {
    ...posed,
    position: new THREE.Vector3(resolved.x, resolved.y, resolved.z),
    collided: resolved.collided,
    fraction: Number(resolved.fraction.toFixed(2)),
    fallback: null,
    boom: Number(boom.toFixed(2)),
  };
}

