/**
 * TGG Graphics Studio — application shell.
 *
 * A standalone asset-production workspace: import a GLB/glTF, read what is
 * actually inside it, optimize for PC or mobile, apply TGG presets, export and
 * re-import the result. The numbers in the inspector come from the exported
 * file, not from the in-memory scene.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { inspectObject, formatBytes, formatCount } from './graphics/inspect.js';
import { exportLODChain, processGLB } from './graphics/pipeline.js';
import { buildLODChain, createLODSwitcher, lodReduction } from './graphics/lod.js';
import {
  LIGHTING_PRESETS,
  MATERIAL_PRESETS,
  PROFILE_BUDGETS,
  applyLightingPreset,
  applyMaterialPresetToRoot,
  budgetReport,
} from './graphics/presets.js';
import './graphics.css';

const SAMPLE = 'assets/studio/studio-monolith-source.glb';
const SAMPLE_NAME = 'TGG Studio Monolith (source)';
const TEXTURED_SAMPLE = 'assets/studio/textured-block-source.glb';
const TEXTURED_SAMPLE_NAME = 'Weathered concrete block (textured)';

const state = {
  buffer: null,
  name: 'No asset',
  profile: 'pc',
  result: null,
  mode: 'optimized',
  lighting: null,
  busy: false,
  lod: null,
  lodSwitcher: null,
};

const dom = {
  root: document.querySelector('#graphics-root'),
};



function mount() {
  dom.root.innerHTML = `
    <header class="gx-header">
      <div class="gx-brand">
        <span class="gx-mark">TGG</span>
        <div>
          <strong>Graphics Studio</strong>
          <span>import · inspect · optimize · export</span>
        </div>
      </div>
      <nav class="gx-nav">
        <a href="./world.html">TGG World</a>
        <a href="./forge.html">3D Forge</a>
        <a href="./index.html">Universe</a>
      </nav>
    </header>
    <main class="gx-main">
      <aside class="gx-panel gx-left">
        <section class="gx-card">
          <h2>Asset</h2>
          <label class="gx-drop" id="gx-drop">
            <input id="gx-file" type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" hidden />
            <strong>Drop a GLB or glTF here</strong>
            <span>or click to choose a file · nothing is uploaded</span>
          </label>
          <button class="gx-btn" id="gx-sample" type="button">Load monolith sample</button>
          <button class="gx-btn" id="gx-sample-textured" type="button">Load textured sample</button>
          <p class="gx-file" id="gx-fileinfo">No asset loaded</p>
        </section>
        <section class="gx-card">
          <h2>Quality profile</h2>
          <div class="gx-segment" id="gx-profile">
            <button type="button" data-profile="pc" class="active">PC · High</button>
            <button type="button" data-profile="mobile">Mobile · Fast</button>
          </div>
          <ul class="gx-budgets" id="gx-budgets"></ul>
        </section>
        <section class="gx-card">
          <h2>Look development</h2>
          <label class="gx-field">Material preset
            <select id="gx-material">${MATERIAL_PRESETS.map((preset) => `<option value="${preset.id}">${preset.label}</option>`).join('')}</select>
          </label>
          <button class="gx-btn" id="gx-apply-material" type="button">Apply to optimized asset</button>
          <label class="gx-field">Lighting preset
            <select id="gx-lighting">${LIGHTING_PRESETS.map((preset) => `<option value="${preset.id}">${preset.label}</option>`).join('')}</select>
          </label>
        </section>
        <section class="gx-card">
          <h2>Export</h2>
          <button class="gx-btn primary" id="gx-export" type="button" disabled>Download optimized GLB</button>
          <p class="gx-note">The export is validated and re-imported before these numbers are shown.</p>
        </section>
      </aside>
      <section class="gx-stage">
        <div class="gx-viewport" id="gx-viewport"></div>
        <div class="gx-stage-bar">
          <div class="gx-toggle" id="gx-mode">
            <button type="button" data-mode="optimized" class="active">Optimized</button>
            <button type="button" data-mode="source" disabled>Source</button>
          </div>
          <span id="gx-stage-stats">Import an asset to begin</span>
          <button class="gx-btn small" id="gx-wire" type="button" aria-pressed="false">Wireframe</button>
        </div>
      </section>
      <aside class="gx-panel gx-right">
        <section class="gx-card">
          <h2>Inspection</h2>
          <div class="gx-stats" id="gx-stats"></div>
        </section>
        <section class="gx-card">
          <h2>Optimization</h2>
          <div class="gx-diff" id="gx-diff"></div>
          <ul class="gx-actions" id="gx-actions"></ul>
          <p class="gx-note" id="gx-validation">No export yet.</p>
        </section>
        <section class="gx-card">
          <h2>LOD chain</h2>
          <button class="gx-btn" id="gx-lod-build" type="button" disabled>Generate LOD chain</button>
          <label class="gx-field">Camera distance <output id="gx-lod-distance-value">0 m</output>
            <input id="gx-lod-distance" type="range" min="0" max="80" step="1" value="0" />
          </label>
          <ul class="gx-lod" id="gx-lod-levels"><li class="gx-empty">Generate a chain: levels switch by camera distance.</li></ul>
          <p class="gx-note" id="gx-lod-note">Each level is exported, validated and re-imported before it is listed.</p>
        </section>
        <section class="gx-card">
          <h2>Materials &amp; textures</h2>
          <ul class="gx-materials" id="gx-materials"></ul>
        </section>
        <section class="gx-card">
          <h2>Animations</h2>
          <ul class="gx-animations" id="gx-animations"><li class="gx-empty">None</li></ul>
        </section>
      </aside>
    </main>
    <footer class="gx-status" id="gx-status" aria-live="polite">Ready</footer>
  `;

  buildViewport();
  bindControls();
  setLighting(state.lighting || LIGHTING_PRESETS[0].id);
}

/* ----------------------------------------------------------------- viewport */

let renderer;
let scene;
let camera;
let controls;
let assetRoot;
let grid;
let frameId = 0;

function buildViewport() {
  const host = document.querySelector('#gx-viewport');
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#080a0e');
  camera = new THREE.PerspectiveCamera(38, 1, 0.05, 200);
  camera.position.set(3.2, 2.4, 4.4);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 1, 0);
  controls.maxDistance = 24;
  controls.minDistance = 0.7;

  grid = new THREE.GridHelper(24, 24, 0x1d2a2c, 0x121a1c);
  grid.position.y = -0.001;
  scene.add(grid);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(12, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#0b1013', roughness: 0.9, metalness: 0.1 }),
  );
  floor.position.y = -0.002;
  scene.add(floor);

  const resize = () => {
    const width = host.clientWidth || 1;
    const height = host.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  const animate = () => {
    frameId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  };
  animate();
}

function setLighting(id) {
  if (state.lighting) state.lighting.dispose();
  state.lighting = applyLightingPreset(scene, id);
  if (state.lighting) {
    renderer.toneMappingExposure = state.lighting.exposure;
    scene.background = new THREE.Color(LIGHTING_PRESETS.find((preset) => preset.id === id)?.background || '#080a0e');
  }
  document.querySelector('#gx-lighting').value = id;
  frameAsset();
}

function showScene(name) {
  if (!state.result?.source?.scene) return;
  const next = name === 'source' ? state.result.source.scene : state.result.optimizedScene;
  if (!next) return;
  state.mode = name;
  if (assetRoot) {
    scene.remove(assetRoot);
  }
  if (lodRoot) {
    scene.remove(lodRoot);
    lodRoot = null;
  }
  assetRoot = new THREE.Group();
  assetRoot.name = 'preview';
  assetRoot.add(next);
  scene.add(assetRoot);
  applyViewTransform();
  document.querySelectorAll('#gx-mode button').forEach((button) => {
    button.classList.toggle('active', button.dataset.mode === name);
  });
  const stats = name === 'source' ? state.result.before : state.result.after;
  document.querySelector('#gx-stage-stats').textContent =
    `${name === 'source' ? 'Source' : 'Optimized (re-imported)'} · ${stats.drawCalls} draws · ${formatCount(stats.triangles)} tris · ${formatBytes(stats.bytes)}`;
}

/** Both variants share one transform, so A/B swaps the asset, not the framing. */
let viewTransform = { scale: 1, centre: new THREE.Vector3(), baseY: 0 };

function applyViewTransform() {
  const target = lodRoot || assetRoot;
  if (!target) return;
  const { scale, centre, baseY } = viewTransform;
  target.scale.setScalar(scale);
  // Centre on X/Z and stand the asset on the grid instead of its own origin.
  target.position.set(-centre.x * scale, -baseY * scale, -centre.z * scale);
}

/* --------------------------------------------------------------------- LOD */

let lodRoot = null;

async function generateLODChain() {
  if (!state.result?.optimizedScene || state.busy) return;
  state.busy = true;
  document.querySelector('#gx-lod-build').disabled = true;
  status(`Generating the ${PROFILE_BUDGETS[state.profile].label} LOD chain…`);
  try {
    const chain = buildLODChain(state.result.optimizedScene, { profile: state.profile, name: state.name });
    const exported = await exportLODChain(chain, { animations: state.result.source.animations });
    state.lod = { chain, exported };
    renderLOD(chain, exported);
    showLOD();
  } catch (error) {
    status(`LOD chain failed: ${error.message}`, 'warn');
  } finally {
    state.busy = false;
    document.querySelector('#gx-lod-build').disabled = false;
  }
}

/** Preview the re-imported exports, not the in-memory chain. */
function showLOD() {
  if (!state.lod?.exported?.levels?.length) return;
  if (lodRoot) {
    scene.remove(lodRoot);
    lodRoot = null;
  }
  if (assetRoot) {
    scene.remove(assetRoot);
    assetRoot = null;
  }
  lodRoot = new THREE.Group();
  lodRoot.name = 'lod-preview';
  const levels = [];
  state.lod.exported.levels.forEach((level) => {
    if (!level.scene) return;
    lodRoot.add(level.scene);
    levels.push({ ...level, root: level.scene });
  });
  scene.add(lodRoot);
  applyViewTransform();

  state.lod.levels = levels;
  state.lodSwitcher = createLODSwitcher(levels, { center: viewTransform.centre });
  const slider = document.querySelector('#gx-lod-distance');
  const furthest = levels[levels.length - 1]?.distance || 40;
  slider.max = String(Math.ceil(furthest * 1.4));
  slider.value = '0';
  document.querySelector('#gx-lod-distance-value').textContent = '0 m';
  markActiveLevel(state.lodSwitcher.setDistance(0));
  status(`${state.lod.exported.levels.length} LOD levels exported, validated and re-imported · drag the distance slider to switch`);
}

function markActiveLevel(index) {
  document.querySelectorAll('#gx-lod-levels [data-level]').forEach((row) => {
    row.toggleAttribute('data-active', Number(row.dataset.level) === index);
  });
  const levels = state.lod?.exported?.levels;
  const level = levels?.[index];
  if (!level) return;
  document.querySelector('#gx-stage-stats').textContent =
    `${level.label} (re-imported) · ${level.drawCalls} draws · ${formatCount(level.triangles)} tris · ${formatBytes(level.bytes)} · ${lodReduction(levels, index)}% under LOD0`;
}

function renderLOD(chain, exported) {
  const rows = exported.levels
    .map(
      (level) => `<li class="gx-lod-level" data-level="${level.index}">
        <strong>${level.label}</strong>
        <span>${level.distance} m</span>
        <span>${formatCount(level.triangles)}</span>
        <span>${level.drawCalls}</span>
        <span>${formatBytes(level.bytes)}</span>
        <span class="${level.validation.ok ? 'gx-ok' : 'gx-bad'}">${level.validation.ok ? 'valid' : 'failed'}</span>
        <span>${lodReduction(exported.levels, level.index)}%</span>
      </li>`,
    )
    .join('');
  document.querySelector('#gx-lod-levels').innerHTML =
    `<li class="gx-lod-head"><strong>Level</strong><span>Switch at</span><span>Triangles</span><span>Draws</span><span>GLB</span><span>Export</span><span>Saved</span></li>${rows}`;
  const preserved = chain.preserved?.total
    ? ` · ${chain.preserved.total} skinned/instanced/morph mesh(es) kept unmodified`
    : '';
  const note = document.querySelector('#gx-lod-note');
  note.textContent = `${exported.levels.length} levels · ${exported.ok ? 'every export validated and re-imported' : 'at least one export failed'}${preserved}`;
  note.dataset.tone = exported.ok ? '' : 'warn';
}

function frameAsset() {
  if (!state.result?.source?.scene) return;
  const bounds = new THREE.Box3().setFromObject(state.result.source.scene);
  if (bounds.isEmpty()) return;
  const size = bounds.getSize(new THREE.Vector3());
  const centre = bounds.getCenter(new THREE.Vector3());
  const max = Math.max(size.x, size.y, size.z) || 1;
  const scale = 2.2 / max;
  viewTransform = { scale, centre, baseY: bounds.min.y };
  const height = size.y * scale;
  const width = Math.max(size.x, size.z) * scale;
  controls.target.set(0, height * 0.5, 0);
  camera.position.set(width * 1.35 + 1.6, height * 0.75 + 0.9, width * 1.8 + 2.2);
  camera.near = Math.max(0.02, (max * scale) / 100);
  camera.far = 200;
  camera.updateProjectionMatrix();
  if (grid) grid.position.y = 0;
  showScene(state.mode);
}

/* ----------------------------------------------------------------- controls */

function bindControls() {
  const fileInput = document.querySelector('#gx-file');
  const drop = document.querySelector('#gx-drop');
  drop.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) importFile(file);
  });
  ['dragenter', 'dragover'].forEach((event) => {
    drop.addEventListener(event, (e) => {
      e.preventDefault();
      drop.classList.add('over');
    });
  });
  ['dragleave', 'drop'].forEach((event) => {
    drop.addEventListener(event, (e) => {
      e.preventDefault();
      drop.classList.remove('over');
    });
  });
  drop.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (file) importFile(file);
  });

  document.querySelector('#gx-sample').addEventListener('click', loadSample);
  document.querySelector('#gx-sample-textured').addEventListener('click', loadTexturedSample);

  document.querySelectorAll('#gx-profile button').forEach((button) => {
    button.addEventListener('click', () => {
      state.profile = button.dataset.profile;
      document.querySelectorAll('#gx-profile button').forEach((entry) => {
        entry.classList.toggle('active', entry === button);
      });
      if (state.buffer) process(state.buffer, state.name);
    });
  });

  document.querySelectorAll('#gx-mode button').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.disabled) return;
      showScene(button.dataset.mode);
    });
  });

  document.querySelector('#gx-apply-material').addEventListener('click', () => {
    if (!state.result?.optimizedScene) return;
    const id = document.querySelector('#gx-material').value;
    const applied = applyMaterialPresetToRoot(state.result.optimizedScene, id);
    state.result.after = inspectObject(state.result.optimizedScene, {
      bytes: state.result.after.bytes,
      animations: state.result.source.animations,
    });
    renderMaterials(state.result.after);
    renderStats(state.result.after, state.result);
    renderBudgets(state.result.after);
    showScene('optimized');
    status(`Applied ${MATERIAL_PRESETS.find((preset) => preset.id === id)?.label} to ${applied.materials} materials`);
  });

  document.querySelector('#gx-lighting').addEventListener('change', (event) => {
    setLighting(event.target.value);
    status(`Lighting: ${LIGHTING_PRESETS.find((preset) => preset.id === event.target.value)?.label}`);
  });

  document.querySelector('#gx-wire').addEventListener('click', (event) => {
    const button = event.currentTarget;
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(on));
    assetRoot?.traverse((node) => {
      if (!node.isMesh) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => {
        if (material) material.wireframe = on;
      });
    });
  });

  document.querySelector('#gx-export').addEventListener('click', exportAsset);

  document.querySelector('#gx-lod-build').addEventListener('click', generateLODChain);
  document.querySelector('#gx-lod-distance').addEventListener('input', (event) => {
    if (!state.lodSwitcher) return;
    const distance = Number(event.target.value);
    const index = state.lodSwitcher.setDistance(distance);
    document.querySelector('#gx-lod-distance-value').textContent = `${distance} m`;
    markActiveLevel(index);
  });
}

function status(message, tone = '') {
  const el = document.querySelector('#gx-status');
  el.textContent = message;
  el.dataset.tone = tone;
}

async function loadSample() {
  return loadDemo(SAMPLE, SAMPLE_NAME);
}

async function loadTexturedSample() {
  return loadDemo(TEXTURED_SAMPLE, TEXTURED_SAMPLE_NAME);
}

async function loadDemo(url, name) {
  try {
    status(`Loading ${name}…`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const buffer = await response.arrayBuffer();
    await process(buffer, name);
  } catch (error) {
    status(`Sample unavailable: ${error.message}. Drop a GLB instead.`, 'warn');
  }
}

async function importFile(file) {
  try {
    status(`Reading ${file.name}…`);
    const buffer = await file.arrayBuffer();
    await process(buffer, file.name);
  } catch (error) {
    status(`Could not read ${file.name}: ${error.message}`, 'warn');
  }
}

/* -------------------------------------------------------------------- work */

async function process(buffer, name) {
  if (state.busy) return;
  state.busy = true;
  state.buffer = buffer;
  state.name = name;
  document.querySelector('#gx-fileinfo').textContent = `${name} · ${formatBytes(buffer.byteLength)}`;
  document.querySelector('#gx-mode [data-mode="source"]').disabled = true;
  document.querySelector('#gx-export').disabled = true;
  status(`Processing ${name} for ${PROFILE_BUDGETS[state.profile].label}…`);

  const result = await processGLB(buffer, { name, profile: state.profile });
  state.busy = false;

  if (!result.ok) {
    status(result.error ? `Failed: ${result.error}` : `Validation failed: ${result.validation?.errors?.join('; ')}`, 'warn');
    document.querySelector('#gx-validation').textContent = result.error || result.validation?.errors?.join('; ') || 'Export failed.';
    return;
  }

  state.result = result;
  state.mode = 'optimized';
  state.lod = null;
  state.lodSwitcher = null;
  document.querySelector('#gx-lod-build').disabled = false;
  document.querySelector('#gx-lod-levels').innerHTML = '<li class="gx-empty">Generate a chain: levels switch by camera distance.</li>';
  document.querySelector('#gx-lod-note').textContent = 'Each level is exported, validated and re-imported before it is listed.';
  document.querySelector('#gx-mode [data-mode="source"]').disabled = false;
  document.querySelector('#gx-export').disabled = false;
  frameAsset();
  renderStats(result.after, result);
  renderDiff(result);
  renderBudgets(result.after);
  renderActions(result);
  renderMaterials(result.after);
  renderAnimations(result.after);
  document.querySelector('#gx-validation').textContent = result.validation.ok
    ? `GLB validated · ${formatBytes(result.after.bytes)} · re-imported with ${result.after.meshes} mesh${result.after.meshes === 1 ? '' : 'es'}`
    : `Validation errors: ${result.validation.errors.join('; ')}`;
  status(`${name} · ${result.diff.drawCalls.before} → ${result.diff.drawCalls.after} draws · ${formatCount(result.diff.triangles.before)} → ${formatCount(result.diff.triangles.after)} tris`);
}

function exportAsset() {
  if (!state.result?.buffer) return;
  const base = state.name.replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'asset';
  const blob = new Blob([state.result.buffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${base}-${state.profile}.glb`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  status(`Downloaded ${anchor.download} · ${formatBytes(blob.size)}`);
}

/* ----------------------------------------------------------------- render */

function statRow(label, value) {
  return `<div><span>${label}</span><strong>${value}</strong></div>`;
}

function renderStats(stats, result) {
  const before = result?.before;
  const delta = (id) => {
    if (!before) return '';
    const map = { triangles: 'triangles', drawCalls: 'drawCalls', bytes: 'bytes' };
    const diff = result.diff?.[map[id]];
    if (!diff) return '';
    return diff.percent > 0 ? `<em>−${diff.percent}%</em>` : '';
  };
  document.querySelector('#gx-stats').innerHTML = [
    statRow('Meshes', stats.meshes),
    statRow('Draw calls', `${stats.drawCalls} ${delta('drawCalls')}`),
    statRow('Triangles', `${formatCount(stats.triangles)} ${delta('triangles')}`),
    statRow('Vertices', formatCount(stats.vertices)),
    statRow('Materials', stats.materials.length),
    statRow('Textures', `${stats.textures.count}${stats.textures.maxSize ? ` · ${stats.textures.maxSize}px max` : ''}`),
    statRow('Bones', stats.bones),
    statRow('Animations', stats.animations.length),
    statRow('File', `${formatBytes(stats.bytes)} ${delta('bytes')}`),
    statRow('Bounds', stats.bounds ? stats.bounds.size.map((value) => value.toFixed(2)).join(' × ') + ' m' : '—'),
  ].join('');
}

function renderDiff(result) {
  const rows = [
    ['Draw calls', result.diff.drawCalls.before, result.diff.drawCalls.after, result.diff.drawCalls.percent],
    ['Triangles', result.diff.triangles.before, result.diff.triangles.after, result.diff.triangles.percent],
    ['File size', formatBytes(result.diff.bytes.before), formatBytes(result.diff.bytes.after), result.diff.bytes.percent],
  ];
  document.querySelector('#gx-diff').innerHTML = rows
    .map(
      ([label, before, after, percent]) =>
        `<div class="gx-diff-row"><span>${label}</span><strong>${before} → ${after}</strong><em>${percent > 0 ? `−${percent}%` : 'same'}</em></div>`,
    )
    .join('');
}

function renderBudgets(stats) {
  const report = budgetReport(stats, state.profile);
  document.querySelector('#gx-budgets').innerHTML = report.rows
    .map((row) => {
      const value = row.unit === 'B' ? formatBytes(row.value) : row.unit === 'px' ? `${row.value}px` : row.value;
      const limit = row.unit === 'B' ? formatBytes(row.limit) : row.unit === 'px' ? `${row.limit}px` : row.limit;
      return `<li class="${row.ok ? 'ok' : 'over'}"><span>${row.label}</span><strong>${value}</strong><em>${limit}</em></li>`;
    })
    .join('');
  document.querySelector('#gx-budgets').dataset.profile = report.profile;
}

function renderActions(result) {
  document.querySelector('#gx-actions').innerHTML = result.actions.length
    ? result.actions
        .map(
          (action) =>
            `<li><strong>${action.label}</strong><span>${action.detail}</span></li>`,
        )
        .join('')
    : '<li class="gx-empty">No optimization was needed for this profile.</li>';
}

function renderMaterials(stats) {
  document.querySelector('#gx-materials').innerHTML = stats.materials
    .map((material) => {
      const swatch = material.color || '#6b7280';
      const maps = material.maps.map((entry) => `${entry.slot} ${entry.width}×${entry.height}`).join(', ');
      return `<li>
        <span class="gx-swatch" style="background:${swatch}"></span>
        <div>
          <strong>${material.name}</strong>
          <span>${material.type} · rough ${material.roughness ?? '—'} · metal ${material.metalness ?? '—'}${material.emissive ? ` · emissive ${material.emissive}` : ''}</span>
          ${maps ? `<span>${maps}</span>` : ''}
        </div>
      </li>`;
    })
    .join('');
}

function renderAnimations(stats) {
  document.querySelector('#gx-animations').innerHTML = stats.animations.length
    ? stats.animations.map((clip) => `<li><strong>${clip.name}</strong><span>${clip.duration}s · ${clip.tracks} tracks</span></li>`).join('')
    : '<li class="gx-empty">None</li>';
}

/* Boot last: the viewport's state lives in module-level `let` bindings, which
   are not initialized until evaluation reaches them. */
try {
  mount();
} catch (error) {
  console.error('[TGG Graphics Studio] startup failed', error);
  document.querySelector('#graphics-root').innerHTML =
    `<pre style="padding:24px;color:#ff7d7d;white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace">TGG Graphics Studio could not start.\n\n${String(error?.stack || error)}</pre>`;
}

