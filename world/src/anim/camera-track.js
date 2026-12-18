/**
 * Camera animation tracks (W3-37).
 *
 * Two array-valued channels cover a shot: `camera:position` moves the editor
 * camera and `camera:target` moves its orbit target. They use the normal
 * timeline keyframe format, so easing, copying and seeking work unchanged.
 */
import { view } from '../core/scene.js';
import { upsertTrackKey } from './track-key.js';

export const CAMERA_TRACK_PATHS = Object.freeze({
  position: 'camera:position',
  target: 'camera:target',
});

export function isCameraTrackPath(path) {
  return Object.values(CAMERA_TRACK_PATHS).includes(path);
}

export function applyCameraTrackValue(path, value, { camera = view.camera, controls = view.controls } = {}) {
  if (!Array.isArray(value) || value.length !== 3 || value.some((entry) => !Number.isFinite(Number(entry)))) return false;
  const point = value.map(Number);
  if (path === CAMERA_TRACK_PATHS.position && camera?.position) camera.position.fromArray(point);
  else if (path === CAMERA_TRACK_PATHS.target && controls?.target) {
    controls.target.fromArray(point);
    camera?.lookAt?.(controls.target);
  } else return false;
  return true;
}

export function cameraTrackValue(which, { camera = view.camera, controls = view.controls } = {}) {
  const source = which === 'position' ? camera?.position : controls?.target;
  return source ? [Number(source.x.toFixed(3)), Number(source.y.toFixed(3)), Number(source.z.toFixed(3))] : null;
}

export function upsertCameraTrackKey(tracks, { which, value, time, remove = false } = {}) {
  const path = CAMERA_TRACK_PATHS[which];
  if (!path) return { ok: false, message: 'Choose a camera position or target.' };
  return upsertTrackKey(tracks, {
    targetId: 'camera',
    path,
    value,
    time,
    remove,
    normalize: (entry) => {
      const point = Array.isArray(entry) ? entry.map(Number) : null;
      return point?.length === 3 && point.every(Number.isFinite) ? point : null;
    },
    label: `camera ${which}`,
    noun: 'camera key',
    invalidMessage: 'Camera keys need three finite numbers.',
  });
}
