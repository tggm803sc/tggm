/**
 * Vehicle motion: the presentation layer under the driving model.
 *
 * `stepVehicle` owns where a car is. This module owns how it *looks* while it
 * gets there: wheels that roll at the right rate and in the right direction,
 * front wheels that steer with a real rate limit, a body that dives under
 * braking and squats under throttle, rolls into a corner, and settles back on
 * its springs. Nothing here writes `vanState`, so handling, collisions,
 * missions and control bindings are untouched.
 *
 * Everything is a spring-damper in metres and radians, integrated from the
 * frame delta the session already passes to `animateVanControls`. There is no
 * THREE import: `apply()` writes into whatever objects the rig carries, which
 * keeps the maths testable headlessly.
 */

const DEGREES = 180 / Math.PI;
const GRAVITY = 9.81;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function finite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

/** Critically-damped-ish second order step; stable for the frame rates we see. */
function springStep(value, velocity, target, stiffness, damping, step) {
  const accel = (target - value) * stiffness - velocity * damping;
  const nextVelocity = velocity + accel * step;
  return [value + nextVelocity * step, nextVelocity];
}

export const VEHICLE_MOTION_DEFAULTS = Object.freeze({
  // Geometry. The van's axles are 3.15 m apart on a 2.04 m track.
  wheelbase: 3.15,
  track: 2.04,
  wheelRadius: 0.44,
  // Steering: a 30 degree lock reached at a finite rate, not snapped to input.
  maxSteer: Math.PI / 6,
  steerRate: 2.8,
  // Weight transfer gains.
  diveGain: 0.0068,
  rollGain: 0.0016,
  stiffness: 30,
  damping: 7.5,
  maxPitch: 0.07,
  maxRoll: 0.042,
  maxHeave: 0.022,
  idleBob: 0.0035,
});

/**
 * @param {Partial<typeof VEHICLE_MOTION_DEFAULTS>} options
 */
export function createVehicleMotion(options = {}) {
  const config = { ...VEHICLE_MOTION_DEFAULTS, ...options };
  const state = {
    spin: 0,
    steer: 0,
    pitch: 0,
    pitchVelocity: 0,
    roll: 0,
    rollVelocity: 0,
    heave: 0,
    heaveVelocity: 0,
    time: 0,
    lastSpeed: 0,
    lastAccel: 0,
  };

  function reset() {
    for (const key of Object.keys(state)) state[key] = 0;
  }

  /**
   * Advance one frame.
   * @param {number} dt seconds since the previous frame (clamped to 0.1)
   * @param {{speed?:number, steer?:number, throttle?:number, brake?:number, grounded?:boolean}} input
   */
  function update(dt, input = {}) {
    // A tab that was in the background reports a huge delta. Clamping keeps the
    // springs from exploding and stops a wheel from spinning 40 turns at once.
    const step = clamp(finite(dt, 0), 0, 0.1);
    const speed = finite(input.speed, state.lastSpeed);
    const steerInput = clamp(finite(input.steer, 0), -1, 1);
    const brake = clamp(finite(input.brake, 0), 0, 1);
    const grounded = input.grounded !== false;
    state.time += step;

    // --- wheels ------------------------------------------------------------
    // Forward travel rolls the wheel forwards: with the axle along local +X a
    // positive rotation about X carries the top of the tyre towards +Z, which is
    // the vehicle's nose. Reverse therefore unwinds the same angle.
    if (step > 0) state.spin += (speed / config.wheelRadius) * step;

    // --- steering ----------------------------------------------------------
    const steerTarget = steerInput * config.maxSteer;
    if (step > 0) {
      const maxDelta = config.steerRate * step;
      state.steer += clamp(steerTarget - state.steer, -maxDelta, maxDelta);
    } else {
      state.steer = steerTarget;
    }

    // --- longitudinal load transfer ---------------------------------------
    const accel = step > 0 ? (speed - state.lastSpeed) / step : 0;
    state.lastSpeed = speed;
    state.lastAccel = accel;
    // Braking is negative acceleration: the nose goes down (positive pitch in
    // this rig), throttle is positive acceleration and lifts it.
    const pitchTarget = grounded
      ? clamp(-accel * config.diveGain - brake * Math.sign(speed) * 0.004, -config.maxPitch, config.maxPitch)
      : 0;
    [state.pitch, state.pitchVelocity] = springStep(
      state.pitch, state.pitchVelocity, pitchTarget, config.stiffness, config.damping, step,
    );

    // --- lateral load transfer --------------------------------------------
    // Lateral acceleration of a steady turn is v^2 * tan(steer) / wheelbase.
    // Positive steer is the left-hand lock, so the body leans right: +X side
    // down, which is a negative roll on this rig.
    const lateral = grounded && step > 0
      ? (speed * speed * Math.tan(state.steer)) / config.wheelbase
      : 0;
    const rollTarget = clamp(-(lateral / GRAVITY) * config.rollGain * GRAVITY, -config.maxRoll, config.maxRoll);
    [state.roll, state.rollVelocity] = springStep(
      state.roll, state.rollVelocity, grounded ? rollTarget : 0, config.stiffness, config.damping, step,
    );

    // --- heave: a settled car is never perfectly still ---------------------
    const speedRatio = Math.min(1, Math.abs(speed) / 18);
    const idle = Math.max(0, 1 - speedRatio);
    const heaveTarget = grounded
      ? Math.sin(state.time * 2.4) * config.idleBob * idle - clamp(Math.abs(accel) * 0.0004, 0, 0.004)
      : 0;
    [state.heave, state.heaveVelocity] = springStep(
      state.heave, state.heaveVelocity, heaveTarget, config.stiffness, config.damping, step,
    );

    // --- clamp, and never let a NaN escape into the render graph -----------
    state.pitch = clamp(finite(state.pitch), -config.maxPitch, config.maxPitch);
    state.roll = clamp(finite(state.roll), -config.maxRoll, config.maxRoll);
    state.heave = clamp(finite(state.heave), -config.maxHeave, config.maxHeave);
    state.steer = clamp(finite(state.steer), -config.maxSteer, config.maxSteer);
    state.spin = finite(state.spin);
    return read();
  }

  function read() {
    return {
      spin: state.spin,
      steer: state.steer,
      pitch: state.pitch,
      roll: state.roll,
      heave: state.heave,
    };
  }

  /**
   * Write the current pose into a rig from `buildVehicleRig`.
   * @returns {boolean} false when the group carries no animated rig
   */
  function apply(rig) {
    if (!rig) return false;
    if (Array.isArray(rig.wheels)) {
      for (const wheel of rig.wheels) {
        if (wheel?.spin) wheel.spin.rotation.x = state.spin;
        if (wheel?.steer) wheel.steer.rotation.y = state.steer;
      }
    }
    if (rig.body) {
      rig.body.rotation.x = state.pitch;
      rig.body.rotation.z = state.roll;
      rig.body.position.y = state.heave;
    }
    return true;
  }

  function stats() {
    return {
      spin: state.spin,
      spinTurns: state.spin / (Math.PI * 2),
      steer: state.steer,
      steerDegrees: state.steer * DEGREES,
      pitch: state.pitch,
      pitchDegrees: state.pitch * DEGREES,
      roll: state.roll,
      rollDegrees: state.roll * DEGREES,
      heave: state.heave,
      heaveMillimetres: state.heave * 1000,
      // How far the nose has travelled from rest because of pitch.
      noseMillimetres: Math.sin(state.pitch) * (config.wheelbase / 2) * 1000,
      tailMillimetres: Math.sin(state.pitch) * (config.wheelbase / 2) * -1000,
      lateralAcceleration: state.lastAccel,
      speed: state.lastSpeed,
    };
  }

  return {
    config,
    update,
    apply,
    stats,
    reset,
    read,
    get state() {
      return read();
    },
  };
}

/**
 * Collect the animatable parts of a built vehicle.
 *
 * The wheel pivots and the body group are created by the vehicle builders
 * (`meshes.js`, `sedan.js`) because they own the THREE import; this only reads
 * them back. The contract is:
 *
 *   group.userData.motionRig = {
 *     wheels: [{ spin, steer }],   // Object3D pivots, steer may be null
 *     body,                        // Object3D holding the shell
 *     wheelRadius, wheelbase, track,
 *   }
 */
export function vehicleMotionRig(group) {
  return group?.userData?.motionRig ?? null;
}

/**
 * The motion state for a vehicle group, created once and reused every frame.
 * `updateVehicleMotion(group, dt, input)` is the one call a driver loop needs.
 */
export function updateVehicleMotion(group, dt, input = {}) {
  const rig = group?.userData?.motionRig;
  if (!rig) return null;
  if (!group.userData.motionState) {
    group.userData.motionState = createVehicleMotion({
      wheelRadius: rig.wheelRadius ?? VEHICLE_MOTION_DEFAULTS.wheelRadius,
      wheelbase: rig.wheelbase ?? VEHICLE_MOTION_DEFAULTS.wheelbase,
      track: rig.track ?? VEHICLE_MOTION_DEFAULTS.track,
    });
  }
  const motion = group.userData.motionState;
  motion.update(dt, input);
  motion.apply(rig);
  return motion;
}
