/**
 * Reusable driver states for the cargo van.
 *
 * This is a presentation state machine, not an authored clip graph. The
 * licensed rig has a generated seated pose but no driving clips, so each state
 * describes the body/limb emphasis the procedural driving layer should blend
 * toward. Steering contact is still solved after this layer, which is why a
 * state change can never pull the hands off the rim.
 *
 * The vehicle simulation has forward, reverse, coasting and braking, but no
 * selectable gearbox. `direction` is therefore D/N/R derived from actual motion,
 * not a gear the player can shift into.
 */

export const DRIVER_STATES = Object.freeze({
  OFF: 'off',
  ENTERING: 'entering',
  EXITING: 'exiting',
  SEATED_IDLE: 'seated-idle',
  STARTING: 'starting',
  ACCELERATING: 'accelerating',
  CRUISING: 'cruising',
  BRAKING: 'braking',
  STOPPING: 'stopping',
  REVERSING: 'reversing',
  STEERING_LEFT: 'steering-left',
  STEERING_RIGHT: 'steering-right',
  MIRROR_CHECK: 'mirror-check',
});

export const DRIVER_STATE_LABELS = Object.freeze({
  off: 'On foot',
  entering: 'Entering',
  exiting: 'Exiting',
  'seated-idle': 'Seated idle',
  starting: 'Starting',
  accelerating: 'Accelerating',
  cruising: 'Cruising',
  braking: 'Braking',
  stopping: 'Stopping',
  reversing: 'Reversing',
  'steering-left': 'Steering left',
  'steering-right': 'Steering right',
  'mirror-check': 'Mirror check',
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const approach = (current, target, rate, delta) =>
  current + (target - current) * (1 - Math.exp(-Math.max(0, rate) * Math.max(0, delta)));

/** Drive direction shown by the cluster; not a selectable gearbox. */
export function driveDirection({ speed = 0, throttle = 0 } = {}) {
  const velocity = Number(speed) || 0;
  if (velocity < -0.15 || (Number(throttle) < -0.05 && velocity < 0.3)) return 'R';
  if (velocity > 0.15 || Number(throttle) > 0.05) return 'D';
  return 'N';
}

export function createDriverStateMachine({ mirrorInterval = 7, mirrorDuration = 1.15 } = {}) {
  let current = DRIVER_STATES.OFF;
  let time = 0;
  let timeInState = 0;
  let mirrorCooldown = 4.2;
  let mirrorTimer = 0;
  let mirrorSide = 1;
  let lastSpeed = 0;
  let acceleration = 0;
  const weights = { throttle: 0, brake: 0, steer: 0, mirror: 0 };
  const last = {
    state: current,
    label: DRIVER_STATE_LABELS[current],
    time: 0,
    timeInState: 0,
    transition: 1,
    weights,
    mirrorSide: 1,
    lookYaw: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    acceleration: 0,
    direction: 'N',
    seated: false,
  };

  function update({
    seated = false,
    entering = false,
    exiting = false,
    speed = 0,
    throttle = 0,
    brake = 0,
    steer = 0,
    delta = 1 / 60,
  } = {}) {
    const dt = clamp(Number(delta) || 0, 0, 0.1);
    const velocity = Number(speed) || 0;
    const throttleAmount = clamp(Number(throttle) || 0, -1, 1);
    const brakeAmount = clamp(Number(brake) || 0, 0, 1);
    const steerAmount = clamp(Number(steer) || 0, -1, 1);
    time += dt;
    timeInState += dt;

    const rawAcceleration = (velocity - lastSpeed) / Math.max(dt, 1 / 120);
    lastSpeed = velocity;
    acceleration = approach(acceleration, clamp(rawAcceleration, -30, 15), 7, dt);

    // Mirror checks only happen while actually moving; entering and exiting
    // own the whole body and must not be interrupted by a glance.
    if (seated && !entering && !exiting && Math.abs(velocity) > 1.5) {
      if (mirrorTimer > 0) {
        mirrorTimer = Math.max(0, mirrorTimer - dt);
        if (mirrorTimer === 0) mirrorCooldown = mirrorInterval;
      } else {
        mirrorCooldown -= dt;
        if (mirrorCooldown <= 0) {
          mirrorTimer = mirrorDuration;
          mirrorSide *= -1;
          mirrorCooldown = mirrorInterval;
        }
      }
    } else {
      mirrorTimer = 0;
    }

    const driving = seated && !entering && !exiting;
    weights.throttle = approach(weights.throttle, driving ? Math.max(0, throttleAmount) : 0, 7, dt);
    weights.brake = approach(weights.brake, driving ? brakeAmount : 0, 10, dt);
    weights.steer = approach(weights.steer, driving ? steerAmount : 0, 12, dt);
    weights.mirror = approach(weights.mirror, driving && mirrorTimer > 0 ? 1 : 0, 7, dt);

    let next = DRIVER_STATES.OFF;
    if (seated) {
      if (entering) next = DRIVER_STATES.ENTERING;
      else if (exiting) next = DRIVER_STATES.EXITING;
      else if (brakeAmount > 0.05) next = Math.abs(velocity) < 1.2 ? DRIVER_STATES.STOPPING : DRIVER_STATES.BRAKING;
      else if (velocity < -0.15 || (throttleAmount < -0.05 && velocity < 0.3)) next = DRIVER_STATES.REVERSING;
      else if (steerAmount > 0.14) next = DRIVER_STATES.STEERING_LEFT;
      else if (steerAmount < -0.14) next = DRIVER_STATES.STEERING_RIGHT;
      else if (mirrorTimer > 0) next = DRIVER_STATES.MIRROR_CHECK;
      else if (throttleAmount > 0.05) next = Math.abs(velocity) < 0.8 ? DRIVER_STATES.STARTING : DRIVER_STATES.ACCELERATING;
      else if (Math.abs(velocity) > 1) next = DRIVER_STATES.CRUISING;
      else next = DRIVER_STATES.SEATED_IDLE;
    }
    if (next !== current) {
      current = next;
      timeInState = 0;
    }

    last.state = current;
    last.label = DRIVER_STATE_LABELS[current];
    last.time = Number(time.toFixed(3));
    last.timeInState = Number(timeInState.toFixed(3));
    last.transition = Number(Math.min(1, timeInState / 0.28).toFixed(2));
    last.mirrorSide = mirrorSide;
    last.lookYaw = weights.mirror * mirrorSide * 0.52;
    last.bodyPitch = clamp(-acceleration * 0.006, -0.06, 0.085);
    last.bodyRoll = -steerAmount * 0.03;
    last.acceleration = Number(acceleration.toFixed(2));
    last.direction = driveDirection({ speed: velocity, throttle: throttleAmount });
    last.seated = !!seated;
    return last;
  }

  function reset() {
    current = DRIVER_STATES.OFF;
    time = 0;
    timeInState = 0;
    mirrorCooldown = 4.2;
    mirrorTimer = 0;
    mirrorSide = 1;
    lastSpeed = 0;
    acceleration = 0;
    weights.throttle = 0;
    weights.brake = 0;
    weights.steer = 0;
    weights.mirror = 0;
    last.state = current;
    last.label = DRIVER_STATE_LABELS[current];
    last.time = 0;
    last.timeInState = 0;
    last.transition = 1;
    last.mirrorSide = 1;
    last.lookYaw = 0;
    last.bodyPitch = 0;
    last.bodyRoll = 0;
    last.acceleration = 0;
    last.direction = 'N';
    last.seated = false;
  }

  return { update, reset, get last() { return last; } };
}
