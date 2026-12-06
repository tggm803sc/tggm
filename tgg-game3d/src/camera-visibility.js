// Speed-aware default chase camera. Pure math keeps the view testable without WebGL.
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function calculateChaseCameraPose({ x, z, forwardX, forwardZ, speed = 0, braking = false } = {}) {
  const px = finite(x);
  const pz = finite(z);
  const fx = finite(forwardX);
  const fz = finite(forwardZ, 1);
  const signedSpeed = finite(speed);
  const velocity = clamp(Math.abs(signedSpeed), 0, 40);
  const reversing = signedSpeed < -0.4;
  const brakeBias = braking ? 1 : 0;
  const direction = reversing ? -1 : 1;

  // At speed the camera gains road context instead of letting the coupe fill
  // the frame. Reverse travel flips the framing toward the direction of travel.
  const followDistance = 11.6 + Math.min(7, velocity * 0.18);
  const cameraHeight = 5.4 + Math.min(1.8, velocity * 0.07) + brakeBias * 0.28;
  const lookAhead = 10 + Math.min(16, velocity * 0.55) + brakeBias * 2.2;
  const lookHeight = 1.5 + Math.min(0.35, velocity * 0.015);

  return {
    camera: {
      x: px - fx * followDistance * direction,
      y: cameraHeight,
      z: pz - fz * followDistance * direction,
    },
    lookAt: {
      x: px + fx * lookAhead * direction,
      y: lookHeight,
      z: pz + fz * lookAhead * direction,
    },
    fov: 62 + Math.min(7, velocity * 0.2) + brakeBias * 1.5,
  };
}
