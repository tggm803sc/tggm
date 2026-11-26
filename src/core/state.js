/**
 * TGG Creative Universe — shared application state and event bus.
 * Everything is a plain module singleton so UI panels, tools and the AI
 * orchestrator can talk to each other without a framework.
 */
import * as THREE from 'three';
import { storage } from './storage.js';
import { migrateStorageJSON } from './storage-migrations.js';
import { selectionHistory } from './selection-history.js';
import { HISTORY_LIMIT_DEFAULT, historyLimit } from './history-settings.js';

export const bus = new EventTarget();

export function on(name, fn) {
  const handler = (event) => fn(event.detail);
  bus.addEventListener(name, handler);
  return () => bus.removeEventListener(name, handler);
}

export function emit(name, detail = {}) {
  bus.dispatchEvent(new CustomEvent(name, { detail }));
}

let seq = 0;
export function newId(prefix = 'obj') {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const SETTINGS_KEY = 'tggcu:settings:v1';
const AI_KEY = 'tggcu:ai:v1';

export const DEFAULT_SETTINGS = {
  grid: true,
  shadows: true,
  bloom: true,
  motionBlur: false,
  dof: false,
  dofFocus: 4,
  dofAperture: 0.015,
  dofMaxBlur: 0.01,
  colorGrade: false,
  grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1, contrast: 1, temperature: 0 },
  quality: 'high',
  renderProfile: 'auto',
  autosave: true,
  autosaveInterval: 1,
  historyLimit: HISTORY_LIMIT_DEFAULT,
  pixelRatio: 2,
  adaptivePixelRatio: true,
  frameCap: 0,
  frame: null,
  showStats: true,
  invertOrbit: false,
  cameraSpeed: 1,
  units: 'm',
};

export const DEFAULT_AI = {
  provider: 'local',
  apiKey: '',
  model: 'gemini-2.5-flash',
  baseUrl: 'https://api.tgg.ai/v1',
  proxyUrl: '',
  localEndpoint: '',
  localModel: '',
  autoApply: true,
  creativity: 0.7,
};

export const app = {
  version: '0.1.0',
  ready: false,
  mode: 'universe',
  project: null,
  settings: { ...DEFAULT_SETTINGS },
  ai: { ...DEFAULT_AI },
  registry: new Map(),
  characters: new Map(),
  selection: [],
  clips: [],
  activeClipId: null,
  film: { playing: false, shotIndex: 0 },
  game: { active: false },
  scan: { shots: [], result: null },
  history: { past: [], future: [], current: null, limit: HISTORY_LIMIT_DEFAULT },
  hooks: {},
  abilities: {
    webgl2: false,
    webcam: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
    touch: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
    recorder: typeof window !== 'undefined' && !!window.MediaRecorder,
  },
  meta: { startedAt: Date.now() },
};

export function isMobile() {
  return app.abilities.touch || (typeof window !== 'undefined' && window.innerWidth < 760);
}

export function registerObject(root) {
  if (!root) return root;
  root.traverse((o) => {
    if (o.userData?.id) app.registry.set(o.userData.id, o);
  });
  return root;
}

export function unregisterObject(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.userData?.id) app.registry.delete(o.userData.id);
  });
}

export function lookup(id) {
  return app.registry.get(id) || null;
}

export function setSelection(objects, { record = true } = {}) {
  app.selection = (Array.isArray(objects) ? objects : [objects]).filter(Boolean);
  if (record) selectionHistory.record(app.selection);
  emit('selection:changed', { objects: app.selection });
}

export function selectionBack() {
  const next = selectionHistory.back();
  if (!next) return null;
  setSelection(next.filter((object) => object?.parent), { record: false });
  return app.selection;
}

export function selectionForward() {
  const next = selectionHistory.forward();
  if (!next) return null;
  setSelection(next.filter((object) => object?.parent), { record: false });
  return app.selection;
}

export function selectionHistoryStatus() {
  return { canBack: selectionHistory.canBack, canForward: selectionHistory.canForward };
}

export function resetSelectionHistory() {
  selectionHistory.reset();
}

export function getSelectedObject() {
  return app.selection[0] || null;
}

export function setMode(mode) {
  if (!mode || mode === app.mode) return;
  app.mode = mode;
  emit('mode:changed', { mode });
}

/** Called by tools after any mutation; project.js installs the real handler. */
export function touch(label = 'change') {
  if (app.project) app.project.dirty = true;
  emit('project:touched', { label });
  app.hooks.onDirty?.();
}

/** A committed, undoable change. */
export function commit(label = 'change') {
  touch(label);
  app.hooks.snapshot?.(label);
  emit('project:changed', { label });
}

export function applyHistoryLimit(value = app.settings.historyLimit) {
  app.settings.historyLimit = historyLimit(value);
  app.history.limit = app.settings.historyLimit;
  if (app.history.past.length > app.history.limit) {
    app.history.past.splice(0, app.history.past.length - app.history.limit);
  }
  if (app.history.future.length > app.history.limit) {
    app.history.future.splice(0, app.history.future.length - app.history.limit);
  }
  return app.history.limit;
}

export function loadPrefs() {
  Object.assign(app.settings, migrateStorageJSON(storage, SETTINGS_KEY, { version: 1 }) || {});
  Object.assign(app.ai, storage.readJSON(AI_KEY, {}) || {});
  applyHistoryLimit();
}

export function savePrefs() {
  if (!storage.writeJSON(SETTINGS_KEY, app.settings)) console.warn('[TGG] preference save failed');
}

export function saveAiPrefs() {
  if (!storage.writeJSON(AI_KEY, app.ai)) console.warn('[TGG] AI preference save failed');
}

/** Small helpers used across tools. */
export function vec3(v, fallback = [0, 0, 0]) {
  if (v instanceof THREE.Vector3) return v.clone();
  if (Array.isArray(v)) return new THREE.Vector3(v[0], v[1], v[2]);
  if (v && typeof v === 'object') return new THREE.Vector3(v.x ?? 0, v.y ?? 0, v.z ?? 0);
  return new THREE.Vector3(...fallback);
}

export function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function disposeObject(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => {
      if (!m) return;
      Object.keys(m).forEach((key) => {
        const value = m[key];
        if (value && value.isTexture && !value.userData?.shared) value.dispose?.();
      });
      m.dispose?.();
    });
  });
}
