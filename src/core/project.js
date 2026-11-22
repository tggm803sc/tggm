/**
 * Project model and persistence.
 *
 * The scene graph is the source of truth; this module snapshots it into a
 * portable JSON document. Characters are stored as parameters + pose, not as
 * baked meshes, which keeps files small and everything re-editable.
 */
import * as THREE from 'three';
import {
  app,
  bytesToBase64,
  disposeObject,
  emit,
  newId,
  registerObject,
  resetSelectionHistory,
  setSelection,
  unregisterObject,
} from './state.js';
import { storage } from './storage.js';
import { verifyIntegrity } from '../integrations/integrity.js';
import { view, decodeRawGeometry, getCameraState, setCameraState } from './scene.js';
import { ensureCameras, restoreCameras, serializeCameras } from './cameras.js';
import { makeGeometry } from '../create/primitives.js';
import { describeMaterial, makeMaterial } from '../create/materials.js';
import { ensureRectAreaLightSupport, setSpotCookie } from '../create/lights.js';
import { applyShadowSettings, shadowSettings } from '../create/shadow-settings.js';
import { buildShaderMaterial } from '../vfx/shader-graph.js';
import { createShaderMaterial } from '../vfx/shaders.js';
import { createVfx } from '../vfx/particles.js';
import { createCharacter } from '../character/humanoid.js';
import { applyEnvironment, serializeEnvironment } from '../vfx/environment.js';
import { ensureProjectClips, player, syncClip } from '../anim/timeline.js';
import { PROJECT_FORMAT, PROJECT_VERSION } from './contracts.js';
import { readWithBackup, writeWithBackup, AUTOSAVE_BACKUP_KEY } from './autosave-backup.js';
import { loadRecentProjects, recordRecentProject } from './recent-projects.js';
import { validateProjectName } from './project-name.js';
import { diffSummaryText, summarizeSnapshotDiff } from './snapshot-diff.js';
import { createProjectProvenance, normaliseProjectProvenance } from './project-provenance.js';
import { autosaveDelayMs } from './autosave-settings.js';

const STORAGE_KEY = 'tggcu:autosave:v1';

function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export function emptyFilm() {
  return {
    title: 'Untitled Film',
    logline: '',
    shots: [],
    fps: 30,
    aspect: '16:9',
    createdAt: Date.now(),
  };
}

export function createProjectModel(name = 'Untitled Universe') {
  return {
    id: newId('project'),
    name,
    created: Date.now(),
    modified: Date.now(),
    dirty: false,
    film: emptyFilm(),
    env: serializeEnvironment(),
    clips: [],
    activeClipId: null,
    cameras: [],
    activeCameraId: null,
    game: {},
    assetRefs: [],
    provenance: createProjectProvenance({
      source: 'studio',
      studioVersion: app.version,
      projectName: name,
    }),
  };
}

export function newProject({ name = 'Untitled Universe', environment = 'studio', demo = false, keepCamera = false } = {}) {
  clearWorld();
  app.project = createProjectModel(name);
  app.clips = app.project.clips;
  app.activeClipId = null;
  player.playing = false;
  player.clip = null;
  player.time = 0;
  applyEnvironment({ preset: environment }, { silent: true });
  app.project.env = serializeEnvironment();
  app.project.name = name;
  if (!keepCamera) {
    setCameraState({ position: [3.4, 2.4, 4.6], target: [0, 1.05, 0] }, true);
  }
  app.project.cameras = [];
  app.project.activeCameraId = null;
  ensureCameras();
  initHistory();
  emit('project:new', { project: app.project });
  if (demo) {
    import('../demo.js')
      .then(({ buildDemoScene }) => {
        buildDemoScene();
        initHistory();
        emit('project:demo', {});
      })
      .catch((err) => console.error('[TGG] demo build failed', err));
  }
  return app.project;
}

export function clearWorld() {
  setSelection([]);
  resetSelectionHistory();
  if (view.transform) view.transform.detach();
  [...view.world.children].forEach((child) => {
    view.world.remove(child);
    unregisterObject(child);
    if (child.userData?.id) app.characters.delete(child.userData.id);
    disposeObject(child);
  });
  app.registry.clear();
  app.characters.clear();
  app.scan = { shots: [], result: null };
}

export function ensureObjectIds(root) {
  if (!root.userData.id) root.userData.id = newId('node');
  root.children?.forEach(ensureObjectIds);
  return root;
}

/* ------------------------------------------------------------------ *
 * Serialization
 * ------------------------------------------------------------------ */

function encodeAttribute(attr, itemSize = 3) {
  const array = attr.array;
  const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  return { data: bytesToBase64(bytes), itemSize };
}

function encodeGeometry(geometry) {
  if (!geometry?.attributes?.position) return null;
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const out = {
    pos: encodeAttribute(geometry.attributes.position).data,
    nor: geometry.attributes.normal ? encodeAttribute(geometry.attributes.normal).data : null,
    uv: geometry.attributes.uv ? encodeAttribute(geometry.attributes.uv).data : null,
    col: geometry.attributes.color ? encodeAttribute(geometry.attributes.color).data : null,
    idx: geometry.index ? bytesToBase64(new Uint8Array(geometry.index.array.buffer, geometry.index.array.byteOffset, geometry.index.array.byteLength)) : null,
    idxType: geometry.index?.array instanceof Uint16Array ? 'u16' : 'u32',
  };
  return out;
}

function serializeGeometry(mesh) {
  const desc = mesh.userData?.geo;
  if (desc && desc.kind && desc.kind !== 'raw' && desc.kind !== 'scan') {
    return { kind: desc.kind, params: desc.params };
  }
  // A distance LOD may be displaying reduced geometry; the project always
  // stores the authoritative full-resolution mesh.
  const raw = encodeGeometry(mesh.userData?.terrainLod?.base || mesh.geometry);
  return raw ? { kind: 'raw', data: raw } : null;
}

function serializeMaterial(material) {
  if (!material) return null;
  if (Array.isArray(material)) return { array: material.map(serializeMaterial) };
  return describeMaterial(material);
}

function serializeLight(light) {
  return {
    kind: light.type,
    color: `#${light.color?.getHexString?.() || 'ffffff'}`,
    groundColor: light.isHemisphereLight ? `#${light.groundColor?.getHexString?.() || '1a1410'}` : undefined,
    intensity: light.intensity,
    distance: light.distance,
    decay: light.decay,
    angle: light.angle,
    penumbra: light.penumbra,
    width: light.isRectAreaLight ? light.width : undefined,
    height: light.isRectAreaLight ? light.height : undefined,
    castShadow: !!light.castShadow,
    shadow: light.shadow ? shadowSettings(light) : undefined,
    cookie:
      light.isSpotLight && light.map?.userData?.dataUrl
        ? { dataUrl: light.map.userData.dataUrl, name: light.userData?.cookie?.name || 'Spot cookie' }
        : undefined,
  };
}

function serializeNode(node) {
  const id = node.userData?.id || (node.userData.id = newId('node'));
  const base = {
    id,
    name: node.name,
    visible: node.visible,
    shadow: node.castShadow,
    transform: {
      p: node.position.toArray(),
      q: node.quaternion.toArray(),
      s: node.scale.toArray(),
    },
    meta: {
      prop: node.userData?.prop || undefined,
      gameTag: node.userData?.gameTag || undefined,
      collectibleType: node.userData?.collectibleType || undefined,
      type: node.userData?.type || undefined,
      scan: node.userData?.scan || undefined,
      terrain: node.userData?.terrain || undefined,
      collection: node.userData?.collection || undefined,
    },
  };

  const char = node.userData?.characterInstance || app.characters.get(id);
  if (char) {
    return {
      ...base,
      type: 'character',
      params: clonePlain({ ...char.params, expression: { ...char.expression } }),
      pose: char.capturePose(),
      rig: char.getRigDescriptor?.(),
    };
  }

  if (node.isPoints && node.userData?.vfx) {
    return {
      ...base,
      type: 'vfx',
      preset: node.userData.vfx.preset,
      params: clonePlain(node.userData.vfx.params || {}),
      scale: node.scale.x,
    };
  }

  if (node.isLight) {
    return { ...base, type: 'light', light: serializeLight(node) };
  }

  if (node.isMesh) {
    return {
      ...base,
      type: 'mesh',
      geometry: serializeGeometry(node),
      material: serializeMaterial(node.material),
      children: node.children?.length ? node.children.map(serializeNode) : undefined,
    };
  }

  if (node.isGroup || node.type === 'Group') {
    return {
      ...base,
      type: 'group',
      children: node.children?.filter((c) => !c.userData?.helper).map(serializeNode),
    };
  }

  return null;
}

export function serializeWorld() {
  ensureProjectClips();
  const objects = view.world.children
    .filter((child) => !child.userData?.helper)
    .map(serializeNode)
    .filter(Boolean);
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    savedAt: Date.now(),
    name: app.project?.name || 'Untitled',
    created: app.project?.created || Date.now(),
    objects,
    clips: clonePlain(app.project?.clips || []),
    activeClipId: app.project?.activeClipId || null,
    film: clonePlain(app.project?.film || emptyFilm()),
    env: clonePlain(app.project?.env || serializeEnvironment()),
    camera: getCameraState(),
    game: clonePlain(app.project?.game || {}),
    assetRefs: clonePlain(app.project?.assetRefs || []),
    provenance:
      normaliseProjectProvenance(app.project?.provenance) ||
      createProjectProvenance({
        source: 'studio',
        studioVersion: app.version,
        projectName: app.project?.name || 'Untitled',
        createdAt: app.project?.created,
      }),
    ...serializeCameras(),
  };
}

/* ------------------------------------------------------------------ *
 * Instantiation
 * ------------------------------------------------------------------ */

function materialFromData(data) {
  if (!data) return makeMaterial({});
  if (data.array) return data.array.map(materialFromData);
  if (data.kind === 'shader') {
    return createShaderMaterial(data.preset, { color: data.color, opacity: data.opacity });
  }
  if (data.kind === 'shader-graph') {
    const material = buildShaderMaterial(data.graph, {
      transparent: data.transparent ?? true,
      side: data.side,
      blending: data.blending,
    });
    if (!material) {
      // A missing or invalid graph must not break the project: fall back to a
      // plain PBR material and keep the object usable.
      console.warn('[TGG] Shader graph could not be rebuilt; using a standard material.', data.name);
      return makeMaterial({ name: data.name || 'Recovered material' });
    }
    material.name = data.name || material.name;
    if (typeof data.depthWrite === 'boolean') material.depthWrite = data.depthWrite;
    return material;
  }
  return makeMaterial(data);
}

function applyTransform(node, transform) {
  if (!transform) return;
  node.position.fromArray(transform.p || [0, 0, 0]);
  node.quaternion.fromArray(transform.q || [0, 0, 0, 1]);
  node.scale.fromArray(transform.s || [1, 1, 1]);
}

export function instantiateNode(data) {
  if (!data) return null;
  let node = null;
  if (data.type === 'character') {
    const char = createCharacter({ ...data.params, id: data.id });
    char.applyPose(data.pose);
    char.setExpression(data.params?.expression || {});
    node = char.group;
  } else if (data.type === 'vfx') {
    const points = createVfx(data.preset, data.params || {});
    points.userData.id = data.id;
    node = points;
  } else if (data.type === 'light') {
    const l = data.light || {};
    let light;
    if (l.kind === 'DirectionalLight') light = new THREE.DirectionalLight(l.color, l.intensity ?? 1);
    else if (l.kind === 'SpotLight') {
      light = new THREE.SpotLight(l.color, l.intensity ?? 1, l.distance ?? 0, l.angle ?? 0.5, l.penumbra ?? 0.2);
    } else if (l.kind === 'AmbientLight') light = new THREE.AmbientLight(l.color, l.intensity ?? 1);
    else if (l.kind === 'HemisphereLight') {
      light = new THREE.HemisphereLight(l.color, l.groundColor || '#1a1410', l.intensity ?? 1);
    } else if (l.kind === 'RectAreaLight') {
      ensureRectAreaLightSupport();
      light = new THREE.RectAreaLight(l.color, l.intensity ?? 1, l.width ?? 1, l.height ?? 1);
    } else light = new THREE.PointLight(l.color, l.intensity ?? 1, l.distance ?? 0, l.decay ?? 2);
    light.castShadow = !!l.castShadow;
    if (l.shadow && light.shadow) applyShadowSettings(light, l.shadow);
    if (l.cookie?.dataUrl && light.isSpotLight) setSpotCookie(light, l.cookie.dataUrl, { name: l.cookie.name });
    node = light;
  } else if (data.type === 'mesh') {
    const geometry =
      data.geometry?.kind === 'raw'
        ? decodeRawGeometry(data.geometry.data)
        : data.geometry
          ? makeGeometry(data.geometry.kind, data.geometry.params)
          : new THREE.BoxGeometry(1, 1, 1);
    const material = materialFromData(data.material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = data.shadow !== false;
    mesh.receiveShadow = true;
    if (geometry.attributes.color && !Array.isArray(material)) material.vertexColors = true;
    node = mesh;
    (data.children || []).forEach((childData) => {
      const child = instantiateNode(childData);
      if (child) mesh.add(child);
    });
  } else if (data.type === 'group') {
    node = new THREE.Group();
    (data.children || []).forEach((childData) => {
      const child = instantiateNode(childData);
      if (child) node.add(child);
    });
  }

  if (!node) return null;
  node.name = data.name || node.name;
  node.userData.id = data.id || node.userData.id || newId('node');
  if (data.visible === false) node.visible = false;
  if (data.meta?.prop) node.userData.prop = data.meta.prop;
  if (data.meta?.gameTag) node.userData.gameTag = data.meta.gameTag;
  if (data.meta?.collectibleType) node.userData.collectibleType = data.meta.collectibleType;
  if (data.meta?.type) node.userData.type = data.meta.type;
  if (data.meta?.scan) node.userData.scan = data.meta.scan;
  if (data.meta?.terrain) node.userData.terrain = clonePlain(data.meta.terrain);
  if (data.meta?.collection) node.userData.collection = true;
  if (data.type === 'vfx' && data.scale) node.scale.setScalar(data.scale);
  applyTransform(node, data.transform);
  return node;
}

export function serializeObjectForLibrary(object) {
  return serializeNode(object);
}

function freshNodeData(data) {
  if (!data || typeof data !== 'object') return data;
  const copy = { ...data, id: newId('node') };
  if (Array.isArray(data.children)) copy.children = data.children.map(freshNodeData);
  return copy;
}

export function insertSerialized(data, { offset = new THREE.Vector3(0.6, 0, 0), select = true } = {}) {
  const node = instantiateNode(freshNodeData(data));
  if (!node) return null;
  node.position.add(offset);
  view.world.add(node);
  registerObject(node);
  const char = node.userData?.characterInstance;
  if (char) app.characters.set(char.id, char);
  if (select) setSelection([node]);
  app.hooks.snapshot?.('Insert asset');
  emit('project:changed', { label: 'Insert asset' });
  return node;
}

export function projectFormatError(data) {
  if (!data || data.format !== PROJECT_FORMAT) {
    return 'That file is not a TGG Creative Universe project.';
  }
  const version = Number(data.version ?? PROJECT_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    return `Unsupported project format version "${data.version}".`;
  }
  if (version > PROJECT_VERSION) {
    return `This project uses format version ${version}; this studio supports version ${PROJECT_VERSION}.`;
  }
  return null;
}

export function applyWorld(data, { preserveCamera = false, silent = false } = {}) {
  const formatError = projectFormatError(data);
  if (formatError) throw new Error(formatError);
  emit('project:restoring', { name: data.name });
  player.playing = false;
  clearWorld();
  app.project = {
    id: newId('project'),
    name: data.name || 'Recovered Project',
    created: data.created || Date.now(),
    modified: Date.now(),
    dirty: false,
    film: clonePlain(data.film || emptyFilm()),
    env: clonePlain(data.env || { preset: 'studio' }),
    clips: clonePlain(data.clips || []),
    activeClipId: data.activeClipId || data.clips?.[0]?.id || null,
    cameras: clonePlain(data.cameras || []),
    activeCameraId: data.activeCameraId || null,
    game: clonePlain(data.game || {}),
    assetRefs: clonePlain(data.assetRefs || []),
    provenance:
      normaliseProjectProvenance(data.provenance) ||
      createProjectProvenance({
        source: 'imported',
        studioVersion: '',
        projectName: data.name || 'Recovered Project',
        createdAt: data.created,
      }),
  };
  app.clips = app.project.clips;
  app.activeClipId = app.project.activeClipId;
  applyEnvironment(data.env || { preset: 'studio' }, { silent: true });
  (data.objects || []).forEach((nodeData) => {
    const node = instantiateNode(nodeData);
    if (!node) return;
    view.world.add(node);
    registerObject(node);
    const char = node.userData?.characterInstance;
    if (char) app.characters.set(char.id, char);
  });
  if (data.cameras?.length) {
    restoreCameras(data.cameras, data.activeCameraId, { preserveView: preserveCamera });
  } else {
    if (data.camera) setCameraState(data.camera, true);
    app.project.cameras = [];
    app.project.activeCameraId = null;
    ensureCameras();
    if (!preserveCamera) {
      view.camera.position.fromArray(data.camera?.position || [3.4, 2.4, 4.6]);
      view.controls.target.fromArray(data.camera?.target || [0, 1.05, 0]);
    }
  }
  ensureProjectClips();
  syncClip();
  if (player.clip) {
    app.hooks.applyTimelineFrame?.(0);
    player.time = 0;
  }
  setSelection([]);
  emit('project:loaded', { name: app.project.name });
  emit('timeline:changed');
  if (!silent) initHistory();
}

/* ------------------------------------------------------------------ *
 * History
 * ------------------------------------------------------------------ */

export function initHistory() {
  app.history.past = [];
  app.history.future = [];
  app.history.current = serializeWorld();
  app.history.restoring = false;
  if (app.project) app.project.dirty = false;
  emit('history:changed', { label: 'init' });
}

export function snapshot(label = 'change') {
  if (app.history.restoring) return;
  const data = serializeWorld();
  if (app.history.current) {
    app.history.past.push(app.history.current);
    if (app.history.past.length > app.history.limit) app.history.past.shift();
  }
  app.history.future.length = 0;
  app.history.current = data;
  if (app.project) app.project.dirty = true;
  scheduleAutosave();
  emit('history:changed', { label });
}

function travel(direction) {
  const done = direction === 'undo';
  const from = done ? app.history.past : app.history.future;
  const to = done ? app.history.future : app.history.past;
  if (!from.length) return { ok: false, message: done ? 'Nothing to undo.' : 'Nothing to redo.' };
  app.history.restoring = true;
  to.push(serializeWorld());
  const data = from.pop();
  const diff = summarizeSnapshotDiff(app.history.current, data);
  try {
    applyWorld(data, { preserveCamera: true, silent: true });
    app.history.current = data;
  } catch (err) {
    from.push(data);
    to.pop();
    return { ok: false, message: `Could not ${direction}: ${err.message}` };
  } finally {
    app.history.restoring = false;
  }
  emit('history:changed', { label: done ? 'Undo' : 'Redo' });
  scheduleAutosave();
  return { ok: true, message: done ? 'Undo' : 'Redo', diff, diffText: diffSummaryText(diff) };
}

export function undo() {
  return travel('undo');
}

export function redo() {
  return travel('redo');
}

/* ------------------------------------------------------------------ *
 * Autosave
 * ------------------------------------------------------------------ */

let autosaveTimer = null;

export function scheduleAutosave() {
  if (!app.settings.autosave) return;
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    autosaveNow();
  }, autosaveDelayMs(app.settings.autosaveInterval));
}

function writeAutosave(mode) {
  const data = serializeWorld();
  if (!writeWithBackup(storage, STORAGE_KEY, data)) throw new Error('Device storage is unavailable or full.');
  if (app.project) app.project.dirty = false;
  emit('project:saved', { at: Date.now(), mode });
  return data;
}

export function autosaveNow() {
  try {
    writeAutosave('auto');
  } catch (err) {
    console.warn('[TGG] autosave skipped', err);
    emit('project:autosave-failed', { error: String(err) });
  }
}

export function loadAutosave() {
  return readWithBackup(storage, STORAGE_KEY).data;
}

export function loadAutosaveBackup() {
  return storage.readJSON(AUTOSAVE_BACKUP_KEY, null);
}

export function restoreAutosaveBackup() {
  const backup = loadAutosaveBackup();
  if (!backup) return { ok: false, message: 'There is no previous autosave to restore.' };
  try {
    applyWorld(backup, { preserveCamera: false });
    return { ok: true, message: `Restored the previous autosave “${backup.name || 'Untitled'}”.` };
  } catch (err) {
    return { ok: false, message: err.message };
  }
}

export function saveLocal() {
  try {
    writeAutosave('manual');
    recordRecentProject({ name: app.project?.name || 'Untitled', mode: 'save', objects: view.world.children.length });
    return { ok: true, message: 'Project saved on this device.' };
  } catch (err) {
    return { ok: false, message: `Save failed: ${err.message}` };
  }
}

export function loadLocal() {
  const data = loadAutosave();
  if (!data) return { ok: false, message: 'No saved project on this device.' };
  try {
    applyWorld(data, { preserveCamera: false });
    return { ok: true, message: `Loaded "${data.name}".` };
  } catch (err) {
    return { ok: false, message: err.message };
  }
}

export function exportProjectJSON() {
  return JSON.stringify(serializeWorld(), null, 2);
}

export async function importProjectJSON(text) {
  const data = typeof text === 'string' ? JSON.parse(text) : text;
  const integrity = await verifyIntegrity(data);
  if (!integrity.ok) return { ok: false, code: integrity.code, message: integrity.message };
  applyWorld(data, { preserveCamera: false });
  scheduleAutosave();
  return { ok: true, message: `Loaded "${data.name}"` };
}

export function setProjectName(value) {
  if (!app.project) return { ok: false, name: '', error: 'There is no project to rename.' };
  const result = validateProjectName(value, {
    existingNames: loadRecentProjects().map((entry) => entry.name),
  });
  if (!result.ok) return result;
  app.project.name = result.name;
  app.project.dirty = true;
  scheduleAutosave();
  emit('project:renamed', { name: result.name });
  return result;
}
