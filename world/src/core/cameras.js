/**
 * Multiple scene cameras and reusable compositions.
 *
 * Cameras are stored as plain project data (position, target, projection,
 * focal length) rather than as undeletable Three objects. Activating one
 * installs a real THREE.PerspectiveCamera or OrthographicCamera into the
 * viewport, so OrbitControls, TransformControls, raycasting and the composer
 * all render through it. Camera data is saved in projects and history.
 */
import * as THREE from 'three';
import { app, commit, emit, newId, touch } from './state.js';
import { applyCameraProjection, view, viewportAspect } from './scene.js';

const SENSOR_WIDTH_MM = 36;

export function focalLengthToFov(mm = 50) {
  const focal = THREE.MathUtils.clamp(Number(mm) || 50, 10, 300);
  return THREE.MathUtils.radToDeg(2 * Math.atan(SENSOR_WIDTH_MM / (2 * focal)));
}

export function fovToFocalLength(fov = 48) {
  const radians = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(Number(fov) || 48, 5, 120));
  return SENSOR_WIDTH_MM / (2 * Math.tan(radians / 2));
}

/** Common full-frame lenses, in the same 36 mm horizontal convention. */
export const CAMERA_LENS_PRESETS = Object.freeze([
  { id: 'ultra-wide', label: 'Ultra wide', focalLength: 14 },
  { id: 'wide', label: 'Wide', focalLength: 24 },
  { id: 'standard', label: 'Standard', focalLength: 35 },
  { id: 'normal', label: 'Normal', focalLength: 50 },
  { id: 'portrait', label: 'Portrait', focalLength: 85 },
  { id: 'telephoto', label: 'Telephoto', focalLength: 135 },
]);

/** Resolve a preset by id or millimetres; an unknown id returns null. */
export function lensPreset(value) {
  if (value == null || value === '') return null;
  const byId = CAMERA_LENS_PRESETS.find((preset) => preset.id === value);
  if (byId) return { ...byId };
  const millimetres = Number(value);
  if (!Number.isFinite(millimetres)) return null;
  return { ...CAMERA_LENS_PRESETS.reduce((best, preset) =>
    Math.abs(preset.focalLength - millimetres) < Math.abs(best.focalLength - millimetres) ? preset : best,
  ) };
}

/** Lens facts for a camera config or host panel. */
export function cameraLensReport(config) {
  if (!config) return null;
  const focalLength = Math.round(Number(config.focalLength) || fovToFocalLength(config.fov || 48));
  const preset = CAMERA_LENS_PRESETS.find((entry) => entry.focalLength === focalLength) || null;
  return {
    focalLength,
    fov: Math.round(focalLengthToFov(focalLength) * 100) / 100,
    preset: preset?.id || null,
    sensorWidthMm: SENSOR_WIDTH_MM,
  };
}

export function applyCameraLensPreset(id = app.project?.activeCameraId, value) {
  const preset = lensPreset(value);
  if (!preset) return { ok: false, message: 'Unknown lens preset.' };
  const config = ensureCameras().find((camera) => camera.id === id);
  if (!config) return { ok: false, message: 'Camera not found.' };
  const result = updateCamera(config.id, { focalLength: preset.focalLength });
  return { ...result, preset, message: `${result.config.name} set to ${preset.focalLength} mm.` };
}

export function defaultCameraConfig(overrides = {}) {
  const state = view.controls
    ? {
        position: view.camera.position.toArray(),
        target: view.controls.target.toArray(),
      }
    : { position: [3.4, 2.4, 4.6], target: [0, 1.05, 0] };
  return {
    id: newId('camera'),
    name: 'Camera',
    type: 'perspective',
    fov: 48,
    focalLength: Math.round(fovToFocalLength(48)),
    orthoSize: 6,
    zoom: 1,
    near: 0.02,
    far: 500,
    ...state,
    ...overrides,
  };
}

export function ensureCameras() {
  if (!app.project) return [];
  if (!Array.isArray(app.project.cameras) || !app.project.cameras.length) {
    const config = defaultCameraConfig({ name: 'Camera 1' });
    if (view.camera && view.controls) {
      config.position = view.camera.position.toArray();
      config.target = view.controls.target.toArray();
      config.fov = view.camera.isPerspectiveCamera ? view.camera.fov : 48;
      config.focalLength = Math.round(fovToFocalLength(config.fov));
      config.type = view.camera.isOrthographicCamera ? 'orthographic' : 'perspective';
    }
    app.project.cameras = [config];
    app.project.activeCameraId = config.id;
  }
  if (!app.project.cameras.some((camera) => camera.id === app.project.activeCameraId)) {
    app.project.activeCameraId = app.project.cameras[0].id;
  }
  return app.project.cameras;
}

export function listCameras() {
  return ensureCameras().map((camera) => ({ ...camera }));
}

export function activeCameraConfig() {
  const cameras = ensureCameras();
  return cameras.find((camera) => camera.id === app.project.activeCameraId) || cameras[0] || null;
}

function makeCamera(config) {
  let camera;
  if (config.type === 'orthographic') {
    const size = Math.max(0.1, Number(config.orthoSize) || 6);
    camera = new THREE.OrthographicCamera(
      -size / 2,
      size / 2,
      size / 2,
      -size / 2,
      config.near ?? 0.02,
      config.far ?? 500,
    );
    camera.userData.orthoSize = size;
    camera.zoom = Math.max(0.05, Number(config.zoom) || 1);
  } else {
    camera = new THREE.PerspectiveCamera(
      THREE.MathUtils.clamp(Number(config.fov) || 48, 5, 120),
      1,
      config.near ?? 0.02,
      config.far ?? 500,
    );
  }
  camera.position.fromArray(config.position || [3.4, 2.4, 4.6]);
  camera.lookAt(new THREE.Vector3().fromArray(config.target || [0, 1, 0]));
  camera.name = config.name || 'Camera';
  camera.userData.cameraId = config.id;
  return camera;
}

function installCamera(camera, target) {
  applyCameraProjection(camera, viewportAspect());
  view.camera = camera;
  if (view.controls) {
    view.controls.object = camera;
    view.controls.target.copy(target);
    view.controls.update?.();
  }
  if (view.renderPass) view.renderPass.camera = camera;
  if (view.transform) view.transform.camera = camera;
}

export function activateCamera(id, { silent = false } = {}) {
  const cameras = ensureCameras();
  const config = cameras.find((camera) => camera.id === id);
  if (!config) return { ok: false, message: 'Camera not found.' };
  const camera = makeCamera(config);
  installCamera(camera, new THREE.Vector3().fromArray(config.target || [0, 1, 0]));
  app.project.activeCameraId = config.id;
  touch('Activate camera');
  emit('cameras:changed', { cameras: listCameras(), activeId: config.id });
  if (!silent) emit('camera:activated', { camera: config });
  return { ok: true, message: `Camera “${config.name}” active.`, camera: config };
}

export function cameraFromCurrentView(name) {
  const config = defaultCameraConfig({
    name: name || `Camera ${ensureCameras().length + 1}`,
    type: view.camera.isOrthographicCamera ? 'orthographic' : 'perspective',
    position: view.camera.position.toArray(),
    target: view.controls.target.toArray(),
    fov: view.camera.isPerspectiveCamera ? view.camera.fov : 48,
    orthoSize: view.camera.userData.orthoSize || 6,
    zoom: view.camera.zoom || 1,
    near: view.camera.near,
    far: view.camera.far,
  });
  config.focalLength = Math.round(fovToFocalLength(config.fov));
  return config;
}

export function addCamera({ name, activate = true } = {}) {
  const cameras = ensureCameras();
  const config = cameraFromCurrentView(name || `Camera ${cameras.length + 1}`);
  cameras.push(config);
  if (activate) {
    activateCamera(config.id, { silent: true });
  } else {
    emit('cameras:changed', { cameras: listCameras(), activeId: app.project.activeCameraId });
  }
  commit('Add camera');
  return { ok: true, camera: config, message: `Added “${config.name}”.` };
}

export function updateCamera(id, patch = {}, { apply = true } = {}) {
  const cameras = ensureCameras();
  const config = cameras.find((camera) => camera.id === id);
  if (!config) return { ok: false, message: 'Camera not found.' };
  if (patch.name != null) config.name = String(patch.name).trim() || config.name;
  if (patch.type && ['perspective', 'orthographic'].includes(patch.type)) config.type = patch.type;
  if (patch.fov != null) {
    config.fov = THREE.MathUtils.clamp(Number(patch.fov) || 48, 5, 120);
    config.focalLength = Math.round(fovToFocalLength(config.fov));
  }
  if (patch.focalLength != null) {
    const focal = THREE.MathUtils.clamp(Number(patch.focalLength) || 50, 10, 300);
    config.focalLength = Math.round(focal);
    config.fov = focalLengthToFov(focal);
  }
  if (patch.orthoSize != null) config.orthoSize = Math.max(0.1, Number(patch.orthoSize) || 6);
  if (patch.near != null) config.near = Math.max(0.001, Number(patch.near) || 0.02);
  if (patch.far != null) config.far = Math.max(config.near + 1, Number(patch.far) || 500);
  if (apply && config.id === app.project.activeCameraId) {
    activateCamera(config.id, { silent: true });
  } else {
    emit('cameras:changed', { cameras: listCameras(), activeId: app.project.activeCameraId });
  }
  if (apply) commit('Update camera');
  else touch('Update camera');
  return { ok: true, config };
}

export function captureCameraView(id = app.project?.activeCameraId) {
  const cameras = ensureCameras();
  const config = cameras.find((camera) => camera.id === id);
  if (!config) return { ok: false, message: 'Camera not found.' };
  config.position = view.camera.position.toArray();
  config.target = view.controls.target.toArray();
  config.type = view.camera.isOrthographicCamera ? 'orthographic' : 'perspective';
  config.fov = view.camera.isPerspectiveCamera ? view.camera.fov : config.fov;
  config.focalLength = Math.round(fovToFocalLength(config.fov));
  config.orthoSize = view.camera.userData.orthoSize || config.orthoSize;
  config.zoom = view.camera.zoom || 1;
  commit('Update camera composition');
  emit('cameras:changed', { cameras: listCameras(), activeId: app.project.activeCameraId });
  return { ok: true, message: `Saved the current view into “${config.name}”.`, config };
}

export function deleteCamera(id) {
  const cameras = ensureCameras();
  if (cameras.length <= 1) return { ok: false, message: 'Keep at least one camera.' };
  const index = cameras.findIndex((camera) => camera.id === id);
  if (index < 0) return { ok: false, message: 'Camera not found.' };
  const [removed] = cameras.splice(index, 1);
  if (app.project.activeCameraId === id) {
    const next = cameras[Math.max(0, index - 1)];
    app.project.activeCameraId = next.id;
    activateCamera(next.id, { silent: true });
  } else {
    emit('cameras:changed', { cameras: listCameras(), activeId: app.project.activeCameraId });
  }
  commit('Delete camera');
  return { ok: true, message: `Deleted “${removed.name}”.` };
}

/* ------------------------------------------------------------------ *
 * Orthographic framing
 * ------------------------------------------------------------------ */

export const ORTHO_FRAME_DEFAULTS = Object.freeze({ padding: 1.12, safe: 0.9 });

/**
 * Frame height that fits a box inside an orthographic view. The box is fitted to
 * the narrower axis for the current aspect, then padded and enlarged so the
 * subject also sits inside the title-safe area of the overlay (W2-36).
 */
export function orthoFrameSize(size = {}, { aspect = 1, padding = 1.12, safe = 0.9 } = {}) {
  const ratio = Number.isFinite(Number(aspect)) && Number(aspect) > 0 ? Number(aspect) : 1;
  const width = Math.max(0, Number(size.x ?? size.width) || 0);
  const height = Math.max(0, Number(size.y ?? size.height) || 0);
  const pad = THREE.MathUtils.clamp(Number(padding) || ORTHO_FRAME_DEFAULTS.padding, 1, 2);
  const safeArea = THREE.MathUtils.clamp(Number(safe) || ORTHO_FRAME_DEFAULTS.safe, 0.5, 1);
  const needed = Math.max(height, width / ratio, 0.1);
  return Math.round(((needed * pad) / safeArea) * 1000) / 1000;
}

/** Turn the active camera into an orthographic camera framed on `object`. */
export function frameOrthoCamera(id = app.project?.activeCameraId, object = app.selection?.[0]) {
  const config = ensureCameras().find((camera) => camera.id === id);
  if (!config) return { ok: false, message: 'Camera not found.' };
  if (!object) return { ok: false, message: 'Select an object to frame first.' };
  const box = new THREE.Box3().setFromObject(object);
  if (!Number.isFinite(box.min.x)) return { ok: false, message: 'That object has no measurable bounds.' };
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.length() * 0.5, 0.25);
  const direction = view.camera
    ? view.camera.position.clone().sub(view.controls?.target || center)
    : new THREE.Vector3(0.6, 0.4, 0.7);
  if (!Number.isFinite(direction.x) || direction.lengthSq() < 1e-6) direction.set(0.6, 0.4, 0.7);
  direction.normalize();
  config.type = 'orthographic';
  config.orthoSize = orthoFrameSize(size, { aspect: viewportAspect() });
  config.zoom = 1;
  config.target = center.toArray();
  config.position = center.clone().add(direction.multiplyScalar(Math.max(radius * 2, 2))).toArray();
  activateCamera(config.id, { silent: true });
  commit('Frame orthographic camera');
  return {
    ok: true,
    config,
    orthoSize: config.orthoSize,
    message: `Framed “${config.name}” at ${config.orthoSize.toFixed(1)} m.`,
  };
}

export function serializeCameras() {
  ensureCameras();
  return {
    cameras: app.project.cameras.map((camera) => ({ ...camera })),
    activeCameraId: app.project.activeCameraId,
  };
}

export function restoreCameras(cameras, activeCameraId, { preserveView = false } = {}) {
  if (!app.project) return;
  if (Array.isArray(cameras) && cameras.length) {
    app.project.cameras = cameras.map((camera) => ({ ...camera }));
    app.project.activeCameraId = cameras.some((camera) => camera.id === activeCameraId)
      ? activeCameraId
      : cameras[0].id;
  } else {
    app.project.cameras = [];
    ensureCameras();
  }
  if (!preserveView || view.camera?.userData?.cameraId !== app.project.activeCameraId) {
    activateCamera(app.project.activeCameraId, { silent: true });
  } else {
    emit('cameras:changed', { cameras: listCameras(), activeId: app.project.activeCameraId });
  }
}
