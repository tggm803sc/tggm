/**
 * Stable visual stride state for the local skinned player. Input still goes
 * through the existing capsule solver. No gait decision changes movement.
 */
const finite = value => Number.isFinite(value) ? value : 0;
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
export const INITIAL_FOOT_STRIDE = Object.freeze({ role:'idle', quiet:0, direction:1, rate:1 });

/** Signed ground travel, not a camera angle change or a collision correction. */
export function longitudinalTravel(before, after, heading) {
  if (![before?.x,before?.z,after?.x,after?.z,heading].every(Number.isFinite)) return 0;
  return (after.x-before.x)*Math.sin(heading)+(after.z-before.z)*Math.cos(heading);
}

/** A tiny stop delay damps collision jitter; speed and direction drive the
 * clip phase without restarting the same animation when W becomes S. */
export function footStride(previous = INITIAL_FOOT_STRIDE, { speed, along, dt } = {}) {
  speed=Math.max(0,finite(speed));
  const quiet = speed < 0.16 ? Math.min(0.14,previous.quiet+clamp(finite(dt),0,0.10)) : 0;
  const priorMoving = previous.role === 'walk' || previous.role === 'jog';
  const moving = priorMoving ? quiet < 0.14 : speed > 0.28;
  if (!moving) return { ...INITIAL_FOOT_STRIDE, quiet };
  // Only select the run loop when moving forward. Walking backwards keeps
  // the authored walk but plays its phase in reverse at a bounded rate.
  let direction=previous.direction;
  if (Math.abs(finite(along)) > 0.004) direction=along<0 ? -1 : 1;
  const role = direction > 0 && speed > (previous.role === 'jog' ? 4.65 : 5.2) ? 'jog' : 'walk';
  const reference = role === 'jog' ? 5.8 : 3.5;
  const rate=clamp(speed/reference,0.32,1.24)*direction;
  return {role,quiet,direction,rate};
}
