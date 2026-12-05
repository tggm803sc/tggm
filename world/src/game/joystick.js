/** Shape a raw touch-stick vector with a centre deadzone and edge sprint. */
export const JOYSTICK_DEADZONE = 0.12;
export const JOYSTICK_RUN = 0.86;

export function joystickVector(value = {}, { deadzone = JOYSTICK_DEADZONE, runAt = JOYSTICK_RUN } = {}) {
  const x = Number(value.x);
  const y = Number(value.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { x: 0, z: 0, strength: 0, run: false };
  }
  const magnitude = Math.hypot(x, y);
  if (magnitude <= Math.max(0, deadzone)) {
    return { x: 0, z: 0, strength: 0, run: false };
  }
  const strength = Math.min(1, magnitude);
  const scale = strength / magnitude;
  return {
    x: x * scale,
    z: y * scale,
    strength,
    run: strength >= Math.min(1, Math.max(0, runAt)),
  };
}
