/**
 * Deterministic handheld camera shake (W3-38). Offsets are a pure function of
 * clip time, so scrubbing and playback produce the same movement and repeated
 * seeks never accumulate drift.
 */
import { view } from '../core/scene.js';

export const CAMERA_SHAKE_DEFAULTS = Object.freeze({ enabled: false, intensity: 0.35, frequency: 9, seed: 1 });
export const CAMERA_SHAKE_RANGES = Object.freeze({
  intensity: { min: 0, max: 1 },
  frequency: { min: 1, max: 30 },
});

function clamp(value, range) {
  return Math.min(range.max, Math.max(range.min, Number(value) || 0));
}

export function normalizeCameraShake(shake = {}) {
  return {
    enabled: Boolean(shake.enabled),
    intensity: Math.round(clamp(shake.intensity ?? CAMERA_SHAKE_DEFAULTS.intensity, CAMERA_SHAKE_RANGES.intensity) * 100) / 100,
    frequency: Math.round(clamp(shake.frequency ?? CAMERA_SHAKE_DEFAULTS.frequency, CAMERA_SHAKE_RANGES.frequency) * 10) / 10,
    seed: Number.isFinite(Number(shake.seed)) ? Number(shake.seed) : CAMERA_SHAKE_DEFAULTS.seed,
  };
}

export function cameraShakeOffset({ time = 0, intensity = 0.35, frequency = 9, seed = 1 } = {}) {
  const amount = clamp(intensity, CAMERA_SHAKE_RANGES.intensity);
  if (!amount) return { position: [0, 0, 0], target: [0, 0, 0] };
  const phase = (Number(time) || 0) * clamp(frequency, CAMERA_SHAKE_RANGES.frequency) * Math.PI * 2;
  const s = Number(seed) || 1;
  const wave = (speed, offset) => Math.sin(phase * speed + s * offset);
  return {
    position: [wave(1.7, 0.3) * amount * 0.5, wave(2.3, 1.1) * amount * 0.34, wave(1.3, 2.4) * amount * 0.5],
    target: [wave(2.9, 0.7) * amount * 0.3, wave(3.7, 1.9) * amount * 0.24, wave(2.1, 3.1) * amount * 0.3],
  };
}

let base = null;

/** Put the camera back before sampling, so the previous shake cannot stack. */
export function restoreCameraShakeBase({ camera = view.camera, controls = view.controls } = {}) {
  if (!base || !camera?.position || !controls?.target) return false;
  camera.position.fromArray(base.position);
  controls.target.fromArray(base.target);
  return true;
}

/** Capture the clean sampled pose and add one deterministic shake offset. */
export function applyCameraShake({ time = 0, shake, camera = view.camera, controls = view.controls } = {}) {
  const config = normalizeCameraShake(shake);
  if (!config.enabled || !camera?.position || !controls?.target) {
    base = null;
    return false;
  }
  base = { position: camera.position.toArray(), target: controls.target.toArray() };
  const offset = cameraShakeOffset({ ...config, time });
  camera.position.set(base.position[0] + offset.position[0], base.position[1] + offset.position[1], base.position[2] + offset.position[2]);
  controls.target.set(base.target[0] + offset.target[0], base.target[1] + offset.target[1], base.target[2] + offset.target[2]);
  camera.lookAt?.(controls.target);
  return true;
}

export function resetCameraShake() {
  base = null;
}
