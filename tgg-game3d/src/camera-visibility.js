// Speed-aware default chase camera. Pure math keeps the view testable without WebGL.
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function calculateChaseCameraPose({ x, z, forwardX, forwardZ, speed = 0 } = {}) {
  const px = finite(x);
  const pz = finite(z);
  const fx = finite(forwardX);
  const fz = finite(forwardZ, 1);
  const velocity = clamp(Math.abs(finite(speed)), 0, 40);

  // At speed the camera gains road context instead of letting the coupe fill
  // the frame. The caps prevent an extreme zoom-out on unusual physics values.
  const followDistance = 11.6 + Math.min(7, velocity * 0.18);
  const cameraHeight = 5.4 + Math.min(1.8, velocity * 0.07);
  const lookAhead = 10 + Math.min(16, velocity * 0.55);
  const lookHeight = 1.5 + Math.min(0.35, velocity * 0.015);

  return {
    camera: {
      x: px - fx * followDistance,
      y: cameraHeight,
      z: pz - fz * followDistance,
    },
    lookAt: {
      x: px + fx * lookAhead,
      y: lookHeight,
      z: pz + fz * lookAhead,
    },
    fov: 62 + Math.min(7, velocity * 0.2),
  };
}
