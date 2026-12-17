/**
 * TGG Graphics Studio — application shell.
 *
 * A standalone asset-production workspace: import a GLB/glTF, read what is
 * actually inside it, optimize for PC or mobile, apply TGG presets, export and
 * re-import the result. The numbers in the inspector come from the exported
 * file, not from the in-memory scene.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { inspectObject, formatBytes, formatCount } from './graphics/inspect.js';
import { exportLODChain, processGLB } from './graphics/pipeline.js';
import { buildLODChain, createLODSwitcher, lodReduction } from './graphics/lod.js';
import {
  HandoffHistory,
  buildPackage,
  importPackage,
  serialisePackage,
  sha256Hex,
  transitionState,
  validatePackage,
} from './graphics/handoff.js';
import {
  LIGHTING_PRESETS,
  MATERIAL_PRESETS,
  PROFILE_BUDGETS,
  applyLightingPreset,
  applyMaterialPresetToRoot,
  budgetReport,
} from './graphics/presets.js';
import { TARGET_NAMES, assessTarget, browserTargetHint } from './graphics/target-advisor.js';
import './graphics.css';

const SAMPLE = 'assets/studio/studio-monolith-source.glb';
const SAMPLE_NAME = 'TGG Studio Monolith (source)';
const TEXTURED_SAMPLE = 'assets/studio/textured-block-source.glb';
const TEXTURED_SAMPLE_NAME = 'Weathered concrete block (textured)';

const deviceHint=browserTargetHint({
  platform:navigator.userAgentData?.platform||'',
  mobile:navigator.userAgentData?.mobile===true,
  compactTouch:window.matchMedia('(pointer: coarse) and (max-width: 740px)').matches,
});
const state = {
  advisorTarget: deviceHint.profile,
  advisorBusy: false,
  handoffBuilding: false,
  advisorLevel: null,
  buffer: null,
  name: 'No asset',
  profile: 'pc',
  result: null,
  mode: 'optimized',
  lighting: null,
  exposureStops: 0,
  busy: false,
  lod: null,
  lodSwitcher: null,
  sourceBuffer: null,
  profileResults: {},
  chains: {},
  handoff: null,
};

const handoffHistory = new HandoffHistory();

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
        <section class="gx-card" aria-label="Device Target Advisor">
          <h2>Device Target Advisor</h2>
          <p class="gx-note" id="gx-target-hint"></p>
          <label class="gx-field">Compare target
            <select id="gx-advisor-target"><option value="mobile">Android phone</option><option value="pc">Desktop PC</option></select>
          </label>
          <p class="gx-note">Rules use measured asset limits, not AI generation, GPU tests or FPS. This target does not change your Workshop profile or export settings.</p>
          <p class="gx-note" id="gx-advisor-summary" role="status"></p>
          <ul class="gx-budgets" id="gx-advisor-rows" aria-label="Target budget rows"></ul>
          <p class="gx-note" id="gx-advisor-advice"></p>
          <button class="gx-btn" id="gx-advisor-preview" type="button" disabled>Build and preview target LOD</button>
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
          <label class="gx-field" for="gx-exposure">Preview exposure</label>
          <div class="gx-row-inline">
            <input id="gx-exposure" type="range" min="-2" max="2" step="0.25" value="0" />
            <output id="gx-exposure-value" for="gx-exposure">0.00 EV</output>
          </div>
          <button class="gx-btn" id="gx-exposure-reset" type="button">Reset exposure</button>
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
          <h2>World handoff</h2>
          <label class="gx-field">Asset id <input id="gx-asset-id" value="tgg.textured-block" /></label>
          <div class="gx-row-inline">
            <label class="gx-field">Version <input id="gx-asset-version" value="1.0.0" /></label>
            <span class="gx-handoff-state" id="gx-handoff-state" data-state="draft">NO PACKAGE</span>
          </div>
          <button class="gx-btn primary" id="gx-handoff-build" type="button" disabled>Build package (both chains)</button>
          <button class="gx-btn" id="gx-handoff-validate" type="button" disabled>Validate &amp; mark ready</button>
          <button class="gx-btn" id="gx-handoff-download" type="button" disabled>Download package</button>
          <label class="gx-field">Preview chain
            <select id="gx-handoff-preview">
              <option value="pc">PC</option>
              <option value="mobile">Android</option>
            </select>
          </label>
          <label class="gx-field">Import a delivered package
            <input id="gx-handoff-file" type="file" accept=".json,application/json" />
          </label>
          <ul class="gx-checks" id="gx-handoff-checks"><li class="gx-empty">No package yet.</li></ul>
          <div class="gx-compare" id="gx-handoff-compare"></div>
          <h3>Deliveries</h3>
          <ul class="gx-history" id="gx-handoff-history"><li class="gx-empty">No deliveries yet.</li></ul>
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
  document.querySelector('#gx-advisor-target').value=state.advisorTarget;
  document.querySelector('#gx-target-hint').textContent=deviceHint.label;
  renderAdvisor();
  renderHistory();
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

function setPreviewExposure(stops) {
  state.exposureStops = stops;
  renderer.toneMappingExposure = (state.lighting?.exposure ?? 1) * 2 ** stops;
  document.querySelector('#gx-exposure').value = String(stops);
  document.querySelector('#gx-exposure-value').value = `${stops > 0 ? '+' : ''}${stops.toFixed(2)} EV`;
}

function setLighting(id) {
  if (state.lighting) state.lighting.dispose();
  state.lighting = applyLightingPreset(scene, id);
  if (state.lighting) {
    setPreviewExposure(state.exposureStops);
    scene.background = new THREE.Color(LIGHTING_PRESETS.find((preset) => preset.id === id)?.background || '#080a0e');
  }
  document.querySelector('#gx-lighting').value = id;
}

function showScene(name) {
  if (!state.result?.source?.scene) return;
  const next = name === 'source' ? state.result.source.scene : state.result.optimizedScene;
  if (!next) return;
  state.mode = name;
  state.advisorLevel=null;
  renderAdvisor();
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
  if (!state.result?.optimizedScene || state.busy || state.advisorBusy || state.handoffBuilding) return;
  state.busy = true;
  document.querySelector('#gx-lod-build').disabled = true;
  status(`Generating the ${PROFILE_BUDGETS[state.profile].label} LOD chain…`);
  try {
    const chain = buildLODChain(state.result.optimizedScene, { profile: state.profile, name: state.name });
    const exported = await exportLODChain(chain, { animations: state.result.source.animations });
    state.lod = { chain, exported };
    state.chains[state.profile] = { chain, exported };
    renderLOD(chain, exported);
    showLOD();
    renderCompare();
  } catch (error) {
    status(`LOD chain failed: ${error.message}`, 'warn');
  } finally {
    state.busy = false;
    document.querySelector('#gx-lod-build').disabled = false;
  }
}

/** Preview the re-imported exports, not the in-memory chain. */
function showLOD(startDistance=0) {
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
  slider.value=String(startDistance);
  document.querySelector('#gx-lod-distance-value').textContent=`${startDistance} m`;
  markActiveLevel(state.lodSwitcher.setDistance(startDistance));
  status(`${state.lod.exported.levels.length} LOD levels exported, validated and re-imported · drag the distance slider to switch`);
}

function markActiveLevel(index) {
  document.querySelectorAll('#gx-lod-levels [data-level]').forEach((row) => {
    row.toggleAttribute('data-active', Number(row.dataset.level) === index);
  });
  const levels = state.lod?.exported?.levels;
  const level = levels?.[index];
  if (!level) return;
  state.advisorLevel={label:level.label,profile:['android','mobile'].includes(state.lod.chain.profile)?'mobile':'pc',stats:levelStats(level)};
  renderAdvisor();
  document.querySelector('#gx-stage-stats').textContent =
    `${level.label} (re-imported) · ${level.drawCalls} draws · ${formatCount(level.triangles)} tris · ${formatBytes(level.bytes)} · ${lodReduction(levels, index)}% under LOD0`;
}

function renderLOD(chain, exported) {
  const rows = exported.levels
    .map(
      (level) => `<li class="gx-lod-level" data-level="${level.index}" data-bytes="${level.bytes}" data-triangles="${level.triangles}" data-draws="${level.drawCalls}" data-distance="${level.distance}" data-sha="${level.sha256 || ''}">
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

/* ----------------------------------------------------------------- handoff */

function setHandoffState(value) {
  const node = document.querySelector('#gx-handoff-state');
  node.dataset.state = value;
  node.textContent = String(value || 'none').toUpperCase();
}

function handoffInputs() {
  return {
    assetId: document.querySelector('#gx-asset-id').value.trim(),
    version: document.querySelector('#gx-asset-version').value.trim(),
  };
}

/**
 * The other studio profile's optimized result, produced on demand and cached.
 * The argument is a Studio profile (`pc` or `mobile`); the LOD layer maps
 * `mobile` to its own `android` chain name, so passing the LOD name here would
 * skip the mobile texture budget.
 */
async function ensureProfileResult(profile) {
  if (!PROFILE_BUDGETS[profile]) throw new Error(`Unknown studio profile ${profile}.`);
  if (state.profileResults[profile]) return state.profileResults[profile];
  if (!state.sourceBuffer) throw new Error('No source asset is loaded.');
  const result = await processGLB(state.sourceBuffer, { name: state.name, profile });
  if (!result.ok) throw new Error(result.error || `The ${profile} pass failed.`);
  state.profileResults[profile] = result;
  return result;
}

async function ensureChain(profile) {
  if (state.chains[profile]?.exported?.ok) return state.chains[profile];
  const result = await ensureProfileResult(profile);
  const chain = buildLODChain(result.optimizedScene, { profile, name: state.name });
  const exported = await exportLODChain(chain, { animations: result.source.animations });
  if (!exported.ok) throw new Error(`The ${profile} chain could not be exported.`);
  state.chains[profile] = { chain, exported };
  return state.chains[profile];
}

async function buildHandoffPackage() {
  if (!state.result || state.busy || state.advisorBusy || state.handoffBuilding) return;
  state.handoffBuilding=true;renderAdvisor();
  const button = document.querySelector('#gx-handoff-build');
  button.disabled = true;
  status('Packaging for TGG World: both chains are exported, hashed and checked…');
  try {
    const { assetId, version } = handoffInputs();
    if (!assetId) throw new Error('An asset id is required.');
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('The version must look like 1.0.0.');
    const pc = await ensureChain('pc');
    const mobile = await ensureChain('mobile');
    const current = state.profileResults[state.profile] || state.result;
    const pkg = await buildPackage({
      assetId,
      version,
      name: state.name,
      createdAt: new Date().toISOString(),
      targetProfile: state.profile,
      source: { buffer: state.sourceBuffer },
      optimized: { buffer: current.buffer },
      chains: { pc: pc.exported, mobile: mobile.exported },
      history: handoffHistory,
    });
    state.handoff = { pkg, validation: null, state: pkg.ok ? 'draft' : 'rejected' };
    setHandoffState(state.handoff.state);
    renderHandoffChecks(
      pkg.ok
        ? [
            {
              id: 'package',
              ok: true,
              detail: `Built ${pkg.manifest.totals.files} files · ${formatBytes(pkg.manifest.totals.bytes)} · ${pkg.manifest.totals.lodLevels} LOD levels · target ${pkg.manifest.targetProfile}`,
            },
          ]
        : pkg.errors.map((error) => ({ id: error.id, ok: false, detail: error.message })),
    );
    renderCompare();
    document.querySelector('#gx-handoff-validate').disabled = !pkg.ok;
    document.querySelector('#gx-handoff-download').disabled = true;
    status(
      pkg.ok
        ? `Package ${assetId}@${version}: ${pkg.manifest.totals.files} files, ${formatBytes(pkg.manifest.totals.bytes)} · ${pkg.manifest.totals.textures} textures · validate it to mark ready`
        : `Package rejected: ${pkg.errors[0].message}`,
      pkg.ok ? '' : 'warn',
    );
  } catch (error) {
    setHandoffState('rejected');
    status(`Packaging failed: ${error.message}`, 'warn');
  } finally {
    state.handoffBuilding=false;renderAdvisor();
    button.disabled = false;
  }
}

async function validateHandoffPackage() {
  if (!state.handoff?.pkg) return;
  const { pkg } = state.handoff;
  state.handoff.state = transitionState(state.handoff.state === 'rejected' ? 'draft' : state.handoff.state, 'validating');
  setHandoffState('validating');
  status('Validating every file and every manifest reference…');

  const validation = await validatePackage(pkg, { history: handoffHistory });
  state.handoff.validation = validation;
  state.handoff.state = transitionState('validating', validation.ok ? 'ready' : 'rejected');
  setHandoffState(state.handoff.state);
  renderHandoffChecks(validation.checks);
  document.querySelector('#gx-handoff-download').disabled = !validation.ok;

  if (validation.ok) {
    const manifestSha256 = await sha256Hex(new TextEncoder().encode(JSON.stringify(pkg.manifest)));
    handoffHistory.record({
      assetId: pkg.manifest.assetId,
      version: pkg.manifest.version,
      name: pkg.manifest.name,
      state: 'ready',
      createdAt: pkg.manifest.createdAt,
      manifestSha256,
      sourceSha256: pkg.manifest.source.sha256,
      optimizedSha256: pkg.manifest.optimized.sha256,
      lod: pkg.manifest.lod,
      totals: pkg.manifest.totals,
      targetProfile: pkg.manifest.targetProfile,
    });
    status(`${pkg.manifest.assetId}@${pkg.manifest.version} is READY · every file matches its digest`);
  } else {
    status(`Package rejected: ${validation.errors[0].message}`, 'warn');
  }
  renderHistory();
}

function downloadHandoffPackage() {
  const pkg = state.handoff?.pkg;
  if (!pkg) return;
  const blob = new Blob([serialisePackage(pkg)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${pkg.manifest.assetId}-${pkg.manifest.version}.tggworld.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  status(`Downloaded ${anchor.download} · ${formatBytes(blob.size)}`);
}

async function importHandoffFile(file) {
  try {
    status(`Verifying ${file.name}…`);
    const text = await file.text();
    const result = await importPackage(text, { history: handoffHistory });
    setHandoffState(result.state);
    renderHandoffChecks(result.checks || [{ id: 'package', ok: false, detail: result.errors?.[0]?.message || 'Rejected.' }]);
    renderHistory();
    renderCompare();
    status(
      result.ok
        ? `${result.manifest.assetId}@${result.manifest.version} verified and staged for TGG World${result.alreadyImported ? ' (already imported)' : ''} — no scene was loaded`
        : `Import rejected: ${result.errors[0].message}`,
      result.ok ? '' : 'warn',
    );
  } catch (error) {
    setHandoffState('rejected');
    status(`Import failed: ${error.message}`, 'warn');
  }
}

function renderHandoffChecks(checks) {
  const list = document.querySelector('#gx-handoff-checks');
  if (!checks?.length) {
    list.innerHTML = '<li class="gx-empty">No package yet.</li>';
    return;
  }
  list.innerHTML = checks
    .map((check) => `<li class="${check.ok ? 'ok' : 'bad'}"><strong>${check.ok ? 'pass' : 'fail'}</strong><span>${check.detail}</span></li>`)
    .join('');
}

function renderCompare() {
  const node = document.querySelector('#gx-handoff-compare');
  const pc = state.chains.pc?.exported?.levels;
  const android = state.chains.mobile?.exported?.levels;
  if (!pc?.length || !android?.length) {
    node.innerHTML = '';
    return;
  }
  const row = (label, left, right) => `<div class="gx-compare-row"><span>${label}</span><strong>${left}</strong><strong>${right}</strong></div>`;
  node.innerHTML = [
    '<div class="gx-compare-row head"><span>metric</span><strong>PC</strong><strong>Android</strong></div>',
    row('Levels', pc.length, android.length),
    row('LOD0 triangles', formatCount(pc[0].triangles), formatCount(android[0].triangles)),
    row('Coarsest', formatCount(pc[pc.length - 1].triangles), formatCount(android[android.length - 1].triangles)),
    row('Largest GLB', formatBytes(Math.max(...pc.map((level) => level.bytes))), formatBytes(Math.max(...android.map((level) => level.bytes)))),
    row('Switch at (m)', pc.map((level) => level.distance).join(' / '), android.map((level) => level.distance).join(' / ')),
  ].join('');
}

function renderHistory() {
  const list = document.querySelector('#gx-handoff-history');
  const records = handoffHistory.list();
  if (!records.length) {
    list.innerHTML = '<li class="gx-empty">No deliveries yet.</li>';
    return;
  }
  list.innerHTML = records
    .map(
      (record) => `<li class="gx-delivery" data-state="${record.state}">
        <strong>${record.assetId}@${record.version}</strong>
        <span>${record.state}</span>
        <span>src ${String(record.sourceSha256 || '').slice(0, 10)}…</span>
        <span>${record.totals?.files ?? 0} files · ${formatBytes(record.totals?.bytes ?? 0)}</span>
      </li>`,
    )
    .join('');
}

function previewChain(profile) {
  const cached = state.chains[profile];
  if (!cached) {
    status(`No ${profile} chain is built yet — build the package first.`, 'warn');
    return;
  }
  state.lod = { chain: cached.chain, exported: cached.exported };
  renderLOD(cached.chain, cached.exported);
  showLOD();
  status(`Previewing the ${cached.exported.levels.length}-level ${profile} chain`);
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
  document.querySelector('#gx-advisor-target').addEventListener('change',event=>{
    state.advisorTarget=event.target.value;
    renderAdvisor();
  });
  document.querySelector('#gx-advisor-preview').addEventListener('click',previewTargetLOD);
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
      if(state.busy||state.advisorBusy||state.handoffBuilding)return;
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

  document.querySelector('#gx-exposure').addEventListener('input', (event) => {
    setPreviewExposure(event.currentTarget.valueAsNumber);
  });
  document.querySelector('#gx-exposure-reset').addEventListener('click', () => setPreviewExposure(0));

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

  document.querySelector('#gx-handoff-build').addEventListener('click', buildHandoffPackage);
  document.querySelector('#gx-handoff-validate').addEventListener('click', validateHandoffPackage);
  document.querySelector('#gx-handoff-download').addEventListener('click', downloadHandoffPackage);
  document.querySelector('#gx-handoff-preview').addEventListener('change', (event) => previewChain(event.target.value));
  document.querySelector('#gx-handoff-file').addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    if (file) importHandoffFile(file);
  });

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
  if (state.busy||state.advisorBusy||state.handoffBuilding) return;
  const isNewAsset=buffer!==state.sourceBuffer;
  if(isNewAsset){state.result=null;state.advisorLevel=null;}
  state.busy = true;
  renderAdvisor();
  state.buffer = buffer;
  state.name = name;
  state.sourceBuffer = buffer;
  if (isNewAsset) {
    state.chains = {};
    state.profileResults = {};
  }
  document.querySelector('#gx-fileinfo').textContent = `${name} · ${formatBytes(buffer.byteLength)}`;
  document.querySelector('#gx-mode [data-mode="source"]').disabled = true;
  document.querySelector('#gx-export').disabled = true;
  status(`Processing ${name} for ${PROFILE_BUDGETS[state.profile].label}…`);

  const result = await processGLB(buffer, { name, profile: state.profile });
  state.busy = false;
  renderAdvisor();

  if (!result.ok) {
    status(result.error ? `Failed: ${result.error}` : `Validation failed: ${result.validation?.errors?.join('; ')}`, 'warn');
    document.querySelector('#gx-validation').textContent = result.error || result.validation?.errors?.join('; ') || 'Export failed.';
    return;
  }

  state.result = result;
  renderAdvisor();
  state.mode = 'optimized';
  state.lod = null;
  state.lodSwitcher = null;
  state.handoff = null;
  state.profileResults[state.profile] = result;
  document.querySelector('#gx-handoff-build').disabled = false;
  document.querySelector('#gx-handoff-validate').disabled = true;
  document.querySelector('#gx-handoff-download').disabled = true;
  document.querySelector('#gx-handoff-compare').innerHTML = '';
  setHandoffState('none');
  renderHandoffChecks([]);
  const suggestedId = document.querySelector('#gx-asset-id').value.trim();
  if (suggestedId) document.querySelector('#gx-asset-version').value = handoffHistory.nextVersion(suggestedId);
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

const lodStatsCache=new WeakMap();
function levelStats(level){
  if(!level?.scene)return null;
  if(!lodStatsCache.has(level.scene))lodStatsCache.set(level.scene,inspectObject(level.scene,{bytes:level.bytes}));
  return lodStatsCache.get(level.scene);
}

function renderAdvisor(){
  const summary=document.querySelector('#gx-advisor-summary');
  const rows=document.querySelector('#gx-advisor-rows');
  const advice=document.querySelector('#gx-advisor-advice');
  const button=document.querySelector('#gx-advisor-preview');
  const profile=state.advisorTarget;
  const preview=state.advisorLevel?.profile===profile?state.advisorLevel:null;
  const report=assessTarget(preview?.stats??state.result?.before,profile);
  const fmt=(n,unit)=>unit==='B'?formatBytes(n):unit==='px'?`${n}px`:formatCount(n);
  const measured=preview?`${preview.label} (validated, re-imported)`:state.result?'Source asset':'No asset loaded';
  const judgement={over:'Over target limits',within:'Within measured limits',unknown:'Measurements incomplete'}[report.status];
  summary.textContent=`${TARGET_NAMES[profile]} · ${measured} · ${judgement}`;
  summary.dataset.fit=report.status;
  rows.replaceChildren(...report.rows.map(row=>{
    const li=document.createElement('li');
    li.className=row.state==='within'?'ok':row.state==='over'?'over':'';
    li.dataset.metric=row.id;li.dataset.status=row.state;
    for(const [tag,value] of [['span',row.label],['strong',row.state==='unknown'?'Unknown':fmt(row.value,row.unit)],['em','Limit '+fmt(row.limit,row.unit)]]) {
      const el=document.createElement(tag);el.textContent=value;li.append(el);
    }
    return li;
  }));
  advice.textContent=report.recommendations.join(' ')||(report.status==='unknown'?'Unknown values are not passes. Load or preview a validated asset.':'Check appearance and real performance on the intended device before shipping.');
  if(state.advisorLevel&&!preview)advice.textContent+=' The current viewport shows the other target; comparing the source.';
  button.disabled=!state.result||state.busy||state.advisorBusy||state.handoffBuilding;
  button.textContent=state.advisorBusy?'Preparing target LOD…':state.chains[profile]?'Preview cached target LOD':'Build and preview target LOD';
}

async function previewTargetLOD(){
  if(!state.result||state.busy||state.advisorBusy||state.handoffBuilding)return;
  const profile=state.advisorTarget;
  state.advisorBusy=true;renderAdvisor();
  try{
    const cached=await ensureChain(profile);
    if(profile!==state.advisorTarget)return;
    const fit=cached.exported.levels.find(level=>assessTarget(levelStats(level),profile).status==='within');
    const selected=fit||cached.exported.levels.at(-1);
    state.lod={chain:cached.chain,exported:cached.exported};
    renderLOD(cached.chain,cached.exported);
    showLOD(selected?.distance??0);
    status(fit?`Previewing the highest-detail ${TARGET_NAMES[profile]} level within measured limits.`
      :`No ${TARGET_NAMES[profile]} LOD is confirmed within budget; showing the lowest-detail candidate.`,'');
  }catch(error){
    status(`Target preview could not be prepared: ${error.message}`,'warn');
  }finally{
    state.advisorBusy=false;renderAdvisor();
  }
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

