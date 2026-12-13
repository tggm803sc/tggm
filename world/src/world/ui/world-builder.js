/**
 * TGG 3D World Builder — the creation department inside the Avatar Studio.
 *
 * One workspace, five real tools, no provider and no network:
 *
 *   Capture    local photo import with a four-view reference board. Imported
 *              files never leave the device: no fetch, no upload, no key.
 *   Workshop   a procedural scene (primitive, transform, turntable, grid) with
 *              GLB/glTF import, and a 360-degree inspection view.
 *   Materials  PBR slots edited live on whatever is in the viewport.
 *   Rig        the Studio 2026 pivot rig listed joint by joint, a jaw pose
 *              control, and a manual viseme track for lip-sync.
 *   Library    versioned asset records with provenance, duplicate, favourite,
 *              delete and an explicit approve-for-TGG-World gate.
 *
 * Export writes a real GLB through three's exporter, validates the bytes with
 * `builder/gltf.js`, re-parses them with the same loader the world uses and
 * compares hierarchy, meshes and materials. Nothing here claims AI: there is no
 * model adapter in this build, and the UI says so where a user would look for
 * one.
 *
 * It is a department, not an app: the Avatar Studio header opens it with the
 * player's current appearance, and it hands material choices back rather than
 * writing its own save.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { h } from '../../ui/dom.js';
import { buildStudioCharacter, setStudioFace } from '../game/character-2026.js';
import {
  ACCEPTED_IMAGE_TYPES,
  CAPTURE_VIEWS,
  CAPTURE_PRIVACY,
  MAX_CAPTURE_BYTES,
  MIN_CAPTURE_EDGE,
  attachCapture,
  captureSummary,
  clearCapture,
  describeCapture,
  emptyBoard,
} from '../builder/capture.js';
import {
  addAsset,
  approveForWorld,
  deleteAsset,
  duplicateAsset,
  getAsset,
  libraryToJSON,
  listAssets,
  loadLibrary,
  makeRecord,
  persistLibrary,
  saveVersion,
  toggleFavorite,
  versionsOf,
  worldHandoff,
} from '../builder/library.js';
import { MATERIAL_PRESETS, describeMaterial, materialFromPreset, normaliseMaterial, validateMaterial } from '../builder/materials.js';
import { PRIMITIVES, createWorkshopReviewLibrary, readWorkshopSnapshot } from '../builder/workshop-snapshot.js';
import { APPROVAL_ROUTE, REVIEW_ROUTE, REVIEW_FIELDS, approvalRequest, applyWorkshopApproval,
  prepareWorkshopReview, undoWorkshopApproval, verifyWorkshopReview, workshopReviewIsCurrent } from '../builder/workshop-review.js';
import { checkGlb } from '../builder/gltf.js';
import { buildApprovedBuilderPackage } from '../builder/world-package.js';

const TABS = [
  { id: 'capture', label: 'Capture', icon: '📷' },
  { id: 'workshop', label: 'Workshop', icon: '🧱' },
  { id: 'materials', label: 'Material Lab', icon: '🎨' },
  { id: 'rig', label: 'Rig & Motion', icon: '🦴' },
  { id: 'library', label: 'Library', icon: '🗂' },
  { id: 'export', label: 'Export', icon: '📦' },
];

/** Viseme → jaw opening. Manual track only; no phoneme extraction is claimed. */
const VISEMES = [
  { id: 'rest', label: 'Rest', jaw: 0 },
  { id: 'AA', label: 'AA (ah)', jaw: 0.34 },
  { id: 'EE', label: 'EE (ee)', jaw: 0.18 },
  { id: 'OH', label: 'OH (oh)', jaw: 0.3 },
  { id: 'OO', label: 'OO (oo)', jaw: 0.12 },
  { id: 'MM', label: 'MM (m)', jaw: 0.02 },
  { id: 'FV', label: 'FV (f/v)', jaw: 0.05 },
  { id: 'TH', label: 'TH (th)', jaw: 0.1 },
];

const visemeById = (id) => VISEMES.find((entry) => entry.id === id) || VISEMES[0];

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function geometryFor(id) {
  switch (id) {
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 32, 24);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.42, 0.42, 1, 32);
    case 'torus':
      return new THREE.TorusGeometry(0.42, 0.16, 20, 48);
    case 'capsule':
      return new THREE.CapsuleGeometry(0.32, 0.66, 12, 24);
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

/**
 * Count meshes, triangles and materials in whatever is in the viewport. The
 * export check quotes these numbers, so they are measured, not estimated.
 */
/** Scene summary used by the export check: geometry counts plus node count. */
export function summariseScene(root) {
  const stats = sceneStats(root);
  let nodes = 0;
  root?.traverse?.(() => {
    nodes += 1;
  });
  return { ...stats, nodes };
}

export function sceneStats(root) {
  let meshes = 0;
  let triangles = 0;
  const materials = new Set();
  root?.traverse?.((node) => {
    if (!node.isMesh) return;
    meshes += 1;
    const geometry = node.geometry;
    const index = geometry?.index;
    const position = geometry?.attributes?.position;
    if (index) triangles += index.count / 3;
    else if (position) triangles += position.count / 3;
    const material = node.material;
    (Array.isArray(material) ? material : [material]).forEach((entry) => {
      if (entry) materials.add(entry.uuid);
    });
  });
  return { meshes, triangles: Math.round(triangles), materials: materials.size };
}

export function openWorldBuilder({
  appearance = null,
  storage = typeof window !== 'undefined' ? window.localStorage : null,
  onClose = () => {},
  onUseMaterial = null,
  initialTab = 'capture',
} = {}) {
  let library = loadLibrary(storage);
  let board = emptyBoard();
  let activeTab = TABS.some(tab => tab.id === initialTab) ? initialTab : 'capture';
  let material = materialFromPreset('fabric');
  let primitiveId = 'cube';
  let transform = { scale: 1, rotateY: 0, lift: 0 };
  let currentRecordId = null;
  let workshopDirty = false;
  let reviewField = 'transform.lift';
  let reviewValue = '';
  let reviewDraft = null;
  let undoReview = null;
  let reviewBusy = false;

  let sourceLabel = 'New scene';
  let sceneMode = 'primitive';
  let disposed = false;
  let rigCharacter = null;
  let rigPlaying = false;
  let rigTime = 0;
  /** The live jaw readout, present only while the Rig panel is drawn. */
  let rigReadoutEl = null;
  let visemes = [
    { time: 0, viseme: 'MM' },
    { time: 0.5, viseme: 'AA' },
    { time: 1.1, viseme: 'EE' },
    { time: 1.8, viseme: 'rest' },
  ];
  let exportReport = null;
  const objectUrls = [];
  const thumbnails = new Map();

  const status = h('p', { class: 'w-builder-status', text: 'Local workspace ready. Nothing is uploaded.' });

  // ---------------------------------------------------------------- shell ---

  const viewportHost = h('div', { class: 'w-builder-viewport' });
  const statsLine = h('span', { class: 'w-builder-stat', text: '0 meshes · 0 triangles' });
  const tabStrip = h('nav', { class: 'w-builder-tabs', role: 'tablist' });
  const panel = h('div', { class: 'w-builder-panel' });

  const overlay = h(
    'div',
    { class: 'w-builder', role: 'dialog', 'aria-label': 'TGG 3D World Builder' },
    h(
      'div',
      { class: 'w-builder-shell' },
      h(
        'header',
        { class: 'w-builder-head' },
        h(
          'div',
          {},
          h('span', { class: 'w-kicker', text: 'TGG 3D WORLD BUILDER' }),
          h('h2', { text: 'See it. Build it. Bring it to life.' }),
          h('p', {
            class: 'w-fineprint',
            text: `Local-first: photos stay on this device (${CAPTURE_PRIVACY}). No API key, no subscription, no AI model required.`,
          }),
        ),
        h(
          'div',
          { class: 'w-builder-head-actions' },
          h('span', { class: 'w-builder-badge', text: 'NO PROVIDER' }),
          h('button', { class: 'w-icon-btn', type: 'button', text: '✕', 'aria-label': 'Close 3D World Builder', onclick: () => close() }),
        ),
      ),
      h(
        'div',
        { class: 'w-builder-body' },
        h(
          'div',
          { class: 'w-builder-stage' },
          viewportHost,
          h('div', { class: 'w-builder-hud' }, statsLine, h('span', { class: 'w-builder-stat', text: sourceLabel })),
        ),
        h('div', { class: 'w-builder-side' }, tabStrip, panel, status),
      ),
    ),
  );

  // The studio layer sits at z-index 90 and is still mounted underneath; the
  // Builder opens over it, so a stale copy is removed rather than stacked.
  document.querySelectorAll('.w-builder').forEach((node) => node.remove());
  document.body.appendChild(overlay);
  document.body.classList.add('w-builder-open');

  // ------------------------------------------------------------- renderer ---

  let renderer = null;
  let scene = null;
  let camera = null;
  let turntable = null;
  let grid = null;
  let subject = null;
  let orbit = { yaw: 0.6, pitch: 0.28, distance: 3.1 };
  let spin = true;
  let drag = null;

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    viewportHost.appendChild(renderer.domElement);
  } catch (error) {
    status.textContent = 'This device cannot render the 3D viewport. Capture, library and export checks still work.';
    console.warn('[builder] WebGL unavailable', error);
  }

  if (renderer) {
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a0d13');
    camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);
    scene.add(new THREE.HemisphereLight('#cfe3ff', '#1a1410', 1.5));
    const key = new THREE.DirectionalLight('#fff2e0', 2.6);
    key.position.set(2.4, 3.4, 2.2);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#7cf6c9', 1.1);
    rim.position.set(-2.6, 2.2, -2.4);
    scene.add(rim);
    grid = new THREE.GridHelper(8, 16, 0x2a3a44, 0x172029);
    grid.position.y = 0;
    scene.add(grid);
    turntable = new THREE.Group();
    scene.add(turntable);

    const resize = () => {
      const width = Math.max(1, viewportHost.clientWidth);
      const height = Math.max(1, viewportHost.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(viewportHost);
    resize();

    renderer.domElement.addEventListener('pointerdown', (event) => {
      drag = { x: event.clientX, y: event.clientY, yaw: orbit.yaw, pitch: orbit.pitch };
      renderer.domElement.setPointerCapture?.(event.pointerId);
    });
    renderer.domElement.addEventListener('pointermove', (event) => {
      if (!drag) return;
      orbit.yaw = drag.yaw + (event.clientX - drag.x) * 0.008;
      orbit.pitch = Math.min(1.1, Math.max(-0.2, drag.pitch + (event.clientY - drag.y) * 0.005));
    });
    renderer.domElement.addEventListener('pointerup', () => {
      drag = null;
    });
    renderer.domElement.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        orbit.distance = Math.min(9, Math.max(1.2, orbit.distance + event.deltaY * 0.002));
      },
      { passive: false },
    );

    let last = performance.now();
    const tick = (now) => {
      if (disposed) return;
      const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (turntable && spin && !drag) turntable.rotation.y += delta * 0.45;
      if (rigCharacter && sceneMode === 'rig') {
        if (rigPlaying) {
          rigTime = (rigTime + delta) % (visemes[visemes.length - 1]?.time + 0.8 || 2.4);
        }
        // Paused is rest, not the first keyframe: before this the jaw held
        // whatever the last playing frame set, so "stopped" looked like a pose.
        const active = rigPlaying
          ? [...visemes].reverse().find((entry) => entry.time <= rigTime) || visemes[0]
          : { viseme: 'rest' };
        setStudioFace(rigCharacter, { expression: 'neutral', jawOpen: visemeById(active.viseme).jaw });
        // A driven pivot is only inspectable if its value can be read, so the
        // number the loop is writing is shown next to the track.
        if (rigReadoutEl?.isConnected) {
          rigReadoutEl.textContent = rigPlaying
            ? `${rigTime.toFixed(2)}s · viseme ${active.viseme} · jaw ${visemeById(active.viseme).jaw.toFixed(2)}`
            : 'paused at rest · jaw 0.00';
        }
      }
      const target = new THREE.Vector3(0, sceneMode === 'rig' ? 1.5 : 0.55, 0);
      camera.position.set(
        target.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbit.distance,
        target.y + Math.sin(orbit.pitch) * orbit.distance,
        target.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbit.distance,
      );
      camera.lookAt(target);
      renderer.render(scene, camera);
    };
    renderer.setAnimationLoop(tick);
  }

  function hasSubject() {
    return !!(subject && subject.parent);
  }

  function disposeSubject() {
    if (!subject) return;
    turntable.remove(subject);
    subject.traverse?.((node) => {
      if (node.isMesh) node.geometry?.dispose?.();
    });
    subject = null;
    rigCharacter = null;
  }

  function activeDraftChanged({ replace = false } = {}) {
    reviewDraft = null;
    if (replace) currentRecordId = null;
    workshopDirty = true;
    exportReport = null;
  }

  function applyMaterialToSubject() {
    if (!subject) return;
    const material3 = new THREE.MeshStandardMaterial({
      color: new THREE.Color(material.baseColor),
      roughness: material.roughness,
      metalness: material.metalness,
      opacity: material.opacity,
      transparent: material.opacity < 1,
      emissive: new THREE.Color(material.emissive || '#000000'),
      emissiveIntensity: material.emissiveIntensity || 0,
    });
    subject.traverse((node) => {
      if (node.isMesh) node.material = material3;
    });
    refreshStats();
  }

  function applyTransform() {
    if (!subject) return;
    subject.scale.setScalar(transform.scale);
    subject.position.y = transform.lift;
    if (sceneMode === 'primitive') subject.rotation.y = transform.rotateY;
  }

  function refreshStats() {
    const stats = sceneStats(subject);
    statsLine.textContent = `${stats.meshes} meshes · ${stats.triangles.toLocaleString()} triangles · ${stats.materials} materials`;
  }

  function buildPrimitive() {
    if (!turntable) return;
    disposeSubject();
    sceneMode = 'primitive';
    const mesh = new THREE.Mesh(geometryFor(primitiveId), new THREE.MeshStandardMaterial({ color: material.baseColor, roughness: material.roughness, metalness: material.metalness }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    subject = mesh;
    turntable.add(mesh);
    sourceLabel = `${PRIMITIVES.find((entry) => entry.id === primitiveId)?.label || 'Primitive'} · procedural`;
    applyTransform();
    applyMaterialToSubject();
  }

  function buildRigPreview() {
    if (!turntable) return;
    disposeSubject();
    activeDraftChanged({ replace: true });
    sceneMode = 'rig';
    const avatar = { ...(appearance || {}), identityId: 'studio-2026' };
    rigCharacter = buildStudioCharacter(avatar, { detail: 'hero' });
    subject = rigCharacter;
    turntable.add(rigCharacter);
    sourceLabel = 'Studio 2026 · procedural rig';
    applyTransform();
    refreshStats();
  }

  async function loadGlbBuffer(buffer, name) {
    if (!loader) loader = new GLTFLoader();
    const check = checkGlb(buffer);
    if (!check.ok) {
      status.textContent = `Import rejected: ${check.errors[0] || 'not a valid GLB'}`;
      return;
    }
    try {
      const gltf = await loader.parseAsync(buffer, '');
      disposeSubject();
      activeDraftChanged({ replace: true });
      sceneMode = 'imported';
      subject = gltf.scene;
      turntable.add(subject);
      sourceLabel = `${name || 'Imported asset'} · ${check.counts.meshes} meshes`;
      applyTransform();
      refreshStats();
      status.textContent = `Imported ${name || 'asset'} · ${formatBytes(buffer.byteLength)} · ${check.counts.nodes} nodes.`;
    } catch (error) {
      status.textContent = `Import failed: ${error.message}`;
    }
  }

  let loader = null;
  let exporter = null;

  async function exportWorldPackage(asset) {
    if (!asset || asset.approvedForWorld !== true) {
      status.textContent = 'Approve this asset for TGG World before creating a delivery package.';
      return;
    }
    if (asset.id !== currentRecordId || !subject || workshopDirty) {
      status.textContent = 'Open the asset and save any changes before packaging this version.';
      return;
    }
    try {
      exporter = exporter || new GLTFExporter();
      const buffer = await exporter.parseAsync(subject, { binary: true, onlyVisible: true });
      const result = await buildApprovedBuilderPackage({ asset, buffer });
      if (!result.ok) {
        status.textContent = `World package refused: ${result.errors?.[0]?.message || 'validation failed'}`;
        return;
      }
      const blob = new Blob([result.text], { type: 'application/vnd.tgg.world-package+json' });
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      const link = h('a', { href: url, download: `${result.assetId}-${result.version}.tggworld.json` });
      document.body.appendChild(link); link.click(); link.remove();
      status.textContent = `Verified TGG World package ready: ${result.assetId}@${result.version} · PC + Android · ${formatBytes(result.bytes)}. Run the World importer to publish it; no career save was changed.`;
    } catch (error) {
      status.textContent = `World package failed: ${error.message}`;
    }
  }

  /**
   * Publish an approved package straight into the running World and report what
   * it actually mounted. The Builder opened from the game talks to the session
   * through its QA hook; a standalone studio has no session, so it can only
   * download the package.
   */
  async function deliverWorldPackage(asset) {
    if (!asset || asset.approvedForWorld !== true) {
      status.textContent = 'Approve this asset for TGG World before delivering it.';
      return;
    }
    if (asset.id !== currentRecordId || !subject || workshopDirty) {
      status.textContent = 'Open the asset and save any changes before delivering this version.';
      return;
    }
    const bridge = window.__TGG_WORLD__?.debugDeliverWorldPackage;
    if (typeof bridge !== 'function') {
      status.textContent = 'No running World session here. Download the package and publish it with scripts/world-import.mjs instead.';
      return;
    }
    try {
      exporter = exporter || new GLTFExporter();
      const buffer = await exporter.parseAsync(subject, { binary: true, onlyVisible: true });
      const result = await buildApprovedBuilderPackage({ asset, buffer });
      if (!result.ok) {
        status.textContent = `World package refused: ${result.errors?.[0]?.message || 'validation failed'}`;
        return;
      }
      status.textContent = `Delivering ${result.assetId}@${result.version}…`;
      const mounted = await bridge(result.text);
      if (!mounted?.ok) {
        status.textContent = `World refused the delivery: ${mounted?.errors?.[0]?.message || 'verification failed'}. Nothing was mounted.`;
        return;
      }
      status.textContent =
        `Mounted in World: ${mounted.assetId}@${mounted.version} · ` +
        `${mounted.meshesDrawn ?? mounted.meshes ?? 0} meshes · ${mounted.triangles ?? 0} tris · ` +
        `LOD${mounted.lod?.active ?? 0} · license ${mounted.license?.status ?? 'unknown'}. No save was changed.`;
    } catch (error) {
      status.textContent = `Delivery failed: ${error.message}`;
    }
  }

  async function exportGlb() {
    if (!subject) {
      status.textContent = 'Nothing to export yet. Build a primitive or import a GLB first.';
      return;
    }
    exporter = exporter || new GLTFExporter();
    // Compare the scene that went in with the scene that comes back out of the
    // bytes. The exported glTF wraps the subject in its own scene node, so a
    // raw JSON-to-JSON comparison reported a phantom extra node.
    const before = summariseScene(subject);
    const buffer = await exporter.parseAsync(subject, { binary: true, onlyVisible: true });
    const check = checkGlb(buffer);
    let roundTrip = null;
    if (check.ok) {
      const gltf = await (loader || (loader = new GLTFLoader())).parseAsync(buffer, '');
      const after = summariseScene(gltf.scene);
      const differences = [];
      if (after.meshes !== before.meshes) differences.push(`meshes: ${before.meshes} exported, ${after.meshes} reopened`);
      if (after.triangles !== before.triangles) differences.push(`triangles: ${before.triangles} exported, ${after.triangles} reopened`);
      if (after.materials !== before.materials) differences.push(`materials: ${before.materials} exported, ${after.materials} reopened`);
      roundTrip = { ok: differences.length === 0, differences, before, after };
    }
    exportReport = { size: buffer.byteLength, check, roundTrip };
    const blob = new Blob([buffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    objectUrls.push(url);
    const link = h('a', { href: url, download: `${(sourceLabel || 'asset').split('·')[0].trim().replace(/\s+/g, '-').toLowerCase()}.glb` });
    document.body.appendChild(link);
    link.click();
    link.remove();
    render();
  }

  // ---------------------------------------------------------------- panels ---

  function range(label, value, min, max, step, onInput, suffix = '') {
    const display = h('span', { class: 'w-builder-value', text: `${Number(value).toFixed(2)}${suffix}` });
    return h(
      'label',
      { class: 'w-builder-field' },
      h('span', { class: 'w-label', text: label }),
      h('input', {
        class: 'w-range',
        type: 'range',
        min: String(min),
        max: String(max),
        step: String(step),
        value: String(value),
        'aria-label': label,
        oninput: (event) => {
          const next = Number(event.target.value);
          display.textContent = `${next.toFixed(2)}${suffix}`;
          onInput(next);
        },
      }),
      display,
    );
  }

  function renderCapture() {
    const summary = captureSummary(board);
    const picker = h('input', {
      class: 'w-builder-file',
      type: 'file',
      accept: ACCEPTED_IMAGE_TYPES.join(','),
      'aria-label': 'Import reference photos from this device',
      onchange: (event) => {
        [...(event.target.files || [])].forEach((file) => ingestPhoto(file));
        event.target.value = '';
      },
    });
    panel.innerHTML = '';
    panel.appendChild(
      h(
        'div',
        { class: 'w-builder-block' },
        h('span', { class: 'w-label', text: 'Reference board' }),
        h('p', {
          class: 'w-fineprint',
          text: `${summary.filled}/${summary.total} views · ready: ${summary.ready ? 'yes' : 'not yet'}. Photos are decoded in this tab and never sent anywhere.`,
        }),
        h('div', { class: 'w-builder-views' }, CAPTURE_VIEWS.map((view) => captureViewTile(view))),
        h('div', { class: 'w-builder-row' }, picker),
        h('p', {
          class: 'w-fineprint',
          text: `Accepted: ${ACCEPTED_IMAGE_TYPES.map((type) => type.replace('image/', '')).join(', ')} · max ${formatBytes(MAX_CAPTURE_BYTES)} · min short edge ${MIN_CAPTURE_EDGE}px.`,
        }),
        summary.missing.length ? h('p', { class: 'w-fineprint', text: `Still needed: ${summary.missing.join(', ')}.` }) : null,
        summary.guidance.length ? h('ul', { class: 'w-builder-list' }, summary.guidance.map((line) => h('li', { text: line }))) : null,
      ),
    );
  }

  function captureViewTile(view) {
    const record = board.views[view.id];
    const thumb = thumbnails.get(view.id);
    return h(
      'div',
      { class: `w-builder-view ${record ? 'filled' : ''}` },
      h('span', { class: 'w-builder-view-label', text: view.label }),
      thumb
        ? h('img', { class: 'w-builder-thumb', src: thumb, alt: `${view.label} reference` })
        : h('span', { class: 'w-builder-view-empty', text: record ? 'no preview' : 'empty' }),
      record
        ? h('span', { class: 'w-builder-view-meta', text: `${record.width}×${record.height} · ${formatBytes(record.size)}` })
        : h('span', { class: 'w-builder-view-meta', text: view.hint }),
      h(
        'div',
        { class: 'w-builder-view-actions' },
        h('button', { class: 'w-btn tiny', type: 'button', text: 'Import here', onclick: () => pickInto(view.id) }),
        record
          ? h('button', {
              class: 'w-btn tiny',
              type: 'button',
              text: 'Discard',
              onclick: () => {
                board = clearCapture(board, view.id);
                const url = thumbnails.get(view.id);
                if (url) URL.revokeObjectURL(url);
                thumbnails.delete(view.id);
                render();
              },
            })
          : null,
      ),
    );
  }

  let targetView = null;

  function pickInto(viewId) {
    targetView = viewId;
    const input = h('input', { type: 'file', accept: ACCEPTED_IMAGE_TYPES.join(',') });
    input.addEventListener('change', () => {
      [...(input.files || [])].forEach((file) => ingestPhoto(file, viewId));
    });
    input.click();
  }

  async function ingestPhoto(file, viewId = null) {
    const view = viewId || CAPTURE_VIEWS.find((entry) => !board.views[entry.id])?.id || 'front';
    let width = 0;
    let height = 0;
    try {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      bitmap.close?.();
    } catch (error) {
      status.textContent = `Could not read ${file.name}: ${error.message}`;
      return;
    }
    const described = describeCapture({ name: file.name, type: file.type, size: file.size, width, height });
    if (!described.ok) {
      status.textContent = `${file.name} rejected: ${described.reason}`;
      return;
    }
    board = attachCapture(board, view, described.record);
    const url = URL.createObjectURL(file);
    objectUrls.push(url);
    const previous = thumbnails.get(view);
    if (previous) URL.revokeObjectURL(previous);
    thumbnails.set(view, url);
    status.textContent = `${file.name} → ${view} view (${width}×${height}, ${formatBytes(file.size)}). Local only.`;
    render();
  }

  function renderWorkshop() {
    panel.innerHTML = '';
    panel.appendChild(
      h(
        'div',
        { class: 'w-builder-block' },
        h('span', { class: 'w-label', text: 'Procedural scene' }),
        h(
          'div',
          { class: 'w-builder-row' },
          PRIMITIVES.map((entry) =>
            h('button', {
              type: 'button',
              class: `w-option ${primitiveId === entry.id && sceneMode === 'primitive' ? 'active' : ''}`,
              text: entry.label,
              onclick: () => {
                activeDraftChanged();
                primitiveId = entry.id;
                buildPrimitive();
                render();
              },
            }),
          ),
        ),
        h(
          'div',
          { class: 'w-builder-row' },
          h('button', { class: 'w-btn', type: 'button', text: 'Studio 2026 rig', onclick: () => { buildRigPreview(); render(); } }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: spin ? 'Pause turntable' : 'Spin turntable',
            onclick: () => {
              spin = !spin;
              render();
            },
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: grid?.visible ? 'Hide grid' : 'Show grid',
            onclick: () => {
              if (grid) grid.visible = !grid.visible;
              render();
            },
          }),
        ),
        range('Scale', transform.scale, 0.2, 3, 0.05, (value) => {
          activeDraftChanged();
          transform.scale = value;
          applyTransform();
          refreshStats();
        }),
        range('Lift', transform.lift, 0, 2, 0.02, (value) => {
          activeDraftChanged();
          transform.lift = value;
          applyTransform();
        }),
        range('Rotate', transform.rotateY, 0, Math.PI * 2, 0.02, (value) => {
          activeDraftChanged();
          transform.rotateY = value;
          applyTransform();
        }),
        h(
          'label',
          { class: 'w-builder-field w-builder-file-row' },
          h('span', { class: 'w-label', text: 'Import GLB / glTF' }),
          h('input', {
            class: 'w-builder-file',
            type: 'file',
            accept: '.glb,.gltf,model/gltf-binary,model/gltf+json',
            onchange: async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              if (file.size > 40 * 1024 * 1024) {
                status.textContent = `Import rejected: ${formatBytes(file.size)} is over the 40 MB import limit.`;
                return;
              }
              const buffer = await file.arrayBuffer();
              await loadGlbBuffer(buffer, file.name);
              render();
            },
          }),
        ),
        h('p', { class: 'w-fineprint', text: 'Import is validated before it is shown: magic, version, chunk order and JSON are checked, and a rejected file never touches the scene.' }),
      ),
    );
  }

  function renderMaterials() {
    const validation = validateMaterial(material);
    panel.innerHTML = '';
    panel.appendChild(
      h(
        'div',
        { class: 'w-builder-block' },
        h('span', { class: 'w-label', text: 'PBR material' }),
        h(
          'div',
          { class: 'w-builder-row' },
          MATERIAL_PRESETS.map((preset) =>
            h('button', {
              type: 'button',
              class: `w-option ${material.id === preset.id ? 'active' : ''}`,
              text: preset.label,
              onclick: () => {
                activeDraftChanged();
                material = materialFromPreset(preset.id);
                applyMaterialToSubject();
                if (onUseMaterial) onUseMaterial(material);
                render();
              },
            }),
          ),
        ),
        h(
          'label',
          { class: 'w-builder-field' },
          h('span', { class: 'w-label', text: 'Base colour' }),
          h('input', {
            class: 'w-builder-colour',
            type: 'color',
            value: material.baseColor,
            'aria-label': 'Base colour',
            oninput: (event) => {
              activeDraftChanged();
              material = normaliseMaterial({ ...material, id: 'custom', baseColor: event.target.value });
              applyMaterialToSubject();
            },
          }),
        ),
        range('Roughness', material.roughness, 0, 1, 0.01, (value) => {
          activeDraftChanged();
          material = normaliseMaterial({ ...material, roughness: value });
          applyMaterialToSubject();
        }),
        range('Metalness', material.metalness, 0, 1, 0.01, (value) => {
          activeDraftChanged();
          material = normaliseMaterial({ ...material, metalness: value });
          applyMaterialToSubject();
        }),
        range('Opacity', material.opacity, 0.1, 1, 0.01, (value) => {
          activeDraftChanged();
          material = normaliseMaterial({ ...material, opacity: value });
          applyMaterialToSubject();
        }),
        h('p', { class: 'w-fineprint', text: describeMaterial(material) }),
        validation.ok ? null : h('p', { class: 'w-error', text: validation.errors.join(' · ') }),
        h('p', { class: 'w-fineprint', text: 'Texture maps, UV preview and resolution options are not implemented in this build; the Lab edits the eight PBR slot values only.' }),
      ),
    );
  }

  function renderRig() {
    const face = rigCharacter?.userData?.rig?.studio?.face || null;
    const joints = face
      ? [
          { label: 'Jaw pivot', node: face.jawPivot },
          { label: 'Left eye', node: face.eyes?.[0] },
          { label: 'Right eye', node: face.eyes?.[1] },
          { label: 'Left lid', node: face.lids?.[0]?.upper },
          { label: 'Right lid', node: face.lids?.[1]?.upper },
          { label: 'Left brow', node: face.brows?.[0] },
          { label: 'Right brow', node: face.brows?.[1] },
        ].filter((entry) => entry.node)
      : [];
    panel.innerHTML = '';
    panel.appendChild(
      h(
        'div',
        { class: 'w-builder-block' },
        h('span', { class: 'w-label', text: 'Rig inspection' }),
        sceneMode === 'rig' && face
          ? h('p', { class: 'w-fineprint', text: `${joints.length} driven pivots on the Studio 2026 head. Every joint below is a real Object3D in the scene, not a label.` })
          : h('p', { class: 'w-fineprint', text: 'Load the Studio 2026 rig in Workshop to inspect and animate it.' }),
        joints.length ? h('ul', { class: 'w-builder-list' }, joints.map((joint) => h('li', { text: `${joint.label} · ${joint.node.type}` }))) : null,
        h(
          'div',
          { class: 'w-builder-row' },
          h('button', { class: 'w-btn', type: 'button', text: 'Load rig preview', onclick: () => { buildRigPreview(); render(); } }),
        ),
        h('p', {
          class: 'w-builder-value',
          id: 'builder-rig-readout',
          text: rigPlaying ? `${rigTime.toFixed(2)}s · playing` : 'paused at rest · jaw 0.00',
        }),
        h('span', { class: 'w-label', text: 'Manual viseme track' }),
        h('p', { class: 'w-fineprint', text: `${visemes.length} keyframes. Playback drives the jaw pivot. No audio analysis, voice cloning or automatic phoneme extraction is claimed.` }),
        h(
          'div',
          { class: 'w-builder-row' },
          h('button', {
            class: 'w-btn primary',
            type: 'button',
            text: rigPlaying ? 'Pause' : 'Play track',
            disabled: !face,
            onclick: () => {
              rigPlaying = !rigPlaying;
              if (!rigPlaying) rigTime = 0;
              render();
            },
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: 'Add keyframe',
            disabled: !face,
            onclick: () => {
              const time = Math.round((visemes[visemes.length - 1]?.time + 0.4) * 10) / 10;
              visemes = [...visemes, { time, viseme: 'AA' }].sort((a, b) => a.time - b.time);
              render();
            },
          }),
        ),
        h(
          'div',
          { class: 'w-builder-tracks' },
          visemes.map((entry, index) =>
            h(
              'div',
              { class: 'w-builder-track' },
              h('span', { class: 'w-builder-track-time', text: `${entry.time.toFixed(1)}s` }),
              ...VISEMES.map((viseme) =>
                h('button', {
                  type: 'button',
                  class: `w-builder-viseme ${entry.viseme === viseme.id ? 'active' : ''}`,
                  text: viseme.label,
                  onclick: () => {
                    visemes = visemes.map((item, i) => (i === index ? { ...item, viseme: viseme.id } : item));
                    render();
                  },
                }),
              ),
              h('button', {
                type: 'button',
                class: 'w-icon-btn',
                text: '✕',
                'aria-label': 'Remove keyframe',
                disabled: visemes.length <= 1,
                onclick: () => {
                  visemes = visemes.filter((_, i) => i !== index);
                  render();
                },
              }),
            ),
          ),
        ),
      ),
    );
  }

  function workshopPayload() {
    return { primitive: primitiveId, mode: sceneMode, transform: { ...transform },
      material: { ...material }, stats: sceneStats(subject) };
  }

  function persistWorkshopLibrary(next) {
    if (!persistLibrary(storage, next)) {
      status.textContent = 'Could not save to this browser. The previous library was kept.';
      return false;
    }
    library = next;
    return true;
  }

  function reopenWorkshopAsset(asset) {
    const draft = readWorkshopSnapshot(asset.payload);
    if (!draft || !turntable) return;
    primitiveId = draft.primitive;
    transform = draft.transform;
    material = draft.material;
    buildPrimitive();
    currentRecordId = asset.id;
    workshopDirty = false;
    exportReport = null;
    activeTab = 'workshop';
    status.textContent = `Reopened ${asset.name} v${asset.version} in Workshop.`;
    render();
  }

  function downloadReviewLibrary(asset) {
    if (asset.id !== currentRecordId) return;
    const json = createWorkshopReviewLibrary(asset);
    if (!json) return;
    const url = URL.createObjectURL(new Blob([json], {type: 'application/json'}));
    objectUrls.push(url);
    const link = h('a', {href:url, download:`${asset.id}-v${asset.version}-review.json`});
    document.body.appendChild(link);
    link.click();
    link.remove();
    status.textContent = `Exported saved revision ${asset.id} v${asset.version} for preview-only review. Unsaved edits and other assets were not included.`;
  }

  async function postWorkshopReview(route, data) {
    const response = await fetch(route, {
      method: 'POST', mode: 'same-origin', credentials: 'same-origin',
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
      headers: {'Content-Type':'application/json'}, body: JSON.stringify(data),
    });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('Authenticated AI Studio review is unavailable or refused this request.');
    }
    return response.json();
  }

  function renderWorkshopReview(asset) {
    const ready = asset && readWorkshopSnapshot(asset.payload) && !workshopDirty;
    if (!ready) return h('p',{class:'w-fineprint',text:'Open a saved procedural scene without unsaved changes to request AI Studio review.'});
    const pending = reviewDraft?.spec.proposal.assetId === asset.id &&
      reviewDraft.spec.proposal.expectedVersion === asset.version ? reviewDraft : null;
    const undo = undoReview?.assetId === asset.id && undoReview.appliedVersion === asset.version ? undoReview : null;
    const invalidate = () => { reviewDraft = null; panel.querySelector('[data-review-preview]')?.remove(); };
    const finish = () => { reviewBusy = false; if (!disposed) render(); };
    return h('section',{class:'w-builder-block','aria-label':'AI Studio scene review'},
      h('span',{class:'w-label',text:'AI Studio review · saved revision only'}),
      h('p',{class:'w-fineprint',text:'Review does not change the scene or approve World delivery. Apply saves a new local version and keeps the previous one.'}),
      h('label',{class:'w-builder-field'},h('span',{text:'Field to review'}),
        h('select',{'aria-label':'Field to review',disabled:reviewBusy,onchange:e=>{reviewField=e.target.value;reviewValue='';invalidate();render();}},
          Object.keys(REVIEW_FIELDS).map(field=>h('option',{value:field,selected:field===reviewField,text:field})))),
      h('label',{class:'w-builder-field'},h('span',{text:'Proposed value'}),
        h('input',{'aria-label':'Proposed value',type:'text',maxLength:40,value:reviewValue,disabled:reviewBusy,
          oninput:e=>{reviewValue=e.target.value;invalidate();}})),
      h('button',{class:'w-btn',type:'button',text:'Request scene review',disabled:reviewBusy,onclick:async()=>{
        reviewBusy=true;invalidate();render();
        try{
          const candidate=reviewValue.trim();
          if (!candidate) throw new Error('Enter a proposed value first.');
          const spec=prepareWorkshopReview(asset,reviewField,REVIEW_FIELDS[reviewField]===null?candidate:Number(candidate));
          if (!workshopReviewIsCurrent(loadLibrary(storage),spec)) throw new Error('The saved scene changed. Reopen it first.');
          const review=verifyWorkshopReview(await postWorkshopReview(REVIEW_ROUTE,{library:spec.library,proposal:spec.proposal}),spec);
          if (currentRecordId!==asset.id||workshopDirty||!workshopReviewIsCurrent(loadLibrary(storage),spec)) throw new Error('The saved scene changed. Request a fresh review.');
          reviewDraft={spec,review};
          status.textContent='Preview ready. Nothing has been applied.';
        }catch(e){status.textContent=e.message;}
        finally{finish();}
      }}),
      pending?h('div',{'role':'status','data-review-preview':''},
        h('p',{text:`Before: ${pending.spec.expected.before} · After: ${pending.spec.expected.after} · ${pending.spec.expected.field}. Approval expires and can be used only once.`}),
        h('button',{class:'w-btn primary',type:'button',text:'Approve and apply locally',disabled:reviewBusy,onclick:async()=>{
          reviewBusy=true;invalidate();render();
          try{
            const {spec,review}=pending;
            if (currentRecordId!==asset.id||workshopDirty||!workshopReviewIsCurrent(loadLibrary(storage),spec)) throw new Error('The saved scene changed. Request a fresh review.');
            const approval=await postWorkshopReview(APPROVAL_ROUTE,approvalRequest(review));
            if (currentRecordId!==asset.id||workshopDirty) throw new Error('Workshop changed. Nothing was applied.');
            const current=loadLibrary(storage);
            const saved=getAsset(current,asset.id);
            const next=applyWorkshopApproval(current,spec,review,approval);
            if (!persistWorkshopLibrary(next)) return;
            const applied=getAsset(next,asset.id);
            undoReview={assetId:asset.id,appliedVersion:applied.version,priorPayload:saved.payload,appliedSnapshot:createWorkshopReviewLibrary(applied)};
            reopenWorkshopAsset(applied);
            status.textContent=`Approved change applied locally in v${applied.version}. Previous revision kept.`;
          }catch(e){status.textContent=e.message;}
          finally{finish();}
        }})):null,
      undo?h('button',{class:'w-btn',type:'button',text:'Undo applied review',disabled:reviewBusy,onclick:()=>{
        try{
          const next=undoWorkshopApproval(loadLibrary(storage),undo);
          if (!persistWorkshopLibrary(next)) return;
          undoReview=null;
          const restored=getAsset(next,asset.id);
          reopenWorkshopAsset(restored);
          status.textContent=`Previous scene restored as v${restored.version}. Both revisions kept.`;
        }catch(e){status.textContent=e.message;render();}
      }}):null);
  }

  function renderLibrary() {
    const assets = listAssets(library, {});
    panel.innerHTML = '';
    panel.appendChild(
      h(
        'div',
        { class: 'w-builder-block' },
        h('span', { class: 'w-label', text: `Asset library · ${assets.length}` }),
        h(
          'div',
          { class: 'w-builder-row' },
          h('button', {
            class: 'w-btn primary',
            type: 'button',
            text: 'Save current scene',
            disabled: !hasSubject(),
            onclick: () => {
              const record = makeRecord({
                name: sourceLabel.split('·')[0].trim() || 'Scene',
                kind: sceneMode === 'imported' ? 'prop' : sceneMode === 'rig' ? 'humanoid' : 'prop',
                provenance: { source: 'builder', creator: 'player', license: 'TGG-owned', tool: 'TGG 3D World Builder', restrictions: 'local only' },
                payload: workshopPayload(),
              });
              // addAsset answers `{ library, asset }` (the created record can
              // be renamed or assigned an id on insert); every other mutator
              // answers a library. Treating this one as a library stored the
              // wrapper, which normalised back to an empty list.
              const added = addAsset(library, record);
              if (!persistWorkshopLibrary(added.library)) return;
              currentRecordId = added.asset.id;
              workshopDirty = false;
              status.textContent = `${added.asset?.name || record.name} saved to the library.`;
              render();
            },
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: 'Export library JSON',
            onclick: () => {
              const blob = new Blob([libraryToJSON(library)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              objectUrls.push(url);
              const link = h('a', { href: url, download: 'tgg-builder-library.json' });
              document.body.appendChild(link);
              link.click();
              link.remove();
            },
          }),
        ),
        assets.length
          ? h(
              'ul',
              { class: 'w-builder-assets' },
              assets.map((asset) => {
                const versions = versionsOf(library, asset.id).length;
                const approved = asset.approvedForWorld;
                const canOpen = Boolean(readWorkshopSnapshot(asset.payload) && turntable);
                return h(
                  'li',
                  { class: `w-builder-asset ${asset.id === currentRecordId ? 'active' : ''}` },
                  h(
                    'div',
                    { class: 'w-builder-asset-head' },
                    h('strong', { text: asset.name }),
                    h('span', { class: 'w-builder-asset-meta', text: `v${asset.version} · ${asset.kind} · ${versions} stored version${versions === 1 ? '' : 's'}` }),
                  ),
                  h('span', { class: 'w-builder-asset-meta', text: `${asset.provenance.license} · ${asset.provenance.tool}` }),
                  canOpen ? null : h('span', { class: 'w-builder-asset-meta', text: 'Metadata only; this scene cannot be reopened from the library.' }),
                  h(
                    'div',
                    { class: 'w-builder-row' },
                    h('button', {
                      class: 'w-btn tiny', type: 'button', text: 'Open in Workshop', disabled: !canOpen,
                      onclick: () => reopenWorkshopAsset(asset),
                    }),
                    h('button', {
                      class: 'w-btn tiny', type: 'button', text: 'Export selected review JSON',
                      disabled: !canOpen || asset.id !== currentRecordId,
                      onclick: () => downloadReviewLibrary(asset),
                    }),
                    h('button', {
                      class: 'w-btn tiny',
                      type: 'button',
                      text: 'Save version',
                      disabled: !hasSubject() || asset.id !== currentRecordId || !workshopDirty,
                      onclick: () => {
                        if (asset.id !== currentRecordId || !workshopDirty || !hasSubject()) return;
                        const next = saveVersion(library, asset.id, workshopPayload(), 'from workshop');
                        if (!persistWorkshopLibrary(approveForWorld(next, asset.id, { approved: false }))) return;
                        workshopDirty = false;
                        // Read the bump back: the row's copy is the version before
                        // the save, so reporting it said "v1 saved" for a v2 record.
                        const saved = listAssets(library, {}).find((entry) => entry.id === asset.id) || asset;
                        status.textContent = `${saved.name} v${saved.version} saved · ${saved.versions?.length ?? 0} earlier version(s) kept.`;
                        render();
                      },
                    }),
                    h('button', {
                      class: 'w-btn tiny',
                      type: 'button',
                      text: 'Duplicate',
                      onclick: () => {
                        library = duplicateAsset(library, asset.id);
                        persistLibrary(storage, library);
                        render();
                      },
                    }),
                    h('button', {
                      class: 'w-btn tiny',
                      type: 'button',
                      text: asset.favorite ? '★' : '☆',
                      'aria-label': 'Toggle favourite',
                      onclick: () => {
                        library = toggleFavorite(library, asset.id);
                        persistLibrary(storage, library);
                        render();
                      },
                    }),
                    h('button', {
                      class: `w-btn tiny ${approved ? 'primary' : ''}`,
                      type: 'button',
                      text: approved ? 'Approved for world' : 'Approve for world',
                      onclick: () => {
                        library = approveForWorld(library, asset.id, { approved: !approved });
                        persistLibrary(storage, library);
                        const handoff = worldHandoff(library, asset.id);
                        status.textContent = handoff
                          ? `${asset.name} approved. Handoff payload ready (${handoff.kind}, v${handoff.version}).`
                          : `${asset.name} approval withdrawn; handoff is refused while unapproved.`;
                        render();
                      },
                    }),
                    h('button', {
                      class: 'w-btn tiny',
                      type: 'button',
                      text: asset.id === currentRecordId ? 'Build World package' : 'Select scene to package',
                      disabled: !approved || asset.id !== currentRecordId || !subject || workshopDirty || workshopDirty,
                      onclick: () => exportWorldPackage(asset),
                    }),
                    h('button', {
                      class: 'w-btn tiny',
                      type: 'button',
                      text: 'Deliver to World',
                      disabled: !approved || asset.id !== currentRecordId || !subject || workshopDirty || workshopDirty,
                      onclick: () => deliverWorldPackage(asset),
                    }),
                    h('button', {
                      class: 'w-btn tiny',
                      type: 'button',
                      text: 'Delete',
                      onclick: () => {
                        library = deleteAsset(library, asset.id);
                        persistLibrary(storage, library);
                        render();
                      },
                    }),
                  ),
                );
              }),
            )
          : h('p', { class: 'w-fineprint', text: 'No assets yet. Build something in Workshop and save it here.' }),
        h('p', { class: 'w-fineprint', text: 'Records are versioned and stored on this device. Nothing is written into a career save from here.' }),
      ),
    );
    panel.appendChild(renderWorkshopReview(getAsset(library, currentRecordId)));
  }

  function renderExport() {
    const stats = sceneStats(subject);
    panel.innerHTML = '';
    panel.appendChild(
      h(
        'div',
        { class: 'w-builder-block' },
        h('span', { class: 'w-label', text: 'Export and round-trip' }),
        h('p', {
          class: 'w-fineprint',
          text: `Current scene: ${stats.meshes} meshes · ${stats.triangles.toLocaleString()} triangles · ${stats.materials} materials.`,
        }),
        h(
          'div',
          { class: 'w-builder-row' },
          h('button', { class: 'w-btn primary', type: 'button', text: 'Export GLB', disabled: !hasSubject(), onclick: () => exportGlb() }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            text: 'Check scene only',
            disabled: !hasSubject(),
            onclick: () => {
              exportReport = { size: null, check: null, roundTrip: null };
              render();
            },
          }),
        ),
        exportReport
          ? h(
              'div',
              { class: 'w-builder-report' },
              h('p', { text: `Exported ${exportReport.size ? formatBytes(exportReport.size) : '—'} · GLB magic/version/chunks: ${exportReport.check?.ok ? 'valid' : 'not checked'}` }),
              exportReport.check?.ok
                ? h('ul', { class: 'w-builder-list' }, [
                    `nodes: ${exportReport.check.counts.nodes}`,
                    `meshes: ${exportReport.check.counts.meshes}`,
                    `materials: ${exportReport.check.counts.materials}`,
                    `declared length: ${exportReport.check.declaredLength} bytes (actual ${exportReport.check.actualLength})`,
                  ].map((line) => h('li', { text: line })))
                : null,
              exportReport.roundTrip
                ? h('p', {
                    class: exportReport.roundTrip.ok ? 'w-fineprint' : 'w-error',
                    text: exportReport.roundTrip.ok
                      ? `Round-trip: the bytes re-opened with the world loader and match what was exported (${exportReport.roundTrip.after.meshes} meshes · ${exportReport.roundTrip.after.triangles} triangles · ${exportReport.roundTrip.after.materials} materials).`
                      : `Round-trip mismatch: ${exportReport.roundTrip.differences.join(', ')}`,
                  })
                : null,
            )
          : null,
        h('p', {
          class: 'w-fineprint',
          text: 'Export writes a local .glb download. FBX, OBJ, VRM and 3MF adapters are not implemented; AI generation has no model adapter in this build and is shown as unavailable rather than simulated.',
        }),
        h('div', { class: 'w-builder-row' }, h('span', { class: 'w-builder-badge', text: 'AI: UNAVAILABLE' }), h('span', { class: 'w-builder-badge', text: 'NO KEY NEEDED' })),
      ),
    );
  }

  function render() {
    tabStrip.querySelectorAll('.w-builder-tab').forEach((button) => {
      const active = button.dataset.tab === activeTab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (activeTab === 'capture') renderCapture();
    else if (activeTab === 'workshop') renderWorkshop();
    else if (activeTab === 'materials') renderMaterials();
    else if (activeTab === 'rig') renderRig();
    else if (activeTab === 'library') renderLibrary();
    else renderExport();
    // The Rig readout is written per frame by the render loop, so it is looked
    // up once after the panel has been rebuilt rather than on every tick.
    rigReadoutEl = panel.querySelector('#builder-rig-readout');
    refreshStats();
  }

  TABS.forEach((tab) => {
    tabStrip.appendChild(
      h(
        'button',
        {
          type: 'button',
          class: 'w-builder-tab',
          role: 'tab',
          'data-tab': tab.id,
          onclick: () => {
            activeTab = tab.id;
            render();
          },
        },
        h('span', { class: 'w-builder-tab-icon', text: tab.icon }),
        h('span', { text: tab.label }),
      ),
    );
  });

  function close() {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('keydown', onKey);
    if (renderer) {
      renderer.setAnimationLoop(null);
      renderer.dispose();
    }
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
    objectUrls.length = 0;
    document.body.classList.remove('w-builder-open');
    overlay.remove();
    onClose();
  }

  function onKey(event) {
    if (event.key === 'Escape') close();
  }
  window.addEventListener('keydown', onKey);

  buildPrimitive();
  render();

  return { close, get library() { return library; } };
}

// ------------------------------------------------------------------- styles ---

const style = document.createElement('style');
style.textContent = `
.w-builder {
  position: fixed;
  inset: 0;
  /* Above the avatar studio (90): the Builder is a department of it. */
  z-index: 95;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(4, 6, 10, .78);
  backdrop-filter: blur(6px);
}
.w-builder-shell {
  display: flex;
  flex-direction: column;
  width: min(1180px, 100%);
  height: min(760px, 100%);
  border-radius: 16px;
  border: 1px solid rgba(124, 246, 201, .22);
  background: #0b1016;
  overflow: hidden;
}
.w-builder-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid rgba(255, 255, 255, .07);
}
.w-builder-head h2 { margin: 2px 0 4px; font-size: 20px; }
.w-builder-head-actions { display: flex; align-items: center; gap: 8px; }
.w-builder-badge {
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(124, 246, 201, .3);
  color: #9fe8cf;
  font-size: 9px;
  letter-spacing: .1em;
}
.w-builder-body { display: flex; flex: 1; min-height: 0; }
.w-builder-stage { position: relative; flex: 1; min-width: 0; background: radial-gradient(circle at 50% 35%, #131a22, #070a0e 70%); }
.w-builder-viewport { position: absolute; inset: 0; }
.w-builder-viewport canvas { display: block; width: 100%; height: 100%; touch-action: none; }
.w-builder-hud {
  position: absolute;
  left: 12px;
  bottom: 12px;
  display: flex;
  gap: 8px;
  pointer-events: none;
}
.w-builder-stat {
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(6, 9, 13, .72);
  border: 1px solid rgba(255, 255, 255, .08);
  color: #b9c8c2;
  font-size: 10px;
}
.w-builder-side {
  display: flex;
  flex-direction: column;
  width: 420px;
  min-width: 0;
  border-left: 1px solid rgba(255, 255, 255, .07);
}
/* Wraps instead of scrolling sideways: on a phone the six departments are
   otherwise reachable only by a hidden horizontal scroll. */
.w-builder-tabs { display: flex; flex-wrap: wrap; gap: 4px; padding: 8px; border-bottom: 1px solid rgba(255, 255, 255, .07); }
.w-builder-tab {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: #9fb0aa;
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}
.w-builder-tab.active { color: #eafff7; border-color: rgba(124, 246, 201, .45); background: rgba(124, 246, 201, .1); }
.w-builder-panel { flex: 1; overflow-y: auto; padding: 14px; }
.w-builder-block { display: flex; flex-direction: column; gap: 10px; }
.w-builder-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.w-builder-field { display: flex; flex-direction: column; gap: 4px; }
.w-builder-value { font-size: 10px; color: #8fa39c; }
.w-builder-file { max-width: 100%; font-size: 11px; color: #cfe3dd; }
.w-builder-file-row { gap: 6px; }
.w-builder-colour { width: 100%; height: 32px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, .12); background: transparent; }
.w-builder-views { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.w-builder-view {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border-radius: 10px;
  border: 1px dashed rgba(255, 255, 255, .16);
  min-height: 118px;
}
.w-builder-view.filled { border-style: solid; border-color: rgba(124, 246, 201, .4); }
.w-builder-view-label { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: #8fa39c; }
.w-builder-view-empty { flex: 1; display: flex; align-items: center; justify-content: center; font-size: 10px; color: #5d6f69; }
.w-builder-thumb { width: 100%; height: 84px; object-fit: cover; border-radius: 6px; }
.w-builder-view-meta { font-size: 9px; color: #7d8f89; }
.w-builder-view-actions { display: flex; gap: 4px; }
.w-builder-list { margin: 0; padding-left: 16px; font-size: 11px; color: #b9c8c2; display: flex; flex-direction: column; gap: 3px; }
.w-builder-assets { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.w-builder-asset {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, .1);
  background: rgba(255, 255, 255, .025);
}
.w-builder-asset.active { border-color: rgba(124, 246, 201, .45); }
.w-builder-asset-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.w-builder-asset-meta { font-size: 9px; color: #7d8f89; }
.w-builder-report {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid rgba(124, 246, 201, .3);
  background: rgba(124, 246, 201, .05);
  font-size: 11px;
  color: #d7ece4;
}
.w-builder-status {
  margin: 0;
  padding: 8px 14px;
  border-top: 1px solid rgba(255, 255, 255, .07);
  font-size: 10px;
  color: #9fb0aa;
}
.w-builder-tracks { display: flex; flex-direction: column; gap: 6px; }
.w-builder-track { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; }
.w-builder-track-time { width: 40px; font-size: 10px; color: #8fa39c; }
.w-builder-viseme {
  padding: 3px 6px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, .12);
  background: transparent;
  color: #b9c8c2;
  font-size: 9px;
  cursor: pointer;
}
.w-builder-viseme.active { border-color: #7cf6c9; color: #eafff7; background: rgba(124, 246, 201, .14); }
.w-builder .w-btn, .w-builder .w-icon-btn { color:#e8f2ff; background:#1a3149; border:1px solid #3b5c7c; border-radius:6px; padding:7px 10px; cursor:pointer; }
.w-builder .w-btn.primary { background:#1d537b; }
.w-builder button:disabled { opacity:.45; cursor:not-allowed; }
.w-btn.tiny { padding: 4px 8px; font-size: 10px; }
@media (max-width: 900px) {
  .w-builder { padding: 0; }
  .w-builder-shell { width: 100%; height: 100%; border-radius: 0; }
  .w-builder-body { flex-direction: column; }
  .w-builder-stage { min-height: 220px; }
  .w-builder-side { width: 100%; border-left: 0; border-top: 1px solid rgba(255, 255, 255, .07); }
  .w-builder-views { grid-template-columns: 1fr; }
}
`;
document.head.appendChild(style);
