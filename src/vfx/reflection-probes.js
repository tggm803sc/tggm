/**
 * Local reflection probes.
 *
 * The scene-wide PMREM environment is correct for the whole stage but wrong
 * for props that sit somewhere specific: a chrome ball on a table should reflect
 * the table, not the studio at large. A probe captures a cube map at one point
 * and assigns it to the materials whose meshes fall inside the probe's radius.
 *
 * Captures need WebGL; the document, validation, nearest-probe choice and
 * assignment bookkeeping stay renderer-free and are tested in Node.
 */
import * as THREE from 'three';
import { app, commit, emit, newId, on } from '../core/state.js';
import { view } from '../core/scene.js';
import { recordDiagnostic } from '../core/diagnostics.js';
import { currentEnvironment, setEnvironmentProbes } from './environment.js';
import { PROBE_LIMITS, probeDocument, probePlan, validateProbeDocument } from './probe-document.js';

const probes = new Map();
let revision = 0;
let initialized = false;

export function listReflectionProbes() {
  return [...probes.values()].map((probe) => probeDocument(probe));
}

export function reflectionProbeReport() {
  const entries = [...probes.values()];
  return {
    count: entries.length,
    enabled: entries.filter((probe) => probe.enabled).length,
    captured: entries.filter((probe) => !!probe.texture).length,
    revision,
    maxProbes: PROBE_LIMITS.maxProbes,
    probes: entries.map((probe) => ({
      id: probe.id,
      name: probe.name,
      position: [...probe.position],
      radius: probe.radius,
      resolution: probe.resolution,
      capturedAt: probe.capturedAt || null,
      applied: probe.applied || 0,
    })),
  };
}

function persistProbes() {
  setEnvironmentProbes(listReflectionProbes());
  // The probe list lives in the environment document, so the project has to be
  // marked dirty for autosave and undo to carry it across a reload.
  commit('Reflection probes');
  emit('probes:changed', reflectionProbeReport());
}

export function addReflectionProbe(options = {}) {
  if (probes.size >= PROBE_LIMITS.maxProbes) {
    return { ok: false, message: `At most ${PROBE_LIMITS.maxProbes} reflection probes per scene.` };
  }
  const document = probeDocument({ ...options, id: options.id || newId('probe') });
  if (probes.has(document.id)) document.id = newId('probe');
  const probe = { ...document, texture: null, pmrem: null, camera: null, capturedAt: 0, applied: 0 };
  probes.set(probe.id, probe);
  revision += 1;
  persistProbes();
  return { ok: true, probe: probeDocument(probe), message: `Added “${probe.name}”.` };
}

function releaseProbe(probe) {
  probe.pmrem?.dispose?.();
  probe.target?.dispose?.();
  probe.target = null;
  probe.texture = null;
  probe.pmrem = null;
  probe.camera = null;
}

/** Remove a probe and drop its env maps from every material that used it. */
export function removeReflectionProbe(id) {
  const probe = probes.get(id);
  if (!probe) return { ok: false, message: 'That reflection probe no longer exists.' };
  let cleared = 0;
  view.scene?.traverse((object) => {
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    materials.forEach((material) => {
      if (material?.userData?.reflectionProbe !== id) return;
      material.envMap = null;
      delete material.userData.reflectionProbe;
      material.needsUpdate = true;
      cleared += 1;
    });
  });
  releaseProbe(probe);
  probes.delete(id);
  revision += 1;
  persistProbes();
  return { ok: true, cleared, message: `Removed “${probe.name}”.` };
}

/** Render the probe's cube map and turn it into a PMREM texture. */
export function captureReflectionProbe(id) {
  const probe = probes.get(id);
  if (!probe) return { ok: false, message: 'That reflection probe no longer exists.' };
  const renderer = view.renderer;
  if (!renderer) return { ok: false, reason: 'no-renderer', message: 'Reflection capture needs a WebGL renderer.' };
  try {
    probe.target?.dispose?.();
    probe.target = new THREE.WebGLCubeRenderTarget(probe.resolution, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    probe.camera = new THREE.CubeCamera(0.1, 300, probe.target);
    probe.camera.position.set(...probe.position);
    probe.camera.update(renderer, view.scene);
    const pmrem = new THREE.PMREMGenerator(renderer);
    try {
      probe.pmrem?.dispose?.();
      probe.pmrem = pmrem.fromCubemap(probe.target.texture);
    } finally {
      pmrem.dispose();
    }
    probe.texture = probe.pmrem.texture;
    probe.capturedAt = Date.now();
    revision += 1;
    emit('probes:changed', reflectionProbeReport());
    return { ok: true, message: `Captured “${probe.name}” at ${probe.resolution}px.` };
  } catch (err) {
    recordDiagnostic('reflection-probe', 'Reflection probe capture failed', err);
    return { ok: false, message: `Capture failed: ${err.message}` };
  }
}

function assign(probe, objects = []) {
  let changed = 0;
  objects.forEach((object) => {
    if (!object?.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    materials.forEach((material) => {
      if (!material || !('envMap' in material)) return;
      material.envMap = probe.texture;
      material.envMapIntensity = probe.intensity;
      material.userData.reflectionProbe = probe.id;
      material.needsUpdate = true;
      changed += 1;
    });
  });
  probe.applied = changed;
  return changed;
}

/** Assign one captured probe to explicit objects (defaults to the selection). */
export function applyReflectionProbe(id, objects = null) {
  const probe = probes.get(id);
  if (!probe) return { ok: false, changed: 0, message: 'That reflection probe no longer exists.' };
  if (!probe.texture) return { ok: false, changed: 0, message: 'Capture the probe before applying it.' };
  const targets = objects || app.selection || [];
  const changed = assign(probe, targets);
  if (!changed) return { ok: false, changed: 0, message: 'Select a mesh with a reflective material first.' };
  revision += 1;
  emit('probes:changed', reflectionProbeReport());
  return { ok: true, changed, message: `Probe applied to ${changed} material${changed === 1 ? '' : 's'}.` };
}

function sceneMeshes() {
  const meshes = [];
  view.world?.traverse((object) => {
    if (object.isMesh && !object.userData?.helper) meshes.push(object);
  });
  return meshes;
}

/** Assign every captured probe to the nearest meshes inside its radius. */
export function applyNearestReflectionProbes(objects = null) {
  const captured = [...probes.values()].filter((probe) => probe.enabled && probe.texture);
  if (!captured.length) return { ok: false, changed: 0, message: 'Capture a reflection probe first.' };
  const assignments = probePlan(captured, objects || sceneMeshes());
  let changed = 0;
  assignments.forEach(({ target, probe }) => {
    changed += assign(probe, [target]);
  });
  if (!changed) return { ok: false, changed: 0, message: 'No mesh sits inside a captured probe.' };
  revision += 1;
  emit('probes:changed', reflectionProbeReport());
  return { ok: true, changed, message: `Nearest probes applied to ${changed} material${changed === 1 ? '' : 's'}.` };
}

/** Remove every probe env map, restoring the scene-wide environment. */
export function clearProbeAssignments() {
  let cleared = 0;
  view.scene?.traverse((object) => {
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    materials.forEach((material) => {
      if (!material?.userData?.reflectionProbe) return;
      material.envMap = null;
      delete material.userData.reflectionProbe;
      material.needsUpdate = true;
      cleared += 1;
    });
  });
  return { ok: cleared > 0, cleared, message: cleared ? `Cleared ${cleared} probe assignment${cleared === 1 ? '' : 's'}.` : 'No probe assignments to clear.' };
}

/** Reconcile runtime probes with the environment document (project load). */
export function syncReflectionProbes() {
  const documents = currentEnvironment().probes;
  if (!Array.isArray(documents)) return reflectionProbeReport();
  const known = new Set();
  documents.forEach((payload) => {
    if (!validateProbeDocument(payload).ok) return;
    known.add(payload.id);
    if (probes.has(payload.id)) return;
    probes.set(payload.id, { ...probeDocument(payload), texture: null, pmrem: null, camera: null, capturedAt: 0, applied: 0 });
  });
  [...probes.keys()].forEach((id) => {
    if (known.has(id)) return;
    releaseProbe(probes.get(id));
    probes.delete(id);
  });
  return reflectionProbeReport();
}

let listenersBound = false;

/**
 * Load saved probes and keep them in step with environment changes: a new
 * environment invalidates every capture, so captured probes re-render.
 */
export function initReflectionProbes() {
  if (initialized) return reflectionProbeReport();
  initialized = true;
  syncReflectionProbes();
  if (!listenersBound) {
    listenersBound = true;
    on('environment:changed', () => syncReflectionProbes());
    on('project:loaded', () => syncReflectionProbes());
    on('environment:pmrem', () => {
      [...probes.values()].filter((probe) => probe.enabled && probe.texture).forEach((probe) => {
        captureReflectionProbe(probe.id);
      });
    });
  }
  return reflectionProbeReport();
}
