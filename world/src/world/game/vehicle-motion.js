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

import { roadHeightAt } from './vehicle-road-profile.js';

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
  // Fixed upper substep keeps the spring stable across a 30 FPS drop/hitch
  // without advancing any simulation input more than its original frame.
  const count = Math.max(1, Math.ceil(step * 90));
  const dt = step / count;
  for (let i = 0; i < count; i += 1) {
    velocity += ((target - value) * stiffness - velocity * damping) * dt;
    value += velocity * dt;
  }
  return [value, velocity];
}

/**
 * Per-wheel suspension.
 *
 * Disabled unless `suspension: true` is passed, so every existing rig keeps
 * exactly the pose it had before this channel existed. When it is on, each
 * corner is its own spring-damper driven by the road height under that wheel,
 * clamped by a bump stop on compression and a droop limit on rebound. A car
 * with one wheel on a kerb leans; a car with both front wheels on it dives.
 */
export const SUSPENSION_DEFAULTS = Object.freeze({
  stiffness: 190,
  damping: 26,
  maxCompression: 0.1,
  maxDroop: 0.05,
  bumpStop: 0.075,
  bumpStopStiffness: 1400,
});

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
  // A two-wheel body leans where a car rolls. `maxLean: 0` keeps the channel
  // off for every car, so nothing about the cars changes.
  maxLean: 0,
  leanRate: 3.2,
  leanStopSpeed: 1.2,
  // Off by default: garage/cards and direct rig consumers keep their pose.
  suspension: false,
  maxCompression: SUSPENSION_DEFAULTS.maxCompression,
  maxDroop: SUSPENSION_DEFAULTS.maxDroop,
  bumpStop: SUSPENSION_DEFAULTS.bumpStop,
  bumpStopStiffness: SUSPENSION_DEFAULTS.bumpStopStiffness,
  wheelStiffness: SUSPENSION_DEFAULTS.stiffness,
  wheelDamping: SUSPENSION_DEFAULTS.damping,
});

/**
 * @param {Partial<typeof VEHICLE_MOTION_DEFAULTS>} options
 */
export function createVehicleMotion(options = {}) {
  const config = { ...VEHICLE_MOTION_DEFAULTS, ...options };
  const geometry = Array.isArray(options.wheelGeometry) && options.wheelGeometry.length === 4
    ? options.wheelGeometry : null;
  // Mount order differs between the original van and newer cars. Runtime
  // transforms follow builder order; named FL/FR/RL/RR telemetry does not.
  const indexes = geometry ? [0, 1, 2, 3].map(i =>
    geometry.findIndex(wheel => wheel.front === (i < 2) && (wheel.x < 0) === (i % 2 === 0))) : [0, 1, 2, 3];
  const state = {
    spin: 0,
    steer: 0,
    pitch: 0,
    pitchVelocity: 0,
    roll: 0,
    rollVelocity: 0,
    heave: 0,
    heaveVelocity: 0,
    lean: 0,
    time: 0,
    lastSpeed: 0,
    lastAccel: 0,
    // Four corners: front-left, front-right, rear-left, rear-right.
    wheels: [0, 1, 2, 3].map(() => ({ offset: 0, velocity: 0, road: 0, spin: 0, steer: 0 })),
  };

  function reset() {
    for (const key of Object.keys(state)) {
      if (Array.isArray(state[key])) continue;
      state[key] = 0;
    }
    state.wheels.forEach((wheel) => {
      wheel.offset = 0;
      wheel.velocity = 0;
      wheel.road = 0;
      wheel.spin = 0;
      wheel.steer = 0;
    });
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

    // Ackermann: the inside front wheel has a smaller turn radius and the
    // outside tyres travel farther. These are presentation-only rack angles
    // and rolling distances; the authored bicycle collision solver is unchanged.
    const centreCurvature = geometry ? Math.tan(state.steer) / config.wheelbase : 0;
    if (geometry) for (let i = 0; i < 4; i += 1) {
      const g = geometry[i];
      const wheel = state.wheels[i];
      const along = Math.max(.35, 1 - centreCurvature * g.x);
      const across = g.front ? centreCurvature * config.wheelbase : 0;
      wheel.steer = g.front ? Math.atan2(across, along) : 0;
      const relativeSpeed = across ? Math.hypot(along, across) : along;
      wheel.spin = finite(wheel.spin + speed * relativeSpeed * step / config.wheelRadius);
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

    // --- lean: two-wheel bodies ---------------------------------------------
    // A motorcycle does not roll on springs, it holds a lean angle that is a
    // function of lateral acceleration: tan(theta) = v^2 / (R g). In a steady
    // turn that is atan(lateral / g), which is exactly what the car above
    // already computes as `lateral`. The lean is rate-limited rather than
    // sprung, because a bike's roll rate is what a rider controls, and it is
    // cancelled below walking pace so a parked bike stands upright.
    if (config.maxLean > 0) {
      const fade = clamp((Math.abs(speed) - config.leanStopSpeed) / 3, 0, 1);
      const leanTarget = grounded
        ? clamp(Math.atan2(lateral, GRAVITY) * fade, -config.maxLean, config.maxLean)
        : 0;
      if (step > 0) {
        const maxDelta = config.leanRate * step;
        state.lean += clamp(leanTarget - state.lean, -maxDelta, maxDelta);
      } else {
        state.lean = leanTarget;
      }
    } else {
      state.lean = 0;
    }

    // --- suspension: one spring-damper per corner ---------------------------
    const roadPosition = input.roadPosition;
    const sampleRoad = grounded && input.roadDetail === true && geometry && !!roadPosition;
    const heading = sampleRoad ? finite(roadPosition.heading) : 0;
    const sin = sampleRoad ? Math.sin(heading) : 0;
    const cos = sampleRoad ? Math.cos(heading) : 0;
    if (config.suspension) {
      for (let corner = 0; corner < state.wheels.length; corner += 1) {
        const wheel = state.wheels[corner];
        const g = geometry?.[corner];
        let road = finite(input.road?.[corner], 0);
        if (sampleRoad && !input.road && g) {
          // Millimetre-scale wear under the actual four contact points. No
          // raycasts/scene traversal and no extra samples on Mobile Low.
          road = roadHeightAt(finite(roadPosition.x) + g.x * cos + g.z * sin,
            finite(roadPosition.z) - g.x * sin + g.z * cos);
        }
        wheel.road = road;
        // The spring pushes the wheel onto the road; the road pushes back.
        const [offset, velocity] = springStep(
          wheel.offset, wheel.velocity, road, config.wheelStiffness, config.wheelDamping, step,
        );
        // A bump stop is a wall, not a spring: past it the wheel stops moving up
        // and its velocity is killed, so a kerb strike cannot tunnel through.
        if (offset > config.bumpStop) {
          const overshoot = offset - config.bumpStop;
          wheel.offset = Math.min(offset - overshoot * 0.85, config.maxCompression);
          wheel.velocity = Math.min(0, velocity) - overshoot * config.bumpStopStiffness * step;
        } else {
          wheel.offset = clamp(offset, -config.maxDroop, config.maxCompression);
          wheel.velocity = velocity;
        }
      }
    }

    // --- clamp, and never let a NaN escape into the render graph -----------
    state.pitch = clamp(finite(state.pitch), -config.maxPitch, config.maxPitch);
    state.roll = clamp(finite(state.roll), -config.maxRoll, config.maxRoll);
    state.heave = clamp(finite(state.heave), -config.maxHeave, config.maxHeave);
    state.steer = clamp(finite(state.steer), -config.maxSteer, config.maxSteer);
    state.spin = finite(state.spin);
    state.lean = clamp(finite(state.lean), -config.maxLean, config.maxLean);
    return read();
  }

  function read() {
    return {
      // `speed` was missing from this read, so the QA snapshot reported 0 km/h
      // for a car doing 40: the wheels visibly spun while the telemetry said it
      // was parked.
      speed: state.lastSpeed,
      acceleration: state.lastAccel,
      spin: state.spin,
      steer: state.steer,
      pitch: state.pitch,
      roll: state.roll,
      heave: state.heave,
      lean: state.lean,
      // Per-corner suspension travel in metres, front-left first. Published even
      // when the channel is off (as zeros) so a QA read can tell "level" from
      // "not running".
      suspension: !!config.suspension,
      wheels: state.wheels.map((wheel) => wheel.offset),
      wheelRotations: geometry ? state.wheels.map(wheel => wheel.spin) : null,
      wheelHeadings: geometry ? state.wheels.map(wheel => wheel.steer) : null,
    };
  }

  /**
   * Write the current pose into a rig from `buildVehicleRig`.
   * @returns {boolean} false when the group carries no animated rig
   */
  function apply(rig) {
    if (!rig) return false;
    if (Array.isArray(rig.wheels)) {
      rig.wheels.forEach((wheel, index) => {
        if (wheel?.spin) wheel.spin.rotation.x = geometry ? state.wheels[index].spin : state.spin;
        if (wheel?.steer) wheel.steer.rotation.y = geometry ? state.wheels[index].steer : state.steer;
        // The offset is always published on the wheel record; the node only
        // moves when the rig opts in, and its rest height is captured once so a
        // second frame cannot walk the wheel down the screen.
        const offset = config.suspension ? (state.wheels[index]?.offset ?? 0) : 0;
        wheel.suspension = offset;
        if (config.suspension) {
          const mount = wheel.mount || wheel.steer || wheel.spin;
          if (mount) {
            if (mount.userData.restY === undefined) mount.userData.restY = mount.position.y;
            mount.position.y = mount.userData.restY + offset;
          }
        }
      });
    }
    if (rig.body) {
      rig.body.rotation.x = state.pitch;
      // On a leaning body the shell must not also roll: the whole group is
      // already tilted, so a second roll would double the angle and lift the
      // inside wheel off the road.
      rig.body.rotation.z = state.lean !== 0 ? 0 : state.roll;
      rig.body.position.y = state.heave;
    }
    if (rig.lean?.object) {
      // Written on the vehicle group, whose origin is the tyre contact line, so
      // the wheels, the rider and the bars lean about the road rather than
      // about the middle of the frame.
      rig.lean.object.rotation.z = state.lean;
    }
    return true;
  }

  function stats() {
    const position = i => state.wheels[indexes[i] >= 0 ? indexes[i] : i].offset;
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
      lean: state.lean,
      leanDegrees: state.lean * DEGREES,
      // How far the nose has travelled from rest because of pitch.
      noseMillimetres: Math.sin(state.pitch) * (config.wheelbase / 2) * 1000,
      tailMillimetres: Math.sin(state.pitch) * (config.wheelbase / 2) * -1000,
      lateralAcceleration: state.lastAccel,
      speed: state.lastSpeed,
      // Per-corner travel as scalars, positive on compression, in the order
      // front-left, front-right, rear-left, rear-right. Scalars (and a numeric
      // flag) rather than an array because `stats()` is contractually a flat
      // map of finite numbers — the existing suite checks every value.
      wheelFL: position(0),
      wheelFR: position(1),
      wheelRL: position(2),
      wheelRR: position(3),
      wheelFLmm: position(0) * 1000,
      wheelFRmm: position(1) * 1000,
      wheelRLmm: position(2) * 1000,
      wheelRRmm: position(3) * 1000,
      suspension: config.suspension ? 1 : 0,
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
 * Steering-wheel synchronisation.
 *
 * The wheel on screen is not the road wheel: a car turns its rack about 1.5
 * turns lock to lock while the road wheels move 30 degrees. This maps input to
 * wheel angle with a rate limit and self-centring, so letting go of the stick
 * returns the wheel instead of leaving it cocked.
 */
export function createSteeringSync({ lockTurns = 1.5, rate = 7, returnRate = 10 } = {}) {
  const lock = Math.PI * 2 * (lockTurns / 2);
  let angle = 0;
  return {
    get angle() {
      return angle;
    },
    update(dt, steerInput = 0) {
      const step = clamp(finite(dt, 0), 0, 0.1);
      const input = clamp(finite(steerInput, 0), -1, 1);
      const target = input * lock;
      if (step === 0) {
        angle = target;
        return angle;
      }
      // Returning to centre is quicker than turning away from it, which is what
      // a self-centring rack does.
      const speed = Math.abs(target) < Math.abs(angle) ? returnRate : rate;
      const maxDelta = speed * step;
      angle += clamp(target - angle, -maxDelta, maxDelta);
      return angle;
    },
    apply(steeringWheel) {
      if (!steeringWheel) return false;
      steeringWheel.rotation.z = angle;
      return true;
    },
    reset() {
      angle = 0;
    },
  };
}

/** Write one steering angle onto a cockpit wheel group. */
export function applySteeringWheel(steeringWheel, angle) {
  if (!steeringWheel) return false;
  steeringWheel.rotation.z = finite(angle, 0);
  return true;
}

/**
 * Pedal travel.
 *
 * Brake pedal throws about 45 degrees and the accelerator about 30; the toe
 * contact point rides the pad so the driver's foot follows it. Pure numbers, so
 * the cockpit and any test read the same values.
 */
export function pedalTravel({ brake = 0, throttle = 0 } = {}, { brakeMax = 0.78, throttleMax = 0.5, padDepth = 0.035 } = {}) {
  const brakeAmount = clamp(finite(brake, 0), 0, 1);
  const throttleAmount = clamp(finite(throttle, 0), 0, 1);
  // A released pedal is 0, not -0: a signed zero reads as a different value to
  // a strict comparison and shows up as "-0" in a HUD.
  const signed = (amount, max) => (amount === 0 ? 0 : -amount * max);
  return {
    brakeAmount,
    throttleAmount,
    brakeAngle: signed(brakeAmount, brakeMax),
    throttleAngle: signed(throttleAmount, throttleMax),
    // Compression towards the firewall, in metres.
    brakeOffset: brakeAmount * padDepth * 0.6,
    throttleOffset: throttleAmount * padDepth,
  };
}

/**
 * Apply pedal travel to a cockpit's `controls` handles.
 *
 * `restAngle` is the angle the cockpit authored the pad at, so a released pedal
 * sits exactly where the interior was built instead of snapping square. The toe
 * contact keeps the position it was authored on the pad face and only moves by
 * the compression, which is what lets the seated foot follow the pad.
 */
export function applyPedals(controls, contactPoints, travel, { restAngle = 0 } = {}) {
  if (!controls) return false;
  if (controls.brakePedal) controls.brakePedal.rotation.x = restAngle + travel.brakeAngle;
  if (controls.accelerator) controls.accelerator.rotation.x = restAngle + travel.throttleAngle;
  const compress = (point, offset) => {
    if (!point?.position) return;
    if (point.userData && point.userData.restZ == null) point.userData.restZ = point.position.z;
    point.position.z = (point.userData?.restZ ?? 0) - offset;
  };
  compress(contactPoints?.brake, travel.brakeOffset);
  compress(contactPoints?.accelerator, travel.throttleOffset);
  return true;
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
      // The driver loop opts in; every other caller keeps the channel off.
      suspension: input.suspension === true,
      wheelGeometry: rig.wheels?.length === 4 ? rig.wheels.map(wheel => {
        const mount = (wheel.mount || wheel.steer || wheel.spin)?.position;
        return { x: finite(mount?.x) * finite(group.scale?.x, 1),
          z: finite(mount?.z) * finite(group.scale?.z, 1), front: Boolean(wheel.steer) };
      }) : null,
      wheelRadius: rig.wheelRadius ?? VEHICLE_MOTION_DEFAULTS.wheelRadius,
      wheelbase: rig.wheelbase ?? VEHICLE_MOTION_DEFAULTS.wheelbase,
      track: rig.track ?? VEHICLE_MOTION_DEFAULTS.track,
      maxLean: rig.maxLean ?? VEHICLE_MOTION_DEFAULTS.maxLean,
      leanRate: rig.leanRate ?? VEHICLE_MOTION_DEFAULTS.leanRate,
      leanStopSpeed: rig.leanStopSpeed ?? VEHICLE_MOTION_DEFAULTS.leanStopSpeed,
    });
  }
  const motion = group.userData.motionState;
  // A preview may already have made a state at rest before the driver enters.
  // Turn on the same springs without resetting accumulated wheel rotation.
  if (input.suspension === true) motion.config.suspension = true;
  motion.update(dt, input);
  motion.apply(rig);
  return motion;
}
