import { gamePrompt, gameConfirm } from '../ui/game-dialog.js';
/**
 * TGG 3D Forge / Gameplay Forge application.
 *
 * The interface is local-first: no hosted account, no external AI model and no
 * real payment provider is invoked. Every generated asset is a real Three.js
 * asset exported and reopened as GLB before it enters the library.
 */
import '../forge.css';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import {
  CAPABILITY_MATRIX,
  CREDIT_PACKS,
  DEPARTMENTS,
  ENGINE_TARGETS,
  FORGE_VERSION,
  JOB_TYPES,
  MODEL_REGISTRY,
  PLANS,
  forgeStatusLabel,
} from './catalog.js';
import { ForgeStore, ForgeError } from './store.js';
import { createIndexedDbBlobStore } from './asset-db.js';
import { generateProceduralAsset, generateReliefAsset, TEMPLATES } from './procedural.js';
import {
  downloadData,
  downloadJson,
  exportAndValidate,
  hashBytes,
} from './exporter.js';
import {
  formatBytes,
  inspectObject,
  summarizeValidation,
} from './validate.js';
import { authoredRoot, captureRestPose, createRestPoseExportRoot } from './pose.js';
import {
  MECHANICS,
  createGameManifest,
  createScenario,
  moveToward,
  playtestHandoff,
  playtestResult,
  scenarioDiff,
  simulateScenario,
  validateScenario,
} from './gameplay.js';
import { ForgeViewport } from './viewport.js';

const root = document.getElementById('forge-root');
const VIEWS = ['home', 'forge', 'gameplay', 'assets', 'projects', 'credits', 'developer', 'admin', 'settings'];

/* ------------------------------------------------------------------------- */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------- */

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key === 'dataset' && typeof value === 'object') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  const add = (child) => {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) child.forEach(add);
    else if (child instanceof Node) node.appendChild(child);
    else node.appendChild(document.createTextNode(String(child)));
  };
  children.forEach(add);
  return node;
}

function button(label, { variant = '', size = '', onClick = null, disabled = false, title = '', type = 'button', attrs = {} } = {}) {
  return el('button', {
    class: `btn ${variant} ${size}`.trim(),
    type,
    onclick: onClick,
    disabled,
    title,
    ...attrs,
  }, label);
}

function badge(label, status = '') {
  return el('span', { class: `badge ${status}`.trim(), text: label });
}

function chip(label, tone = '') {
  return el('span', { class: `chip ${tone}`.trim(), text: label });
}

function field(label, control, hint = '') {
  return el('div', { class: 'field' },
    el('label', { text: label }),
    control,
    hint ? el('span', { class: 'hint', text: hint }) : null,
  );
}

function statTile(label, value, sub = '') {
  return el('div', { class: 'stat' },
    el('span', { text: label }),
    el('strong', {}, String(value), sub ? el('small', { text: ` ${sub}` }) : null),
  );
}

function kv(label, value) {
  return [el('dt', { text: label }), el('dd', {}, value instanceof Node ? value : String(value))];
}

function pageHead(eyebrow, title, description, actions = null) {
  return el('div', { class: 'page-head' },
    el('div', {},
      el('div', { class: 'eyebrow', text: eyebrow }),
      el('h1', { text: title }),
      description ? el('p', { text: description }) : null,
    ),
    actions ? el('div', { class: 'head-actions' }, actions) : null,
  );
}

function parseDate(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function shortDate(iso) {
  return parseDate(iso)?.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) || '—';
}

function shortTime(iso) {
  return parseDate(iso)?.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) || '—';
}

function timeAgo(iso) {
  const then = parseDate(iso)?.getTime();
  if (!then) return '';
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 45) return 'just now';
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

function kindLabel(kind) {
  return { character: 'Character', prop: 'Prop', scan: 'Scan', texture: 'Texture' }[kind] || 'Asset';
}

function kindGlyph(kind) {
  return { character: '☺', prop: '◇', scan: '◎' }[kind] || '◇';
}

function assetFormatLabel(format) {
  return String(format || 'glb').toUpperCase();
}

function jobStatusClass(status) {
  return ['running', 'succeeded', 'failed', 'queued', 'cancelled'].includes(status) ? status : '';
}

function delay(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

function newId(prefix = 'asset') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function slug(text, fallback = 'forge-asset') {
  return String(text || fallback).replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
}

function assetFile(asset, format = asset?.format) {
  const extension = format === 'gltf' ? 'gltf' : 'glb';
  return {
    filename: `${slug(asset?.name)}.${extension}`,
    mime: extension === 'gltf' ? 'model/gltf+json' : 'model/gltf-binary',
  };
}

const toastHost = el('div', { class: 'toast-host', 'aria-live': 'polite' });
function toast(message, type = 'info', ms = 4200) {
  const node = el('div', { class: `toast ${type}`, text: message });
  toastHost.appendChild(node);
  setTimeout(() => {
    node.style.opacity = '0';
    node.style.transform = 'translateY(4px)';
    node.style.transition = '160ms ease';
    setTimeout(() => node.remove(), 180);
  }, ms);
}

/* ------------------------------------------------------------------------- */
/* Store and application state                                               */
/* ------------------------------------------------------------------------- */

let store;
try {
  store = new ForgeStore({ blobStore: createIndexedDbBlobStore() });
} catch (error) {
  root.innerHTML = `<div class="view"><div class="warn-box">TGG 3D Forge could not initialize local storage: ${error.message}. Use a modern browser with localStorage and IndexedDB.</div></div>`;
  throw error;
}

store.ensureProject({
  name: 'TGG Forge Production',
  brief: 'A connected 3D asset pipeline: model, validate, export, stage a browser gameplay test and record the result.',
});

const state = {
  view: routeFromHash(),
  nodes: null,
  selectedAssetId: null,
  inspectorTab: 'inspect',
  exportFormat: 'glb',
  gameplayMechanic: 'patrol',
  gameplayAssetId: null,
  gameplaySpeed: 1.8,
  gameplayDuration: 12,
  lastValidation: null,
  lastExport: null,
  currentScene: null,
  currentGameScene: null,
  viewport: null,
  live: null,
  busy: false,
  queueRunning: false,
  pendingReliefImage: null,
  edit: { scale: 1, tint: '#ffffff', roughness: 0.5, metalness: 0.3, dirty: false },
};

function routeFromHash() {
  const raw = String(location.hash || '').replace(/^#/, '').split(/[/?]/)[0];
  if (raw === '3d' || raw === 'forge') return 'forge';
  if (raw === 'gameplay' || raw === 'gameplay-forge') return 'gameplay';
  if (raw === 'library') return 'assets';
  return VIEWS.includes(raw) ? raw : 'home';
}

function navigate(view, { push = true } = {}) {
  const next = VIEWS.includes(view) ? view : 'home';
  state.view = next;
  if (push) {
    const hash = next === 'home' ? '' : `#${next === 'forge' ? '3d' : next}`;
    history.pushState({ view: next }, '', hash || location.pathname);
  }
  render();
  state.nodes?.main?.scrollTo({ top: 0 });
}

function selectedAsset() {
  if (state.selectedAssetId) {
    const asset = store.getAsset(state.selectedAssetId);
    if (asset) return asset;
  }
  return store.state.assets[0] || null;
}

function gameplayAsset() {
  const id = state.gameplayAssetId || store.activeProject?.scenario?.assetId;
  if (id) {
    const asset = store.getAsset(id);
    if (asset) return asset;
  }
  return store.state.assets.find((asset) => asset.kind === 'character')
    || store.state.assets[0]
    || null;
}

function activeProject() {
  return store.activeProject || store.ensureProject();
}

function scenarioFromState() {
  const asset = gameplayAsset();
  return createScenario({
    assetId: asset?.id || null,
    assetName: asset?.name || '',
    mechanic: state.gameplayMechanic,
    name: `${asset?.name || 'Forge'} / ${state.gameplayMechanic === 'patrol' ? 'NPC patrol' : 'prop collect'}`,
    speed: state.gameplaySpeed,
    duration: state.gameplayDuration,
    seed: asset?.id ? asset.id.length + 7 : 7,
  });
}

function currentScenario() {
  const project = activeProject();
  return project?.stagedScenario || project?.scenario || scenarioFromState();
}

/* ------------------------------------------------------------------------- */
/* Shell                                                                     */
/* ------------------------------------------------------------------------- */

function mountShell() {
  root.innerHTML = '';
  const rail = el('aside', { class: 'forge-rail' });
  const main = el('main', { class: 'forge-main' });
  const top = el('header', { class: 'forge-top' });
  const viewHost = el('div', { class: 'view' });
  main.append(top, viewHost);
  root.append(el('div', { class: 'forge-shell' }, rail, main), toastHost);
  state.nodes = { rail, main, top, viewHost };
}

function renderRail() {
  const { rail } = state.nodes;
  rail.innerHTML = '';
  const nav = (id, icon, label, extra = null) => el('button', {
    type: 'button',
    class: `rail-btn ${state.view === id ? 'active' : ''}`,
    onclick: () => navigate(id),
  },
  el('span', { class: 'rail-icon', text: icon }),
  el('span', { text: label }),
  extra,
  );
  rail.append(
    el('div', { class: 'brand' },
      el('div', { class: 'brand-mark', text: 'TGG' }),
      el('div', { class: 'brand-copy' },
        el('strong', { text: '3D FORGE' }),
        el('span', { text: 'CREATIVE UNIVERSE' }),
      ),
    ),
    el('div', { class: 'rail-section' },
      nav('home', '◈', 'Overview'),
    ),
    el('div', { class: 'rail-section' },
      el('div', { class: 'rail-label', text: 'CREATE' }),
      nav('forge', '◇', '3D Forge'),
      nav('gameplay', '⬢', 'Gameplay Forge'),
      nav('assets', '❒', 'Asset Library', store.state.assets.length ? el('span', { class: 'badge local', text: String(store.state.assets.length) }) : null),
    ),
    el('div', { class: 'rail-section' },
      el('div', { class: 'rail-label', text: 'PRODUCTION' }),
      nav('projects', '▤', 'Projects'),
      nav('credits', '◉', 'Credits & Plans'),
      nav('developer', '⌘', 'Developer / API'),
      nav('admin', '⚙', 'Admin & Billing'),
      nav('settings', '?', 'Settings / Help'),
    ),
    el('div', { class: 'rail-section' },
      el('div', { class: 'rail-label', text: 'SHARED DEPARTMENTS' }),
      ...DEPARTMENTS.slice(0, 7).map((department) => el('a', {
        class: 'rail-link',
        href: department.href,
        target: '_blank',
        rel: 'noopener',
        title: `${department.name} — ${department.role}`,
      },
      el('span', { class: 'rail-icon', text: '↗' }),
      el('span', { class: 'truncate', text: department.name.replace('TGG ', '') }),
      )),
    ),
    el('div', { class: 'rail-bottom' },
      el('div', { class: 'rail-credit' },
        el('span', { text: `${store.plan.name.replace('TGG ', '')} · ${store.entitlements.concurrency}×` }),
        el('strong', { text: `${store.balance}` }),
        el('span', { text: 'CR' }),
      ),
      el('div', { class: 'rail-user' },
        el('div', { class: 'rail-avatar', text: 'LO' }),
        el('div', { class: 'rail-user-copy' },
          el('strong', { text: store.state.user.name }),
          el('span', { text: 'LOCAL OWNER · NO AUTH' }),
        ),
      ),
    ),
  );
}

function renderTop() {
  const { top } = state.nodes;
  top.innerHTML = '';
  top.append(
    el('div', { class: 'crumb' },
      'TGG CREATIVE UNIVERSE / ',
      el('b', { text: state.view === 'gameplay' ? 'TGG GAMEPLAY FORGE' : state.view === 'forge' ? 'TGG 3D FORGE' : 'TGG 3D FORGE · PRODUCTION' }),
    ),
    el('div', { class: 'top-actions' },
      chip('LOCAL-FIRST', 'mint'),
      chip(`${store.plan.name.replace('TGG ', '')} · ${store.balance} CR`, 'amber'),
      button('Import model', { size: 'sm', onClick: pickImport, title: 'Import a self-contained GLB or glTF' }),
      button('Help', { size: 'sm', onClick: () => navigate('settings') }),
    ),
  );
}

function render() {
  if (!state.nodes) mountShell();
  state.viewport?.dispose();
  state.viewport = null;
  state.currentScene = null;
  state.currentGameScene = null;
  state.live = null;
  const scrollTop = state.nodes.main.scrollTop;
  state.nodes.viewHost.innerHTML = '';
  renderRail();
  renderTop();
  let content;
  switch (state.view) {
    case 'forge': content = buildForge(); break;
    case 'gameplay': content = buildGameplay(); break;
    case 'assets': content = buildAssets(); break;
    case 'projects': content = buildProjects(); break;
    case 'credits': content = buildCredits(); break;
    case 'developer': content = buildDeveloper(); break;
    case 'admin': content = buildAdmin(); break;
    case 'settings': content = buildSettings(); break;
    default: content = buildHome(); break;
  }
  state.nodes.viewHost.append(content);
  if (state.view === 'forge') mountForgeViewport();
  if (state.view === 'gameplay') mountGameplayViewport();
  state.nodes.main.scrollTop = scrollTop;
}

/* ------------------------------------------------------------------------- */
/* Home                                                                      */
/* ------------------------------------------------------------------------- */

function buildHome() {
  const summary = store.summary();
  const assets = store.state.assets;
  const project = activeProject();
  const recentAudit = store.getAudit().slice(0, 6);
  const jobs = store.state.jobs.slice(0, 5);
  const hero = el('section', { class: 'forge-hero' },
    el('div', { class: 'hero-kicker', text: 'TGG PRODUCTION SYSTEM // 3D FORGE + GAMEPLAY FORGE' }),
    el('h1', {}, 'From a first vertex to a ', el('em', { text: 'running playtest.' })),
    el('p', {
      text: 'Create a real 3D asset, build its material and rig, validate the exported GLB, then stage it in a browser gameplay scenario and record the test. One shared project, asset, job and credit ledger.',
    }),
    el('div', { class: 'hero-actions' },
      button('Open 3D Forge', { variant: 'primary', onClick: () => navigate('forge') }),
      button('Open Gameplay Forge', { variant: 'mint', onClick: () => navigate('gameplay') }),
      button('Import GLB', { onClick: pickImport }),
      button('View Asset Library', { variant: 'ghost', onClick: () => navigate('assets') }),
    ),
    el('div', { class: 'hero-stats' },
      el('div', { class: 'hero-stat' }, el('span', { text: 'CREDITS' }), el('strong', {}, String(summary.balance), el('small', { text: ` / ${store.plan.name.replace('TGG ', '')}` }))),
      el('div', { class: 'hero-stat' }, el('span', { text: 'SAVED ASSETS' }), el('strong', {}, String(assets.length), el('small', { text: ` / ${summary.entitlements.assets}` }))),
      el('div', { class: 'hero-stat' }, el('span', { text: 'PROJECTS' }), el('strong', {}, String(store.state.projects.length))),
      el('div', { class: 'hero-stat' }, el('span', { text: 'PLAYTESTS' }), el('strong', {}, String(store.state.playtests.length))),
    ),
    el('div', { class: 'hero-seal' }, el('strong', { text: 'TGG' }), el('span', { text: 'FORGE / LOCAL-FIRST' })),
  );

  const pipeline = el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Pipeline' }),
      el('span', { class: 'micro', text: 'REAL STEPS / NO DECORATIVE SCREENS' }),
    ),
    el('div', { class: 'pipeline' },
      pipelineStep('01', 'Create', assets.length ? `${assets.length} saved asset${assets.length === 1 ? '' : 's'} in the library.` : 'Generate a local procedural model or import a GLB.', assets.length ? 'done' : 'next'),
      pipelineStep('02', 'Texture & inspect', assets.some((asset) => asset.stats?.textures) ? 'PBR materials and textures measured.' : 'Procedural panel materials or imported PBR maps.', assets.some((asset) => asset.stats?.textures) ? 'done' : ''),
      pipelineStep('03', 'Rig & animate', assets.some((asset) => (asset.stats?.joints || 0) > 0) ? 'Node rig or skinned skeleton present.' : 'Local Courier includes a node rig and Idle/Walk clips.', assets.some((asset) => (asset.stats?.joints || 0) > 0) ? 'done' : ''),
      pipelineStep('04', 'Validate & export', assets.length ? 'GLB is reopened and inspected before it is saved.' : 'The exporter is blocked until a validated asset exists.', assets.length ? 'done' : ''),
      pipelineStep('05', 'Stage gameplay', project?.stagedScenario || project?.scenario ? 'A scenario is attached to the active project.' : 'Choose an asset, mechanic and test budget.', project?.stagedScenario || project?.scenario ? 'done' : ''),
      pipelineStep('06', 'Playtest', store.state.playtests.length ? `${store.state.playtests.length} recorded result${store.state.playtests.length === 1 ? '' : 's'}.` : 'Run the deterministic browser test and record checks.', store.state.playtests.length ? 'done' : ''),
    ),
  );

  const modules = el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Connected departments' }),
      el('span', { class: 'micro', text: 'SHARED PRODUCTION' }),
    ),
    el('div', { class: 'panel-body' },
      el('div', { class: 'module-grid' },
        moduleTile('TGG 3D Forge', '◇', 'Local procedural creation, import, validation and export.', 'BUILT HERE'),
        moduleTile('TGG Gameplay Forge', '⬢', 'Browser gameplay scenarios, headless tests and a real Three.js preview.', 'BUILT HERE'),
        moduleTile('TGG Character Studio', '☺', 'Cast, identity and the licensed CC0 character.', 'EXISTING SURFACE'),
        moduleTile('TGG MotionForge / Motion Studio', '◉', 'On-device webcam motion capture in the universe.', 'EXISTING SURFACE'),
        moduleTile('TGG Asset Lab / Auto Builder', '❒', 'Project generation, asset bundles and world building.', 'EXISTING SURFACE'),
        moduleTile('TGG World', '◉', 'Licensed open-world runtime. Forge does not modify it.', 'SEPARATE RUNTIME'),
      ),
    ),
  );

  const activity = el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Recent activity' }),
      button('Audit log', { size: 'sm', variant: 'ghost', onClick: () => navigate('admin') }),
    ),
    el('div', { class: 'quick-list' },
      ...(recentAudit.length ? recentAudit.map((item) => el('div', { class: 'quick-row' },
        el('span', { class: `quick-dot ${item.action.includes('failed') ? 'amber' : item.action.includes('created') ? '' : 'grey'}` }),
        el('div', { class: 'copy' }, el('strong', { text: item.action }), el('span', { text: item.detail })),
        el('span', { class: 'when', text: timeAgo(item.at) }),
      )) : [el('div', { class: 'empty' }, el('strong', { text: 'No activity yet' }), 'Create your first asset or stage a playtest.')]),
    ),
  );

  const assetsAndJobs = el('div', { class: 'home-grid' },
    el('div', { class: 'stack' },
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' },
          el('h2', { text: 'Latest assets' }),
          button('Asset Library', { size: 'sm', variant: 'ghost', onClick: () => navigate('assets') }),
        ),
        el('div', { class: 'panel-body' },
          assets.length
            ? el('div', { class: 'asset-strip' }, ...assets.slice(0, 4).map((asset) => miniAssetCard(asset)))
            : el('div', { class: 'empty' }, el('strong', { text: 'No assets yet' }), 'Generate the Courier Mech or import a GLB to start.'),
        ),
      ),
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' },
          el('h2', { text: 'Jobs and queue' }),
          el('span', { class: 'micro', text: `${store.usage.runningJobs} RUNNING / ${store.entitlements.concurrency} LIMIT` }),
        ),
        jobs.length
          ? el('div', { class: 'job-list' }, ...jobs.map(jobRow))
          : el('div', { class: 'empty' }, el('strong', { text: 'Queue is empty' }), 'A generation job holds credits until it succeeds or is cancelled.'),
      ),
    ),
    el('div', { class: 'stack' },
      pipeline,
      activity,
    ),
  );

  return el('div', { class: 'stack' },
    hero,
    assetsAndJobs,
    el('div', { class: 'home-grid' },
      modules,
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Current production' })),
        el('div', { class: 'panel-body' },
          el('div', { class: 'kv' },
            kv('Project', project?.name || '—'),
            kv('Engine', 'TGG Browser Runtime'),
            kv('Asset dependency', project?.assetIds?.length ? `${project.assetIds.length} linked` : 'None yet'),
            kv('Scenario', project?.scenario ? project.scenario.name : 'Not committed'),
            kv('Last playtest', project?.lastPlaytest ? timeAgo(store.getPlaytest(project.lastPlaytest)?.at) : 'Not run'),
            kv('Storage', `${formatBytes(summary.usage.storedBytes)} / ${summary.entitlements.storageMb === Infinity ? 'custom' : `${summary.entitlements.storageMb} MB`}`),
          ),
          el('div', { class: 'divider' }),
          el('div', { class: 'row tight' },
            button('Open project', { size: 'sm', onClick: () => navigate('projects') }),
            button('Stage gameplay', { size: 'sm', variant: 'mint', onClick: () => navigate('gameplay') }),
          ),
          el('p', { class: 'footnote', style: { marginTop: '10px' } },
            'No external AI model, real payment provider, Unreal or Unity adapter is configured. The local procedural tool and browser runtime are real and tested; unavailable surfaces are labelled in the model registry.',
          ),
        ),
      ),
    ),
  );
}

function pipelineStep(number, title, detail, status) {
  return el('div', { class: 'pipeline-step' },
    el('div', { class: 'pipeline-num', text: number }),
    el('div', { class: 'pipeline-copy' }, el('strong', { text: title }), el('span', { text: detail })),
    status ? badge(status === 'done' ? 'complete' : status === 'next' ? 'next' : status, status === 'done' ? 'local' : status === 'next' ? 'simulated' : '') : null,
  );
}

function moduleTile(name, icon, detail, status) {
  return el('div', { class: 'module' },
    el('strong', {}, name, el('span', { class: 'icon', text: icon })),
    el('p', { text: detail }),
    el('span', { class: 'badge', text: status, style: { marginTop: '5px' } }),
  );
}

function miniAssetCard(asset) {
  return el('button', { class: 'mini-asset', type: 'button', onclick: () => openAsset(asset.id) },
    el('div', { class: 'mini-thumb' },
      asset.thumb ? el('img', { src: asset.thumb, alt: asset.name }) : el('span', { text: kindGlyph(asset.kind) }),
    ),
    el('div', { class: 'mini-meta' },
      el('strong', { text: asset.name }),
      el('span', { text: `${assetFormatLabel(asset.format)} · ${asset.stats?.triangles?.toLocaleString?.() || 0} tris` }),
      asset.bytesMissing ? el('span', { class: 'badge unavailable', text: 'MISSING BYTES' }) : null,
    ),
  );
}

function jobRow(job) {
  return el('div', { class: 'job-row' },
    el('span', { class: `job-status ${jobStatusClass(job.status)}` }),
    el('div', { class: 'copy' },
      el('strong', { text: `${job.label}${job.prompt ? ` · ${job.prompt}` : ''}` }),
      el('span', { text: `${job.status}${job.cost ? ` · ${job.cost} CR` : ''}${job.error ? ` · ${job.error}` : ` · ${timeAgo(job.createdAt)}`}` }),
    ),
    job.status === 'failed' || job.status === 'cancelled'
      ? button('Retry', { size: 'sm', variant: 'ghost', onClick: () => retryJob(job.id) })
      : job.status === 'queued' || job.status === 'running'
        ? button('Cancel', { size: 'sm', variant: 'ghost', onClick: () => cancelJob(job.id) })
        : null,
  );
}

/* ------------------------------------------------------------------------- */
/* 3D Forge view                                                             */
/* ------------------------------------------------------------------------- */

function buildForge() {
  const asset = selectedAsset();
  const jobs = store.state.jobs.slice(0, 6);
  return el('div', { class: 'stack' },
    pageHead(
      'TGG 3D FORGE // CREATE / INSPECT / VALIDATE / EXPORT',
      '3D Forge',
      'Generate a real local mesh or import a model, inspect its geometry and rig, validate the exported bytes, then hand the GLB to Gameplay Forge.',
      [
        button('Asset Library', { size: 'sm', onClick: () => navigate('assets') }),
        button('Gameplay Forge', { size: 'sm', variant: 'mint', onClick: () => navigate('gameplay') }),
        button('New project', { size: 'sm', variant: 'ghost', onClick: createProjectPrompt }),
      ],
    ),
    el('div', { class: 'forge-studio' },
      buildCreatePanel(asset),
      buildViewportPanel(asset),
      buildInspector(asset),
    ),
    el('div', { class: 'bottom-strip' },
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' },
          el('h2', { text: 'Asset library' }),
          button('Open full library', { size: 'sm', variant: 'ghost', onClick: () => navigate('assets') }),
        ),
        el('div', { class: 'panel-body tight' },
          store.state.assets.length
            ? el('div', { class: 'asset-strip' }, ...store.state.assets.slice(0, 10).map((item) => miniAssetCard(item)))
            : el('div', { class: 'empty' }, el('strong', { text: 'Library is empty' }), 'Generate or import an asset.'),
        ),
      ),
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' },
          el('h2', { text: 'Jobs' }),
          el('span', { class: 'micro', text: `${store.usage.runningJobs} RUNNING / ${store.usage.queuedJobs} QUEUED` }),
        ),
        jobs.length ? el('div', { class: 'job-list' }, ...jobs.map(jobRow)) : el('div', { class: 'empty' }, el('strong', { text: 'No jobs' }), 'Generation creates a queued job with a credit hold.'),
      ),
    ),
  );
}

function buildCreatePanel(asset) {
  const prompt = el('textarea', {
    class: 'textarea',
    rows: '3',
    placeholder: 'Describe a prop or character…',
  }, 'Courier mech for a night-market patrol');
  const template = el('select', { class: 'select' },
    ...TEMPLATES.map((item) => el('option', { value: item.id, text: `${item.name} — ${item.kind}` })),
  );
  template.value = 'courier';
  const seed = el('input', { class: 'input', type: 'number', min: '1', max: '999999', value: '27' });
  const generate = button('Generate asset · 3 credits', {
    variant: 'primary',
    onClick: async () => {
      generate.disabled = true;
      generate.replaceChildren(el('span', { class: 'spin' }), 'Generating…');
      try {
        await queueGeneration({ prompt: prompt.value, templateId: template.value, seed: Number(seed.value) });
      } finally {
        generate.disabled = store.balance < 3;
        generate.replaceChildren('Generate asset · 3 credits');
      }
    },
  });
  generate.disabled = store.balance < 3;
  const importInput = el('input', {
    type: 'file',
    accept: '.glb,.gltf,model/gltf-binary,model/gltf+json',
    onchange: (event) => {
      const file = event.target.files?.[0];
      if (file) importModelFile(file);
      event.target.value = '';
    },
  });
  const reliefInput = el('input', {
    type: 'file',
    accept: 'image/*',
    onchange: (event) => {
      const file = event.target.files?.[0];
      if (file) beginRelief(file);
      event.target.value = '';
    },
  });
  const sampleExists = Boolean(store.getAsset('casual-man-cc0'));
  return el('section', { class: 'panel create-panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Create' }),
      el('span', { class: 'micro', text: 'LOCAL / NO AI PROVIDER' }),
    ),
    el('div', { class: 'panel-body' },
      el('div', { class: 'info-box' },
        'TGG Local Procedural is a rule-based mesh, material and node-rig builder. It is not a generative AI model. External AI text-to-3D and multi-view providers are not connected.',
      ),
      field('Prompt / brief', prompt, 'Keywords route to a local template: courier, beacon, crate.'),
      el('div', { class: 'grid-2' },
        field('Template', template),
        field('Seed', seed),
      ),
      generate,
      el('div', { class: 'row tight' },
        chip('3 CREDITS'),
        el('span', { class: 'tiny dim', text: `${store.balance} available` }),
      ),
      el('div', { class: 'divider' }),
      el('div', { class: 'section-label', text: 'Import a model' }),
      el('label', { class: 'file-drop' }, importInput, 'Drop a GLB or self-contained glTF, or click to browse.'),
      el('p', { class: 'footnote', text: 'Imported assets keep their original bytes. External .gltf textures and buffers are not fetched.' }),
      button(sampleExists ? 'Open Casual Man CC0 sample' : 'Use Casual Man CC0 sample', {
        size: 'sm',
        variant: 'ghost',
        onClick: () => importCasualManSample({ reopen: sampleExists }),
      }),
      el('div', { class: 'divider' }),
      el('div', { class: 'section-label', text: 'Image to relief' }),
      el('label', { class: 'file-drop' }, reliefInput, 'Upload an image for local luminance relief. 2 credits.'),
      el('p', { class: 'footnote', text: 'This is a real displaced textured mesh, not AI 3D reconstruction.' }),
      el('div', { class: 'divider' }),
      el('div', { class: 'section-label', text: 'Model access' }),
      el('div', { class: 'list' },
        ...MODEL_REGISTRY.slice(0, 3).map((model) => el('div', { class: 'list-row' },
          el('span', { class: 'name', text: model.name }),
          badge(forgeStatusLabel(model.status), model.status),
        )),
        el('div', { class: 'list-row' },
          el('span', { class: 'name', text: 'External AI / multi-view' }),
          badge('Unavailable', 'unavailable'),
        ),
      ),
      button('Inspect model registry', { size: 'sm', variant: 'ghost', onClick: () => navigate('developer') }),
    ),
  );
}

function buildViewportPanel(asset) {
  const clips = asset?.stats?.animations || [];
  const clipSelect = el('select', {
    class: 'select',
    style: { minHeight: '27px', maxWidth: '120px' },
    onchange: (event) => {
      const clip = state.viewport?.playClip(event.target.value);
      if (clip) toast(`Playing “${clip.name}”.`, 'info', 1800);
    },
  },
  ...(clips.length
    ? clips.map((clip) => el('option', { value: clip.name, text: clip.name }))
    : [el('option', { value: '', text: 'No clips' })]),
  );
  const fit = button('Fit', { size: 'sm', variant: 'ghost', onClick: () => state.viewport?.frame() });
  const snapshot = button('Save thumb', {
    size: 'sm',
    variant: 'ghost',
    onClick: async () => {
      if (!state.viewport || !asset) return;
      const thumb = state.viewport.captureThumbnail();
      await store.updateAsset(asset.id, { thumb });
      toast('Thumbnail saved to the asset.', 'success');
      render();
    },
  });
  const empty = el('div', { class: 'viewport-empty', id: 'forge-empty' },
    el('strong', { text: asset ? 'Loading asset…' : 'No asset loaded' }),
    el('span', { text: asset ? 'Opening the saved bytes in the real Three.js viewport.' : 'Generate a local asset or import a GLB to inspect it here.' }),
    asset ? null : button('Generate the Courier', { size: 'sm', variant: 'primary', onClick: () => navigate('forge') }),
  );
  const loading = el('div', { class: 'loading-shade', id: 'forge-loading', text: 'OPENING ASSET…' });
  const wrap = el('div', { class: 'viewport-wrap' },
    el('div', { class: 'viewport-canvas', id: 'forge-viewport' }),
    empty,
    loading,
    el('div', { class: 'viewport-hint', text: 'DRAG ORBIT · WHEEL ZOOM' }),
  );
  return el('section', { class: 'panel viewport-panel' },
    el('div', { class: 'viewport-bar' },
      el('div', { class: 'viewport-title' },
        el('strong', { text: asset?.name || 'No asset selected' }),
        el('span', { text: asset ? `${assetFormatLabel(asset.format)} · ${asset.kind} · ${asset.source?.name || 'local'}` : '3D FORGE VIEWPORT' }),
      ),
      el('div', { class: 'viewport-tools' },
        clips.length ? clipSelect : null,
        fit,
        snapshot,
      ),
    ),
    wrap,
    el('div', { class: 'viewport-footer' },
      el('span', { text: asset ? (summarizeValidation(asset.validation) || `${asset.stats?.triangles || 0} tris`) : 'REAL THREE.JS / INDEXEDDB BYTES' }),
      el('span', { text: asset?.validation?.ok ? 'VALIDATED' : asset ? 'NOT YET VALIDATED' : 'AWAITING ASSET' }),
    ),
  );
}

function buildInspector(asset) {
  const tabs = [
    ['inspect', 'Inspect'],
    ['edit', 'Edit'],
    ['validate', 'Validate'],
    ['export', 'Export'],
    ['provenance', 'Provenance'],
  ];
  const tabBar = el('div', { class: 'tabs' },
    ...tabs.map(([id, label]) => el('button', {
      type: 'button',
      class: `tab ${state.inspectorTab === id ? 'active' : ''}`,
      text: label,
      onclick: () => { state.inspectorTab = id; render(); },
    })),
  );
  const buildTab = {
    edit: buildInspectorEdit,
    validate: buildInspectorValidate,
    export: buildInspectorExport,
    provenance: buildInspectorProvenance,
  };
  const body = asset
    ? (buildTab[state.inspectorTab] || buildInspectorInspect)(asset)
    : el('div', { class: 'inspector-body' },
      el('div', { class: 'empty' }, el('strong', { text: 'Nothing selected' }), 'Generate or import an asset to inspect geometry, textures, rig and provenance.'),
    );
  return el('aside', { class: 'panel inspector' }, tabBar, body);
}

function buildInspectorInspect(asset) {
  const stats = asset.stats || {};
  const validation = asset.validation || {};
  const warnings = validation.warnings || [];
  const issues = validation.issues || [];
  return el('div', { class: 'inspector-body' },
    asset.bytesMissing ? el('div', { class: 'warn-box', style: { marginBottom: '10px' } },
      el('strong', { text: 'IndexedDB bytes are missing' }),
      el('span', { text: ' The metadata is retained. Recover by regenerating the local recipe on reload, re-import the original file, or remove only this asset. A workspace reset is not required.' }),
      el('div', { class: 'row tight', style: { marginTop: '8px' } },
        button('Remove this asset', { size: 'sm', variant: 'danger', onClick: () => deleteAsset(asset) }),
      ),
    ) : null,
    el('div', { class: 'stat-grid' },
      statTile('Triangles', Number(stats.triangles || 0).toLocaleString()),
      statTile('Vertices', Number(stats.vertices || 0).toLocaleString()),
      statTile('Textures', Number(stats.textures || 0)),
      statTile('Clips', Number(stats.animationCount ?? stats.animations?.length ?? 0)),
    ),
    el('div', { class: 'stat-grid' },
      statTile('Joints', Number(stats.joints || 0)),
      statTile('Materials', Number(stats.materials || 0)),
    ),
    el('div', { class: 'section-label', text: 'Dimensions (metres)' }),
    el('div', { class: 'code' }, `${stats.dimensions?.x ?? '—'} × ${stats.dimensions?.y ?? '—'} × ${stats.dimensions?.z ?? '—'}`),
    el('div', { class: 'section-label', text: 'Rig and animation' }),
    el('div', { class: 'list' },
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Rig type' }), el('span', { class: 'value', text: stats.hasSkin ? 'Skinned skeleton' : stats.joints ? 'Node hierarchy' : 'None' })),
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Skin weights' }), el('span', { class: 'value', text: stats.hasSkin ? 'Present' : 'Not applicable' })),
      ...(stats.animations || []).map((clip) => el('div', { class: 'list-row' },
        el('span', { class: 'name', text: clip.name }),
        el('span', { class: 'value', text: `${clip.duration.toFixed(2)}s · ${clip.tracks} tracks` }),
      )),
      ...(stats.jointNames || []).slice(0, 8).map((joint) => el('div', { class: 'list-row' },
        el('span', { class: 'name', text: joint }),
        el('span', { class: 'value', text: 'joint' }),
      )),
      !stats.joints && !(stats.animations || []).length
        ? el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Static prop' }), el('span', { class: 'value', text: 'No rig' }))
        : null,
    ),
    el('div', { class: 'section-label', text: 'Textures' }),
    el('div', { class: 'list' },
      ...(stats.textureInfo || []).slice(0, 8).map((texture) => el('div', { class: 'list-row' },
        el('span', { class: 'name', text: texture.name }),
        el('span', { class: 'value', text: texture.dimensions ? `${texture.dimensions.width}×${texture.dimensions.height} · ${texture.slot}` : texture.slot }),
      )),
      !(stats.textureInfo || []).length ? el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'No texture maps' }), badge('Untextured', 'simulated')) : null,
    ),
    errorsAndWarnings(issues, warnings),
    el('div', { class: 'section-label', text: 'Checks' }),
    el('div', { class: 'list' },
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Geometry' }), badge(validation.ok ? 'Valid' : 'Inspect', validation.ok ? 'local' : 'simulated')),
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'UVs' }), badge(stats.hasUV ? 'Present' : 'Missing', stats.hasUV ? 'local' : 'unavailable')),
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Colour / PBR' }), badge('Standard material', 'import')),
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Skin weights' }), badge(stats.hasSkin ? 'Present' : 'N/A', stats.hasSkin ? 'local' : 'import')),
    ),
    el('div', { class: 'section-label', text: 'Mesh names' }),
    el('div', { class: 'code' }, (stats.meshNames || []).slice(0, 20).join('\n') || 'No meshes'),
  );
}

function buildInspectorEdit(asset) {
  const current = state.edit;
  const scale = el('input', { class: 'input', type: 'number', min: '0.1', max: '20', step: '0.05', value: String(current.scale) });
  const tint = el('input', { type: 'color', value: current.tint });
  const roughness = el('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(current.roughness) });
  const metalness = el('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(current.metalness) });
  const apply = button('Apply to live scene', {
    size: 'sm',
    onClick: () => {
      const scene = state.currentScene;
      if (!scene) { toast('Load the asset first.', 'error'); return; }
      state.edit = {
        scale: Number(scale.value) || 1,
        tint: tint.value,
        roughness: Number(roughness.value),
        metalness: Number(metalness.value),
        dirty: true,
      };
      scene.root.scale.setScalar(state.edit.scale);
      scene.root.traverse((node) => {
        if (!node.isMesh) return;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          if (!material) continue;
          if (material.color) material.color.set(state.edit.tint);
          if ('roughness' in material) material.roughness = state.edit.roughness;
          if ('metalness' in material) material.metalness = state.edit.metalness;
          material.needsUpdate = true;
        }
      });
      state.viewport?.frame();
      toast('Edits applied in the scene. Save a processed revision to validate and export.', 'info', 5000);
    },
  });
  const weld = button('Weld / optimise geometry', {
    size: 'sm',
    variant: 'ghost',
    onClick: () => {
      const scene = state.currentScene;
      if (!scene) { toast('Load the asset first.', 'error'); return; }
      let before = 0;
      let after = 0;
      scene.root.traverse((node) => {
        if (!node.isMesh || !node.geometry) return;
        const geometry = node.geometry;
        before += geometry.attributes.position?.count || 0;
        try {
          const merged = mergeVertices(geometry.clone());
          after += merged.attributes.position?.count || 0;
          node.geometry = merged;
          geometry.dispose();
        } catch (error) {
          toast(`Weld skipped on ${node.name}: ${error.message}`, 'info');
        }
      });
      state.edit.dirty = true;
      state.viewport?.frame();
      toast(`Weld complete: ${before} → ${after} vertices.`, 'success');
    },
  });
  const save = button('Validate & save revision', {
    variant: 'primary',
    size: 'sm',
    onClick: saveProcessedRevision,
  });
  return el('div', { class: 'inspector-body' },
    el('div', { class: 'info-box', text: 'Edits are applied to the live Three.js scene. Nothing is saved to the library until the processed revision is re-exported and validated.' }),
    el('div', { class: 'section-label', text: 'Transform' }),
    field('Uniform scale', scale),
    el('div', { class: 'section-label', text: 'Material' }),
    field('Tint', tint),
    field('Roughness', roughness),
    field('Metalness', metalness),
    el('div', { class: 'row tight' }, apply),
    el('div', { class: 'divider' }),
    el('div', { class: 'section-label', text: 'Mesh processing' }),
    el('p', { class: 'footnote', text: 'Weld merges duplicate vertices and preserves UVs where the source geometry supports it. Automatic retopology is not implemented.' }),
    weld,
    el('div', { class: 'divider' }),
    el('div', { class: 'section-label', text: 'Save' }),
    el('p', { class: 'footnote', text: 'The revision is exported to GLB, reopened with GLTFLoader, inspected and only then saved.' }),
    save,
    state.edit.dirty ? el('p', { class: 'amber tiny', style: { marginTop: '8px' }, text: 'Unsaved scene changes.' }) : null,
  );
}

function buildInspectorValidate(asset) {
  const validation = state.lastValidation || asset.validation;
  return el('div', { class: 'inspector-body' },
    el('div', { class: 'info-box', text: 'Validation inspects the live object and, for exports, the reopened GLB. A file is never called exported until the reopened scene passes.' }),
    el('div', { class: 'row tight' },
      button('Validate live scene', {
        size: 'sm',
        onClick: () => {
          const scene = state.currentScene;
          if (!scene) { toast('Load the asset first.', 'error'); return; }
          const result = inspectObject(scene.root, { animations: scene.clips });
          state.lastValidation = result;
          toast(result.ok ? summarizeValidation(result) : `Validation failed: ${result.issues.join(' ')}`, result.ok ? 'success' : 'error', 6000);
          render();
        },
      }),
      el('span', { class: 'tiny dim', text: validation?.checkedAt ? shortTime(validation.checkedAt) : 'not run' }),
    ),
    validation ? el('div', { class: 'stack tight', style: { marginTop: '10px' } },
      el('div', { class: 'list' },
        el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Geometry' }), badge(validation.ok ? 'Pass' : 'Fail', validation.ok ? 'local' : 'unavailable')),
        el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Meshes' }), el('span', { class: 'value', text: String(validation.stats?.meshes || 0) })),
        el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Triangles' }), el('span', { class: 'value', text: String(validation.stats?.triangles || 0) })),
        el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Textures' }), el('span', { class: 'value', text: String(validation.stats?.textures || 0) })),
        el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'UVs' }), el('span', { class: 'value', text: validation.stats?.hasUV ? 'Present' : 'Missing' })),
        el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Clips' }), el('span', { class: 'value', text: String(validation.stats?.animationCount ?? 0) })),
      ),
      errorsAndWarnings(validation.issues || [], validation.warnings || []),
      el('div', { class: 'divider' }),
      button('Go to Export', { size: 'sm', onClick: () => { state.inspectorTab = 'export'; render(); } }),
    ) : el('div', { class: 'empty', style: { marginTop: '12px' } }, el('strong', { text: 'Not validated yet' }), 'Run a live inspection or export to validate the current asset.'),
  );
}

function buildInspectorExport(asset) {
  const format = el('select', {
    class: 'select',
    onchange: (event) => { state.exportFormat = event.target.value; },
  },
  el('option', { value: 'glb', text: 'GLB — binary (validated)' }),
  el('option', { value: 'gltf', text: 'glTF JSON — embedded images (validated)' }),
  );
  format.value = state.exportFormat;
  const exporting = button('Validate & export current', {
    variant: 'primary',
    onClick: () => exportCurrentAsset({ download: true, saveRevision: false }),
  });
  const downloadStored = button('Download stored file', {
    variant: 'ghost',
    onClick: () => downloadStoredAsset(asset),
  });
  return el('div', { class: 'inspector-body' },
    el('div', { class: 'info-box', text: 'The exporter returns the bytes, then GLTFLoader reopens them. The scene is measured again before the download is offered.' }),
    el('div', { class: 'section-label', text: 'Format' }),
    field('Target format', format),
    el('div', { class: 'list' },
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'GLB' }), badge('Supported', 'local')),
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'glTF JSON' }), badge('Embedded only', 'import')),
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'FBX' }), badge('Unavailable', 'unavailable')),
    ),
    el('div', { class: 'divider' }),
    el('div', { class: 'section-label', text: 'Export' }),
    exporting,
    el('p', { class: 'footnote', style: { margin: '6px 0 10px' }, text: 'Current scene includes any live edit, scale, material or weld changes. The export can optionally save a new revision from the Edit tab.' }),
    downloadStored,
    state.lastExport ? el('div', { class: 'list', style: { marginTop: '10px' } },
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Last exported' }), el('span', { class: 'value', text: `${state.lastExport.format.toUpperCase()} · ${formatBytes(state.lastExport.sizeBytes)}` })),
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Hash' }), el('span', { class: 'value truncate', text: state.lastExport.hash })),
      el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Reopened' }), badge('Validated', 'local')),
    ) : null,
    el('div', { class: 'section-label', text: 'Stored asset' }),
    el('div', { class: 'kv' },
      kv('Format', assetFormatLabel(asset?.format)),
      kv('Size', formatBytes(asset?.sizeBytes)),
      kv('Revision', String(asset?.revision || 1)),
      kv('Hash', asset?.hash || '—'),
    ),
  );
}

function buildInspectorProvenance(asset) {
  const provenance = asset.provenance || {};
  const license = asset.license || {};
  return el('div', { class: 'inspector-body' },
    el('div', { class: 'section-label', text: 'Source' }),
    el('div', { class: 'kv' },
      kv('Source', asset.source?.name || 'Unknown'),
      kv('Model / tool', provenance.model || asset.provider || '—'),
      kv('Creator', provenance.creator || '—'),
      kv('Owner', provenance.owner || '—'),
      kv('Created', shortDate(asset.createdAt)),
      kv('Format', assetFormatLabel(asset.format)),
      kv('Size', formatBytes(asset.sizeBytes)),
      kv('Hash', asset.hash || '—'),
    ),
    el('div', { class: 'section-label', text: 'Licence' }),
    el('div', { class: 'kv' },
      kv('Name', license.name || 'Unknown'),
      kv('Commercial use', license.commercialUse || 'unknown'),
      kv('Restrictions', license.restrictions || 'No licence record. Do not assume commercial rights.'),
    ),
    el('div', { class: 'section-label', text: 'Revision history' }),
    el('div', { class: 'history' },
      ...(asset.history || []).slice().reverse().map((item) => el('div', { class: 'history-row' },
        el('span', { class: 'rev', text: `r${item.revision}` }),
        el('span', {}, `${item.action} · ${shortDate(item.at)} ${shortTime(item.at)}${item.note ? ` — ${item.note}` : ''}`),
      )),
    ),
    el('div', { class: 'divider' }),
    el('div', { class: 'footnote' },
      'Provenance is recorded locally with the asset metadata. The GLB bytes stay in IndexedDB and are not uploaded by this build. TGG does not grant rights that the underlying model or source asset does not provide.',
    ),
  );
}

function errorsAndWarnings(issues = [], warnings = []) {
  if (!issues.length && !warnings.length) return null;
  return el('div', { class: 'warning-list' },
    ...issues.map((issue) => el('div', { class: 'issue', text: issue })),
    ...warnings.slice(0, 8).map((warning) => el('div', { class: 'warning', text: warning })),
  );
}

function mountViewport({ holderId, emptyId, label, onTick = null }) {
  const holder = document.getElementById(holderId);
  if (!holder) return null;
  try {
    state.viewport = new ForgeViewport(holder, { onTick });
    return state.viewport;
  } catch (error) {
    const empty = document.getElementById(emptyId);
    if (empty) empty.innerHTML = `<strong>WebGL unavailable</strong><span>${error.message}</span>`;
    toast(`${label} unavailable: ${error.message}`, 'error', 8000);
    return null;
  }
}

function mountForgeViewport() {
  if (!mountViewport({ holderId: 'forge-viewport', emptyId: 'forge-empty', label: '3D preview' })) return;
  const asset = selectedAsset();
  if (asset) loadForgeAsset(asset);
  else document.getElementById('forge-loading')?.remove();
}

async function loadForgeAsset(asset) {
  const loading = document.getElementById('forge-loading');
  const empty = document.getElementById('forge-empty');
  if (loading) loading.style.display = 'flex';
  try {
    const loaded = await parseStoredAsset(asset);
    if (!state.viewport) return;
    state.currentScene = loaded;
    state.viewport.setAsset(loaded.root, loaded.clips);
    loading?.remove();
    empty?.remove();
    const live = inspectObject(loaded.root, { animations: loaded.clips });
    state.lastValidation = live;
    if (!asset.thumb) {
      setTimeout(async () => {
        try {
          if (!state.viewport) return;
          const thumb = state.viewport.captureThumbnail();
          await store.updateAsset(asset.id, { thumb });
        } catch {
          // A missing thumbnail is cosmetic; never block the asset.
        }
      }, 420);
    }
  } catch (error) {
    loading?.remove();
    if (empty) empty.innerHTML = `<strong>Could not open the asset</strong><span>${error.message}</span>`;
    toast(`Asset could not open: ${error.message}`, 'error', 7000);
  }
}

async function parseStoredAsset(asset) {
  const bytes = await store.readAssetBytes(asset.id);
  if (!bytes) {
    await store.markAssetMissing(asset.id);
    throw new Error('The IndexedDB bytes are missing. The metadata was kept so you can recover or remove only this asset.');
  }
  const loader = new GLTFLoader();
  const parsed = asset.format === 'gltf'
    ? await loader.parseAsync(new TextDecoder().decode(bytes), '')
    : await loader.parseAsync(bytes.slice(0), '');
  // GLTFLoader wraps a single scene root in an AuxScene Group. Exporting that
  // wrapper adds one node on every round trip and changes the hash; use the
  // authored root directly when the scene has exactly one root node.
  const root = authoredRoot(parsed.scene);
  return {
    root,
    clips: parsed.animations || [],
    parsed,
    restPose: captureRestPose(root),
  };
}

/* ------------------------------------------------------------------------- */
/* Asset actions                                                             */
/* ------------------------------------------------------------------------- */

function openAsset(id) {
  state.selectedAssetId = id;
  state.inspectorTab = 'inspect';
  navigate('forge');
}

async function downloadStoredAsset(asset) {
  if (!asset) return;
  try {
    const bytes = await store.readAssetBytes(asset.id);
    if (!bytes) { toast('No stored bytes found.', 'error'); return; }
    const file = assetFile(asset);
    downloadData(bytes, file.filename, file.mime);
    toast(`Downloading ${file.filename}.`, 'info');
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function exportCurrentAsset({ download = true, saveRevision = false } = {}) {
  const asset = selectedAsset();
  const scene = state.currentScene;
  if (!asset || !scene) { toast('Load an asset before exporting.', 'error'); return; }
  if (state.busy) return;
  state.busy = true;
  toast('Exporting and reopening the file…', 'info', 4500);
  try {
    const exportRoot = createRestPoseExportRoot(scene.root, scene.restPose);
    const result = await exportAndValidate(exportRoot, scene.clips, {
      format: state.exportFormat,
      name: asset.name,
    });
    state.lastExport = {
      format: result.format,
      sizeBytes: result.sizeBytes,
      hash: result.hash,
      stats: result.stats,
    };
    state.lastValidation = result.validation;
    if (saveRevision) {
      const thumb = state.viewport?.captureThumbnail?.() || asset.thumb;
      await store.updateAsset(asset.id, {
        format: result.format,
        sizeBytes: result.sizeBytes,
        hash: result.hash,
        stats: result.stats,
        validation: result.validation,
        thumb,
      }, {
        bytes: result.bytes,
        note: `Processed and re-exported as ${result.format.toUpperCase()} in 3D Forge.`,
      });
      state.edit.dirty = false;
      toast(`Revision saved: ${result.format.toUpperCase()} reopened and validated.`, 'success', 6000);
      render();
    } else {
      toast(`Validated ${result.format.toUpperCase()} — ${formatBytes(result.sizeBytes)}.`, 'success', 6000);
    }
    if (download) {
      const file = assetFile(asset, result.format);
      downloadData(result.bytes, file.filename, file.mime);
    }
    return result;
  } catch (error) {
    toast(`Export failed: ${error.message}`, 'error', 8000);
    return null;
  } finally {
    state.busy = false;
  }
}

async function saveProcessedRevision() {
  await exportCurrentAsset({ download: false, saveRevision: true });
  if (state.inspectorTab !== 'inspect') {
    state.inspectorTab = 'inspect';
    render();
  }
}

function pickImport() {
  const input = el('input', {
    type: 'file',
    accept: '.glb,.gltf,model/gltf-binary,model/gltf+json',
    onchange: (event) => {
      const file = event.target.files?.[0];
      if (file) importModelFile(file);
    },
  });
  input.click();
}

async function saveImportedAsset({
  id = newId('import'),
  name,
  bytes,
  parsed,
  format = 'glb',
  kind = null,
  source,
  provider = 'tgg-import',
  template = 'import',
  license,
  provenance,
  historyNote,
}) {
  const validation = inspectObject(parsed.scene, { animations: parsed.animations || [] });
  if (!validation.stats?.meshes) throw new Error('No meshes were found in this file.');
  const stats = {
    ...validation.stats,
    joints: validation.stats.joints || countSkeleton(parsed.scene),
    format,
    sizeBytes: bytes.byteLength,
    name,
  };
  const hash = await hashBytes(bytes);
  return store.addAsset({
    id,
    name: name.slice(0, 150),
    kind: kind || (stats.joints > 0 || (parsed.animations || []).length ? 'character' : 'prop'),
    format,
    source,
    provider,
    template,
    sizeBytes: bytes.byteLength,
    hash,
    stats,
    validation,
    license,
    provenance: {
      creator: store.state.user.id,
      generatedAt: new Date().toISOString(),
      owner: store.state.user.id,
      ...provenance,
    },
    projectId: activeProject()?.id || null,
    historyNote,
  }, bytes);
}

async function importModelFile(file) {
  if (!file) return;
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
    toast('Import a .glb or self-contained .gltf file.', 'error');
    return;
  }
  const format = lower.endsWith('.gltf') ? 'gltf' : 'glb';
  toast(`Reading ${file.name}…`, 'info');
  try {
    const bytes = await file.arrayBuffer();
    const loader = new GLTFLoader();
    const parsed = format === 'gltf'
      ? await loader.parseAsync(new TextDecoder().decode(bytes), '')
      : await loader.parseAsync(bytes.slice(0), '');
    const asset = await saveImportedAsset({
      name: file.name.replace(/\.(glb|gltf)$/i, ''),
      bytes,
      parsed,
      format,
      source: { type: 'user-upload', name: file.name, url: null },
      license: {
        name: 'User-supplied — verify before use',
        commercialUse: 'unknown',
        restrictions: 'TGG has not verified the rights to this uploaded file. Do not assume commercial use.',
      },
      provenance: { source: file.name, model: 'user-import' },
      historyNote: `Imported from ${file.name}.`,
    });
    toast(`Imported and inspected ${asset.name}.`, 'success');
    openAsset(asset.id);
  } catch (error) {
    toast(`Import failed: ${error.message}. External glTF dependencies are not fetched.`, 'error', 8000);
  }
}

function countSkeleton(root) {
  let count = 0;
  root.traverse((node) => {
    if (node.isBone || node.isSkinnedMesh) count += 1;
  });
  return count;
}

async function importCasualManSample({ reopen = false } = {}) {
  if (reopen) {
    openAsset('casual-man-cc0');
    return;
  }
  toast('Loading the real 13 MB CC0 Casual Man sample…', 'info', 5000);
  try {
    const response = await fetch(new URL('../world/assets/characters/identity/casual-man-rigged.glb', import.meta.url));
    if (!response.ok) throw new Error(`Sample fetch returned HTTP ${response.status}.`);
    const bytes = await response.arrayBuffer();
    const parsed = await new GLTFLoader().parseAsync(bytes.slice(0), '');
    const asset = await saveImportedAsset({
      id: 'casual-man-cc0',
      name: 'Casual Man CC0',
      bytes,
      parsed,
      kind: 'character',
      source: { type: 'licensed-sample', name: 'TGG licensed identity sample', url: null },
      template: 'licensed-sample',
      license: {
        name: 'CC0-1.0',
        commercialUse: 'permitted',
        restrictions: 'CC0 public-domain dedication. Credit kept for provenance: Grab3D / Quaternius base cast. No facial blendshapes.',
      },
      provenance: {
        creator: 'Grab3D / Quaternius',
        source: 'casual-man-rigged.glb',
        model: 'quaternius-casual-man-rigged',
      },
      historyNote: 'Imported from the licensed TGG identity sample (CC0-1.0).',
    });
    toast('CC0 Casual Man imported, inspected and saved.', 'success', 5000);
    openAsset(asset.id);
  } catch (error) {
    toast(`Sample import failed: ${error.message}`, 'error', 8000);
  }
}

async function beginRelief(file) {
  try {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    URL.revokeObjectURL(url);
    state.pendingReliefImage = image;
    const job = store.createJob({
      type: 'relief',
      prompt: file.name,
      templateId: 'relief',
      seed: Math.floor(Math.random() * 9000) + 1000,
      meta: { fileName: file.name },
    });
    toast(`Relief job queued · ${job.cost} credits held.`, 'info');
    processQueue();
  } catch (error) {
    toast(`Image could not be read: ${error.message}`, 'error');
  }
}

async function queueGeneration({ prompt, templateId, seed }) {
  try {
    const job = store.createJob({
      type: 'generate',
      prompt,
      templateId,
      seed: seed || Math.floor(Math.random() * 90000) + 1,
    });
    toast(`Generation queued · ${job.cost} credits held.`, 'info');
    processQueue();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function processQueue() {
  if (state.queueRunning) return;
  state.queueRunning = true;
  try {
    for (;;) {
      const job = store.state.jobs.find((item) => item.status === 'queued');
      if (!job) break;
      await runGenerationJob(job);
    }
  } finally {
    state.queueRunning = false;
    render();
  }
}

async function runGenerationJob(job) {
  let started = false;
  try {
    store.startJob(job.id);
    started = true;
    await delay(380);
    const current = store.getJob(job.id);
    if (!current || current.status === 'cancelled' || current.status === 'failed') return;
    if (store.state.settings.failureInjection) {
      throw new Error('Injected local generation failure (admin test).');
    }
    let built;
    if (job.type === 'relief') {
      if (!state.pendingReliefImage) throw new Error('The source image is no longer available.');
      built = generateReliefAsset(state.pendingReliefImage, {
        name: job.prompt || 'Image Relief',
        seed: job.seed,
      });
    } else {
      built = generateProceduralAsset({
        templateId: job.templateId,
        prompt: job.prompt,
        seed: job.seed,
      });
    }
    store.updateJobProgress(job.id, 0.48, 'Mesh and PBR material built; exporting…');
    const exported = await exportAndValidate(createRestPoseExportRoot(built.root, null), built.clips, { format: 'glb', name: built.name });
    const hash = exported.hash;
    const asset = await store.addAsset({
      id: newId(built.template || 'asset'),
      name: built.name,
      kind: built.kind,
      format: 'glb',
      source: built.source,
      provider: built.provider,
      template: built.template,
      sizeBytes: exported.sizeBytes,
      hash,
      stats: exported.stats,
      validation: exported.validation,
      license: built.license,
      provenance: {
        creator: store.state.user.id,
        source: built.source?.name || 'TGG Local Procedural',
        model: built.provider,
        prompt: built.prompt || job.prompt,
        templateId: built.template || job.templateId,
        seed: job.seed,
        generatedAt: new Date().toISOString(),
        owner: store.state.user.id,
      },
      projectId: activeProject()?.id || null,
      historyNote: `Generated by ${built.provider} and validated as GLB.`,
    }, exported.bytes);
    store.succeedJob(job.id, {
      assetId: asset.id,
      result: { format: 'glb', hash, stats: exported.stats },
    });
    state.pendingReliefImage = null;
    state.selectedAssetId = asset.id;
    state.inspectorTab = 'inspect';
    toast(`${asset.name} created, exported and reopened successfully.`, 'success', 6500);
  } catch (error) {
    if (started) {
      try {
        const current = store.getJob(job.id);
        if (current && !['succeeded', 'cancelled', 'failed'].includes(current.status)) {
          store.failJob(job.id, error);
        }
      } catch {
        // The job may already be cancelled; the ledger release is still recorded.
      }
    }
    toast(`Generation failed: ${error.message}`, 'error', 8000);
  }
}

function retryJob(jobId) {
  try {
    store.retryJob(jobId);
    toast('Job re-queued. The previous hold was released; a new attempt holds once.', 'info');
    processQueue();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function cancelJob(jobId) {
  try {
    store.cancelJob(jobId);
    toast('Job cancelled and credits released.', 'info');
    render();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function createProjectPrompt() {
  const name = await gamePrompt('New Forge project name', 'Untitled Production');
  if (name === null) return;
  const project = store.createProject({ name: name || 'Untitled Production', brief: '' });
  state.gameplayAssetId = null;
  toast(`Project “${project.name}” created.`, 'success');
  navigate('projects');
}

/* ------------------------------------------------------------------------- */
/* Gameplay Forge                                                            */
/* ------------------------------------------------------------------------- */

function buildGameplay() {
  const project = activeProject();
  const asset = gameplayAsset();
  const scenario = currentScenario();
  const lastPlaytest = project?.lastPlaytest ? store.getPlaytest(project.lastPlaytest) : null;
  const playtestState = playtestHandoff(lastPlaytest);
  const result = playtestResult(lastPlaytest);
  return el('div', { class: 'stack' },
    pageHead(
      'TGG GAMEPLAY FORGE // STAGE / TEST / RECORD',
      'Gameplay Forge',
      'Attach a validated asset to a browser-game scenario, run the deterministic test, then watch the same scenario play in the real Three.js runtime.',
      [
        button('Project manager', { size: 'sm', onClick: () => navigate('projects') }),
        button('Run playtest', { size: 'sm', variant: 'primary', onClick: runPlaytest }),
      ],
    ),
    el('div', { class: 'gameplay-grid' },
      el('div', { class: 'gameplay-main' },
        buildGameplayViewport(scenario, asset, lastPlaytest, result, playtestState),
        buildPlaytestResult(project, lastPlaytest, result, playtestState),
        buildGameplayAssetDependency(project, asset, scenario),
      ),
      el('div', { class: 'gameplay-side' },
        buildScenarioPanel(project, scenario, asset),
        buildVersionsPanel(project),
        buildEngineTargetsPanel(),
        buildManifestPanel(project, asset, scenario, lastPlaytest),
        buildProjectMemoryPanel(project),
      ),
    ),
  );
}

function buildGameplayViewport(scenario, asset, lastPlaytest, result, playtestState) {
  const loading = el('div', { class: 'loading-shade', id: 'gameplay-loading', text: 'LOADING RUNTIME…' });
  const empty = el('div', { class: 'viewport-empty', id: 'gameplay-empty' },
    el('strong', { text: asset ? 'Loading the exported asset…' : 'No asset for gameplay' }),
    el('span', { text: asset ? 'Opening the validated bytes in the browser runtime.' : 'Create or import a character/prop in 3D Forge first.' }),
  );
  const wrap = el('div', { class: 'viewport-wrap' },
    el('div', { class: 'viewport-canvas', id: 'gameplay-viewport' }),
    empty,
    loading,
    el('div', { class: 'viewport-hint', text: 'LIVE THREE.JS RUNTIME · ORBIT TO INSPECT' }),
  );
  return el('section', { class: 'panel gameplay-viewport' },
    el('div', { class: 'viewport-bar' },
      el('div', { class: 'viewport-title' },
        el('strong', { text: scenario?.name || 'Gameplay scenario' }),
        el('span', { text: `${scenario?.mechanic === 'collect' ? 'PROP COLLECT' : 'NPC PATROL'} · TGG BROWSER RUNTIME` }),
      ),
      el('div', { class: 'viewport-tools' },
        chip(asset ? asset.name : 'NO ASSET', asset ? 'mint' : 'red'),
        button('Run test', { size: 'sm', variant: 'primary', onClick: runPlaytest }),
      ),
    ),
    wrap,
    el('div', { class: 'viewport-footer' },
      el('span', { text: `${asset ? `${asset.stats?.joints || 0} JOINTS · ${asset.stats?.animationCount ?? 0} CLIPS · ${assetFormatLabel(asset.format)}` : 'WAITING FOR ASSET'}` }),
      el('span', { text: lastPlaytest ? `${playtestState.status.toUpperCase()} · ${timeAgo(lastPlaytest.at)}` : 'NOT TESTED THIS SESSION' }),
    ),
  );
}

function buildPlaytestResult(project, playtest, result, playtestState) {
  const checks = result?.checks || [];
  const status = playtestState.status;
  const hasResult = status !== 'missing';
  return el('section', { class: 'panel' },
    el('div', { class: 'result-head' },
      el('div', { class: 'result-title' },
        el('div', { class: `result-status ${status === 'pass' ? '' : hasResult ? 'fail' : 'idle'}`, text: status === 'pass' ? '✓' : hasResult ? '!' : '·' }),
        el('div', {},
          el('h2', { text: hasResult ? `Playtest ${status}` : 'No playtest result yet' }),
          el('div', { class: 'muted tiny', text: playtest ? `${shortDate(playtest.at)} ${shortTime(playtest.at)} · ${result?.mode || 'deterministic'}` : 'Run the scenario to record checks, metrics and provenance.' }),
        ),
      ),
      button('Run again', { size: 'sm', onClick: runPlaytest }),
    ),
    hasResult
      ? el('div', {},
        checks.length ? el('div', {}, ...checks.map((check) => el('div', { class: 'check-row' },
          el('span', { class: `check-mark ${check.pass ? '' : 'fail'}`, text: check.pass ? '✓' : '×' }),
          el('div', { class: 'check-copy' }, el('strong', { text: check.label }), el('span', { text: check.detail })),
        ))) : null,
        el('div', { class: 'metrics' },
          metric('Waypoints', `${result.metrics?.waypointsReached ?? 0}/${result.metrics?.totalWaypoints ?? 0}`),
          metric('Duration', `${result.metrics?.duration ?? 0}s`),
          metric('Travelled', `${result.metrics?.distance ?? 0}m`),
        ),
        el('div', { class: 'panel-body', style: { borderTop: '1px solid var(--line)' } },
          el('p', { class: 'footnote', text: 'The headless fixed-step simulation uses the same scenario and asset metadata as the live preview. A pass is recorded only when every check passes.' }),
        ),
      )
      : el('div', { class: 'empty' }, el('strong', { text: 'Unrun scenario' }), 'The test will report rig, animation, route, bounds, time and motion checks.'),
  );
}

function metric(label, value) {
  return el('div', { class: 'metric' }, el('span', { text: label }), el('strong', { text: String(value) }));
}

function buildGameplayAssetDependency(project, asset, scenario) {
  return el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Asset dependency' }),
      badge('VALIDATED BYTES', asset?.validation?.ok ? 'local' : 'simulated'),
    ),
    asset
      ? el('div', { class: 'panel-body' },
        el('div', { class: 'kv' },
          kv('Asset', asset.name),
          kv('Kind', kindLabel(asset.kind)),
          kv('Format', assetFormatLabel(asset.format)),
          kv('Hash', asset.hash || '—'),
          kv('Revision', String(asset.revision || 1)),
          kv('Licence', asset.license?.name || 'Unknown'),
          kv('Commercial', asset.license?.commercialUse || 'unknown'),
          kv('Project', project?.name || '—'),
        ),
        el('div', { class: 'row tight', style: { marginTop: '10px' } },
          button('Open in 3D Forge', { size: 'sm', onClick: () => openAsset(asset.id) }),
          button('Download GLB', { size: 'sm', variant: 'ghost', onClick: () => downloadStoredAsset(asset) }),
        ),
      )
      : el('div', { class: 'empty' }, el('strong', { text: 'No dependency' }), 'Create a character or prop before running a scenario.'),
  );
}

function buildScenarioPanel(project, scenario, asset) {
  const assetSelect = el('select', { class: 'select', onchange: (event) => { state.gameplayAssetId = event.target.value; } },
    ...store.state.assets.map((item) => el('option', { value: item.id, text: `${item.name} — ${kindLabel(item.kind)}` })),
  );
  if (asset) assetSelect.value = asset.id;
  if (!store.state.assets.length) assetSelect.append(el('option', { value: '', text: 'No assets yet' }));
  const mechanicSelect = el('select', {
    class: 'select',
    onchange: (event) => { state.gameplayMechanic = event.target.value; },
  },
  ...MECHANICS.map((mechanic) => el('option', { value: mechanic.id, text: `${mechanic.name} — ${mechanic.description}` })),
  );
  mechanicSelect.value = scenario?.mechanic || state.gameplayMechanic;
  const speed = el('input', {
    class: 'input',
    type: 'number',
    min: '0.2',
    max: '12',
    step: '0.1',
    value: String(state.gameplaySpeed || scenario?.speed || 1.8),
    oninput: (event) => { state.gameplaySpeed = Number(event.target.value) || 1.8; },
  });
  const duration = el('input', {
    class: 'input',
    type: 'number',
    min: '1',
    max: '120',
    step: '1',
    value: String(state.gameplayDuration || scenario?.duration || 12),
    oninput: (event) => { state.gameplayDuration = Number(event.target.value) || 12; },
  });
  const projectSelect = el('select', {
    class: 'select',
    onchange: (event) => {
      try { store.setActiveProject(event.target.value); render(); }
      catch (error) { toast(error.message, 'error'); }
    },
  }, ...store.state.projects.map((item) => el('option', { value: item.id, text: item.name })));
  if (project) projectSelect.value = project.id;
  const staged = scenarioDiff(project).staged;
  return el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Scenario' }),
      badge(staged ? 'UNCOMMITTED' : 'STAGED', staged ? 'simulated' : 'local'),
    ),
    el('div', { class: 'scenario-form' },
      field('Project', projectSelect),
      field('Asset', assetSelect, asset ? `${asset.kind} · ${asset.stats?.joints || 0} joints · ${asset.stats?.animationCount ?? 0} clips` : 'Create an asset first.'),
      field('Mechanic', mechanicSelect, MECHANICS.find((item) => item.id === state.gameplayMechanic)?.description || ''),
      el('div', { class: 'grid-2' }, field('Speed m/s', speed), field('Budget s', duration)),
      el('div', { class: 'info-box', text: 'The local test is deterministic and rule-based. It validates that the attached asset has the required rig/animation and that the route completes inside the arena and time budget.' }),
      el('div', { class: 'row tight' },
        button('Stage scenario', { size: 'sm', onClick: stageGameplay }),
        button('Run playtest', { size: 'sm', variant: 'primary', onClick: runPlaytest }),
      ),
      el('p', { class: 'footnote', text: 'A playtest commits a project version. Change staging and rollback are available below.' }),
    ),
  );
}

function buildVersionsPanel(project) {
  const versions = project?.versions || [];
  const select = el('select', { class: 'select' },
    ...versions.slice().reverse().map((version) => el('option', { value: version.id, text: `v${version.number} · ${version.note}` })),
  );
  if (project?.activeVersion) select.value = project.activeVersion;
  return el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Version staging' }),
      el('span', { class: 'micro', text: `${versions.length} COMMITTED` }),
    ),
    el('div', { class: 'panel-body' },
      versions.length
        ? el('div', { class: 'version-row', style: { padding: '0' } },
          select,
          button('Roll back', { size: 'sm', variant: 'ghost', onClick: () => rollbackGameplay(select.value) }),
        )
        : el('p', { class: 'footnote', text: 'No committed scenario yet. Staging a scenario and running a playtest commits version 1.' }),
      el('div', { class: 'row tight', style: { marginTop: '8px' } },
        button('Commit staged', { size: 'sm', onClick: commitGameplay }),
        button('Stage changes', { size: 'sm', variant: 'ghost', onClick: stageGameplay }),
      ),
    ),
  );
}

function buildEngineTargetsPanel() {
  return el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Game targets' }),
      el('span', { class: 'micro', text: 'VERIFIED VS UNAVAILABLE' }),
    ),
    el('div', {},
      ...ENGINE_TARGETS.map((target) => el('div', { class: 'model-row' },
        el('div', { class: 'model-copy' },
          el('strong', {}, target.name, badge(forgeStatusLabel(target.status), target.status)),
          el('p', { text: target.detail }),
        ),
      )),
    ),
  );
}

function buildManifestPanel(project, asset, scenario, playtest) {
  let manifest = null;
  const handoff = playtestHandoff(playtest);
  if (project && asset && scenario) {
    try { manifest = createGameManifest({ project, asset, scenario, playtest }); } catch { manifest = null; }
  }
  return el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Project handoff' }),
      badge(handoff.badge, handoff.tone),
    ),
    el('div', { class: 'panel-body' },
      el('p', { class: 'footnote', text: 'Downloads a game manifest with asset identity, format, hash, licence, dependencies, scenario and the recorded playtest. The browser runtime is supported; Unreal/Unity adapters are not configured.' }),
      el('div', { class: 'row tight', style: { marginTop: '9px' } },
        button('Download manifest', { size: 'sm', onClick: () => manifest && downloadJson(manifest, `${slug(project.name)}-manifest.json`) }),
        button('Download GLB', { size: 'sm', variant: 'ghost', onClick: () => downloadStoredAsset(asset) }),
      ),
      manifest ? el('div', { class: 'kv', style: { marginTop: '10px' } },
        kv('Format', manifest.format),
        kv('Verified runtime', handoff.runtimeLabel),
        kv('Dependencies', String(manifest.dependencies.length)),
        kv('Unverified engines', manifest.integration.unverifiedTargets.join(', ')),
      ) : null,
    ),
  );
}

function buildProjectMemoryPanel(project) {
  const memory = el('textarea', { class: 'textarea', rows: '3', placeholder: 'Project-specific brief, constraints or agent notes…' }, project?.memory?.notes || project?.brief || '');
  return el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', { text: 'Project memory' }),
      badge('LOCAL RULES', 'import'),
    ),
    el('div', { class: 'panel-body' },
      memory,
      el('div', { class: 'row tight', style: { marginTop: '7px' } },
        button('Save memory', {
          size: 'sm',
          onClick: () => {
            if (!project) return;
            store.updateProject(project.id, { memory: { notes: memory.value } });
            toast('Project memory saved locally.', 'success');
          },
        }),
      ),
      el('p', { class: 'footnote', style: { marginTop: '7px' }, text: 'The local rule engine uses this as context only; no LLM or external agent is connected.' }),
    ),
  );
}

function mountGameplayViewport() {
  if (!mountViewport({
    holderId: 'gameplay-viewport',
    emptyId: 'gameplay-empty',
    label: 'Gameplay runtime',
    onTick: liveTick,
  })) return;
  const asset = gameplayAsset();
  if (asset) loadGameplayAsset(asset, currentScenario());
}

async function loadGameplayAsset(asset, scenario) {
  const loading = document.getElementById('gameplay-loading');
  const empty = document.getElementById('gameplay-empty');
  if (loading) loading.style.display = 'flex';
  try {
    const loaded = await parseStoredAsset(asset);
    if (!state.viewport) return;
    state.currentGameScene = loaded;
    state.viewport.setAsset(loaded.root, loaded.clips);
    state.viewport.setMarkers(scenario.waypoints);
    if (scenario.mechanic === 'collect') state.viewport.setPlayer({ x: 0, z: 3 });
    loading?.remove();
    empty?.remove();
    startLive(scenario);
  } catch (error) {
    loading?.remove();
    if (empty) empty.innerHTML = `<strong>Could not open the gameplay asset</strong><span>${error.message}</span>`;
    toast(`Gameplay asset failed: ${error.message}`, 'error', 8000);
  }
}

function startLive(scenario) {
  const scene = state.currentGameScene;
  if (!scene) return;
  const waypoints = scenario.waypoints || [];
  const first = waypoints[0] || { x: 0, z: 0 };
  scene.root.position.set(first.x, 0, first.z);
  scene.root.rotation.set(0, 0, 0);
  state.viewport?.setMarkers(waypoints);
  state.live = {
    scenario,
    time: 0,
    targetIndex: 1,
    reached: 1,
    player: { x: 0, z: 3 },
    done: false,
    collected: false,
  };
  if (scenario.mechanic === 'collect') {
    state.viewport?.setPlayer({ x: 0, z: 3 });
    state.viewport?.playClip('Idle');
  } else {
    state.viewport?.setPlayer(null);
    state.viewport?.playClip('Walk');
  }
}

function liveTick(delta) {
  const live = state.live;
  const scene = state.currentGameScene;
  if (!live || live.done || !scene) return;
  const scenario = live.scenario;
  live.time += delta;
  if (scenario.mechanic === 'patrol') {
    const waypoints = scenario.waypoints || [];
    const target = waypoints[live.targetIndex];
    if (!target) { live.done = true; return; }
    const root = scene.root;
    const step = Math.max(0.1, scenario.speed) * delta;
    const next = moveToward(root.position, target, step);
    if (next.arrived) {
      root.position.x = target.x;
      root.position.z = target.z;
      live.reached += 1;
      live.targetIndex += 1;
      if (live.targetIndex >= waypoints.length) {
        live.done = true;
        state.viewport?.playClip('Idle');
      }
    } else {
      root.position.x = next.x;
      root.position.z = next.z;
      root.rotation.y = Math.atan2(next.dx, next.dz);
    }
  } else {
    const target = (scenario.waypoints || [])[0];
    if (!target) { live.done = true; return; }
    const step = Math.max(0.1, scenario.speed) * delta;
    const next = moveToward(live.player, target, step);
    if (next.arrived) {
      live.player = { x: target.x, z: target.z };
      live.collected = true;
      live.done = true;
    } else {
      live.player = { x: next.x, z: next.z };
    }
    state.viewport?.setPlayer(live.player);
  }
}

function stageGameplay() {
  const project = activeProject();
  try {
    const scenario = scenarioFromState();
    store.stageScenario(project.id, scenario, 'Staged from the Gameplay Forge scenario panel.');
    state.gameplayMechanic = scenario.mechanic;
    state.gameplaySpeed = scenario.speed;
    state.gameplayDuration = scenario.duration;
    toast('Scenario staged. Commit it or run a playtest to record a version.', 'success');
    render();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function commitGameplay() {
  const project = activeProject();
  try {
    const version = store.commitScenario(project.id, null, 'Committed from Gameplay Forge.');
    toast(`Committed version ${version.number}.`, 'success');
    render();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function rollbackGameplay(versionId) {
  const project = activeProject();
  try {
    store.rollbackScenario(project.id, versionId);
    state.gameplayMechanic = project.scenario?.mechanic || state.gameplayMechanic;
    toast('Project scenario rolled back.', 'success');
    render();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function runPlaytest() {
  const project = activeProject();
  const asset = gameplayAsset();
  if (!asset) { toast('Create or import an asset before running a playtest.', 'error'); return; }
  const scenario = scenarioFromState();
  const validation = validateScenario(scenario);
  if (!validation.ok) { toast(`Scenario invalid: ${validation.issues.join(' ')}`, 'error', 7000); return; }
  let job = null;
  try {
    store.stageScenario(project.id, scenario, 'Staged by a playtest run.');
    job = store.createJob({
      type: 'playtest',
      projectId: project.id,
      prompt: scenario.name,
      meta: { assetId: asset.id, scenarioId: scenario.id },
    });
    store.startJob(job.id);
    await delay(260);
    const result = simulateScenario(scenario, asset);
    store.commitScenario(project.id, null, 'Committed with playtest.');
    const playtest = store.recordPlaytest(project.id, scenario, result, asset.id);
    store.succeedJob(job.id, { assetId: asset.id, result });
    state.gameplayMechanic = scenario.mechanic;
    state.gameplaySpeed = scenario.speed;
    state.gameplayDuration = scenario.duration;
    toast(`Playtest ${result.status}: ${result.checks.filter((check) => !check.pass).length} failing checks.`, result.status === 'pass' ? 'success' : 'error', 7000);
    render();
  } catch (error) {
    if (job) {
      try {
        const current = store.getJob(job.id);
        if (current && !['succeeded', 'failed', 'cancelled'].includes(current.status)) store.failJob(job.id, error);
      } catch {
        // The job may already be terminal.
      }
    }
    toast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------------- */
/* Asset Library                                                             */
/* ------------------------------------------------------------------------- */

function assetCard(asset) {
  const selected = selectedAsset()?.id === asset.id;
  return el('article', { class: `asset-card ${selected ? 'selected' : ''}` },
    el('div', { class: 'asset-thumb' },
      asset.thumb ? el('img', { src: asset.thumb, alt: asset.name }) : el('span', { text: kindGlyph(asset.kind) }),
      badge(kindLabel(asset.kind), 'local'),
      el('span', { class: 'fmt', text: assetFormatLabel(asset.format) }),
    ),
    el('div', { class: 'asset-card-body' },
      el('strong', { text: asset.name }),
      el('div', { class: 'meta', text: `${asset.stats?.triangles?.toLocaleString?.() || 0} tris · ${asset.stats?.textures || 0} textures · ${asset.stats?.joints || 0} joints` }),
      el('div', { class: 'meta truncate', text: `${asset.license?.name || 'Unknown licence'} · ${formatBytes(asset.sizeBytes)}` }),
      el('div', { class: 'meta truncate', text: asset.source?.name || 'Unknown source' }),
    ),
    el('div', { class: 'asset-card-actions' },
      button('Open', { size: 'sm', onClick: () => openAsset(asset.id) }),
      button('Use', { size: 'sm', variant: 'ghost', onClick: () => useAssetInGameplay(asset.id) }),
      button('Download', { size: 'sm', variant: 'ghost', onClick: () => downloadStoredAsset(asset) }),
      button('Delete', { size: 'sm', variant: 'danger', onClick: () => deleteAsset(asset) }),
    ),
  );
}

function buildAssets() {
  const query = (state.assetQuery || '').toLowerCase();
  const search = el('input', {
    class: 'input',
    type: 'search',
    placeholder: 'Search assets, kind or source…',
    value: state.assetQuery || '',
    oninput: (event) => {
      state.assetQuery = event.target.value;
      renderGrid(event.target.value);
    },
  });
  const grid = el('div', { class: 'library-grid' });
  const renderGrid = (nextQuery = '') => {
    const filtered = store.state.assets.filter((asset) => {
      const text = `${asset.name} ${asset.kind} ${asset.source?.name || ''}`.toLowerCase();
      return !String(nextQuery || '').toLowerCase() || text.includes(String(nextQuery).toLowerCase());
    });
    grid.innerHTML = '';
    if (!filtered.length) {
      grid.append(el('div', { class: 'empty' }, el('strong', { text: 'No matching assets' }), 'Generate a local asset or import a GLB.'));
      return;
    }
    filtered.forEach((asset) => grid.append(assetCard(asset)));
  };
  renderGrid(query);
  return el('div', { class: 'stack' },
    pageHead('TGG ASSET LAB // SHARED FORGE LIBRARY', 'Asset Library', 'Every saved asset keeps source, model, format, dimensions, polygon counts, textures, licence and revision history.', [
      button('Import model', { size: 'sm', onClick: pickImport }),
      button('Open 3D Forge', { size: 'sm', variant: 'primary', onClick: () => navigate('forge') }),
    ]),
    el('div', { class: 'library-toolbar' },
      search,
      chip(`${store.state.assets.length} assets`),
      chip(`${formatBytes(store.usage.storedBytes)} stored`),
      button('Casual Man CC0 sample', { size: 'sm', variant: 'ghost', onClick: () => importCasualManSample({ reopen: Boolean(store.getAsset('casual-man-cc0')) }) }),
    ),
    grid,
  );
}

function useAssetInGameplay(assetId) {
  state.gameplayAssetId = assetId;
  toast('Asset attached to Gameplay Forge.', 'success');
  navigate('gameplay');
}

async function deleteAsset(asset) {
  if (!await gameConfirm(`Delete “${asset.name}” from the Forge library? The stored bytes and its project links are removed. This does not affect TGG World or the original source file.`)) return;
  try {
    await store.deleteAsset(asset.id);
    if (state.selectedAssetId === asset.id) state.selectedAssetId = null;
    toast(`“${asset.name}” deleted.`, 'info');
    render();
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------------- */
/* Projects                                                                  */
/* ------------------------------------------------------------------------- */

function buildProjects() {
  const active = activeProject();
  const nameInput = el('input', { class: 'input', value: active?.name || '' });
  const briefInput = el('textarea', { class: 'textarea', rows: '3' }, active?.brief || '');
  const memoryInput = el('textarea', { class: 'textarea', rows: '4' }, active?.memory?.notes || '');
  const newName = el('input', { class: 'input', placeholder: 'New project name', value: '' });
  const newBrief = el('input', { class: 'input', placeholder: 'Brief (optional)', value: '' });
  return el('div', { class: 'stack' },
    pageHead('TGG PRODUCTION REGISTRY // PROJECTS', 'Projects', 'One local project registry for assets, scenarios, versions, memory, permissions and playtest records.', [
      button('Gameplay Forge', { size: 'sm', variant: 'mint', onClick: () => navigate('gameplay') }),
    ]),
    el('div', { class: 'admin-grid' },
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Create project' })),
        el('div', { class: 'panel-body' },
          el('div', { class: 'stack tight' },
            field('Name', newName),
            field('Brief', newBrief),
            button('Create project', {
              size: 'sm',
              variant: 'primary',
              onClick: () => {
                const project = store.createProject({ name: newName.value || 'Untitled Production', brief: newBrief.value });
                state.gameplayAssetId = null;
                toast(`Project “${project.name}” created.`, 'success');
                render();
              },
            }),
          ),
        ),
      ),
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Registry' }), el('span', { class: 'micro', text: `${store.state.projects.length} LOCAL PROJECTS` })),
        el('div', {},
          ...store.state.projects.map((project) => el('button', {
            type: 'button',
            class: 'rail-btn',
            style: { width: '100%', padding: '9px 12px', borderBottom: '1px solid var(--line)', borderRadius: '0' },
            onclick: () => { store.setActiveProject(project.id); render(); },
          },
          el('span', { class: 'rail-icon', text: project.id === active?.id ? '●' : '○' }),
          el('span', { style: { flex: '1' } },
            el('strong', { style: { display: 'block', fontSize: '11px' }, text: project.name }),
            el('span', { class: 'muted tiny', text: `${project.assetIds.length} assets · ${project.versions.length} versions · ${project.scenario?.mechanic || 'no scenario'}` }),
          ),
          el('span', { class: 'badge local', text: project.id === active?.id ? 'ACTIVE' : 'OPEN' }),
          )),
        ),
      ),
    ),
    active ? el('div', { class: 'admin-grid' },
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Active project' }), badge('LOCAL OWNER', 'local')),
        el('div', { class: 'panel-body' },
          el('div', { class: 'stack tight' },
            field('Name', nameInput),
            field('Brief', briefInput),
            el('div', { class: 'row tight' },
              button('Save project', {
                size: 'sm', variant: 'primary',
                onClick: () => {
                  store.updateProject(active.id, { name: nameInput.value, brief: briefInput.value });
                  toast('Project saved.', 'success');
                  render();
                },
              }),
              button('Open gameplay', { size: 'sm', variant: 'mint', onClick: () => navigate('gameplay') }),
            ),
          ),
          el('div', { class: 'divider' }),
          el('div', { class: 'kv' },
            kv('ID', active.id),
            kv('Engine', active.engine),
            kv('Created', shortDate(active.createdAt)),
            kv('Updated', timeAgo(active.updatedAt)),
            kv('Owner', active.permissions.owner),
            kv('Permissions', 'Local owner only; no hosted team auth'),
            kv('Assets', String(active.assetIds.length)),
            kv('Scenario', active.scenario?.name || 'Not committed'),
            kv('Active version', active.activeVersion || '—'),
          ),
          el('div', { class: 'divider' }),
          el('div', { class: 'section-label', text: 'Project assets' }),
          el('div', { class: 'asset-strip' },
            ...(active.assetIds.map((id) => store.getAsset(id)).filter(Boolean).map((asset) => miniAssetCard(asset))),
          ),
          !active.assetIds.length ? el('p', { class: 'footnote', text: 'No assets linked. Create one in 3D Forge; new assets attach to the active project.' }) : null,
        ),
      ),
      el('div', { class: 'stack' },
        el('section', { class: 'panel' },
          el('div', { class: 'panel-head' }, el('h2', { text: 'Project memory' }), badge('LOCAL RULES', 'import')),
          el('div', { class: 'panel-body' },
            memoryInput,
            el('div', { class: 'row tight', style: { marginTop: '7px' } },
              button('Save memory', {
                size: 'sm',
                onClick: () => {
                  store.updateProject(active.id, { memory: { notes: memoryInput.value } });
                  toast('Memory saved.', 'success');
                },
              }),
            ),
            el('p', { class: 'footnote', style: { marginTop: '7px' }, text: 'Project-specific context for the local rule engine. No external LLM is connected.' }),
          ),
        ),
      ),
    ) : null,
  );
}

/* ------------------------------------------------------------------------- */
/* Credits and plans                                                         */
/* ------------------------------------------------------------------------- */

function buildCredits() {
  const summary = store.summary();
  const ledger = store.getLedger().slice().reverse().slice(0, 30);
  const billing = store.state.settings.billing;
  const providers = Object.values(billing.providers || {});
  return el('div', { class: 'stack' },
    pageHead('TGG FORGE // CREDITS & SUBSCRIPTION', 'Credits & Plans', 'Draft launch pricing, an auditable local credit ledger and plan entitlements. Real checkout is not configured; sandbox confirmation is explicit and never charges money.', [
      button('Admin & sandbox', { size: 'sm', variant: 'ghost', onClick: () => navigate('admin') }),
      button('Export ledger', { size: 'sm', onClick: () => downloadJson({ exportedAt: new Date().toISOString(), account: summary.account, plan: summary.plan, ledger: store.getLedger(), verification: store.verifyLedger() }, 'tgg-forge-ledger.json') }),
    ]),
    el('div', { class: 'credit-hero' },
      el('div', { class: 'metric-card' }, el('span', { text: 'AVAILABLE CREDITS' }), el('strong', {}, String(summary.balance), el('small', { text: ' CR' })), el('p', { text: `${store.plan.name} · monthly allocation ${store.plan.credits}` })),
      el('div', { class: 'metric-card' }, el('span', { text: 'SAVED ASSETS' }), el('strong', {}, String(summary.usage.assets), el('small', { text: ` / ${summary.entitlements.assets}` })), el('p', { text: `${formatBytes(summary.usage.storedBytes)} of ${summary.entitlements.storageMb === Infinity ? 'custom' : `${summary.entitlements.storageMb} MB`} storage` })),
      el('div', { class: 'metric-card' }, el('span', { text: 'CONCURRENCY' }), el('strong', {}, String(summary.entitlements.concurrency), el('small', { text: ' TASKS' })), el('p', { text: `${summary.usage.runningJobs} running · ${summary.usage.queuedJobs} queued` })),
    ),
    el('div', { class: 'amber-box' }, 'Proposed launch prices. Payments are not active: Stripe and PayPal are not configured, so no real subscription or credit pack can be purchased in this build. The buttons below are disabled except in the explicit local sandbox in Admin.'),
    el('div', { class: 'plan-grid' },
      ...PLANS.map((plan) => planCard(plan, summary)),
    ),
    el('div', { class: 'admin-grid' },
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Credit ledger' }), badge(summary.ledger.ok ? 'BALANCED' : 'TAMPERED', summary.ledger.ok ? 'local' : 'unavailable')),
        el('div', { class: 'panel-body flush' },
          ledger.length ? el('div', { style: { overflowX: 'auto' } },
            el('table', { class: 'ledger' },
              el('thead', {}, el('tr', {}, ...['Time', 'Kind', 'Description', 'Amount', 'Balance'].map((head) => el('th', { text: head })))),
              el('tbody', {}, ...ledger.map((entry) => el('tr', {},
                el('td', { class: 'mono', text: `${shortDate(entry.at)} ${shortTime(entry.at)}` }),
                el('td', { class: 'kind', text: entry.kind }),
                el('td', { class: 'desc', text: entry.description }),
                el('td', { class: `amount ${entry.amount >= 0 ? 'pos' : 'neg'}`, text: `${entry.amount > 0 ? '+' : ''}${entry.amount}` }),
                el('td', { class: 'mono', text: String(entry.balanceAfter) }),
              ))),
            ),
          ) : el('div', { class: 'empty' }, el('strong', { text: 'No ledger entries' }), 'The initial Free grant appears here.'),
        ),
      ),
      el('div', { class: 'stack' },
        el('section', { class: 'panel' },
          el('div', { class: 'panel-head' }, el('h2', { text: 'Credit packs' }), el('span', { class: 'micro', text: 'PROPOSED / SANDBOX ONLY' })),
          el('div', { class: 'panel-body' },
            ...CREDIT_PACKS.map((pack) => el('div', { class: 'provider' },
              el('div', {}, el('strong', { text: `${pack.credits.toLocaleString()} credits` }), el('span', { class: 'detail', text: `$${pack.priceUsd} proposed · one-time pack` })),
              button('Not purchasable', { size: 'sm', variant: 'ghost', disabled: true }),
            )),
            el('p', { class: 'footnote', text: 'Credit costs per operation are listed in the Developer center. Subscription credits, purchased credits, expiry and refunds are not active until real terms and a provider are configured.' }),
          ),
        ),
        el('section', { class: 'panel' },
          el('div', { class: 'panel-head' }, el('h2', { text: 'Payment providers' })),
          el('div', { class: 'panel-body' },
            ...providers.map((provider) => el('div', { class: 'provider' },
              el('div', {}, el('strong', { text: provider.label }), el('span', { class: 'detail', text: provider.detail })), badge(provider.configured ? 'Configured' : 'Not configured', provider.configured ? 'local' : 'unavailable'),
            )),
            el('div', { class: 'draft-note' }, 'SANDBOX: ', billing.sandboxLabel),
          ),
        ),
      ),
    ),
  );
}

function planCard(plan, summary) {
  const current = summary.plan.id === plan.id;
  const price = store.state.settings.planPrices[plan.id] ?? plan.priceUsd;
  return el('article', { class: `plan-card ${current ? 'current' : ''} ${plan.id === 'studio' ? 'recommended' : ''}` },
    el('div', { class: 'plan-name', text: plan.name }),
    el('div', { class: 'plan-price' }, price === null ? 'Custom' : `$${price}`, price === null ? null : el('small', { text: '/mo' })),
    el('div', { class: 'muted tiny', text: plan.tagline }),
    el('ul', { class: 'plan-features' }, ...plan.features.map((feature) => el('li', { text: feature }))),
    el('div', { class: 'muted tiny', text: `${plan.credits ?? 'Custom'} credits · ${plan.assets ?? 'Custom'} assets · ${plan.concurrency} concurrent` }),
    button(current ? 'Current plan' : plan.purchasable ? 'Choose plan' : 'Proposed — not purchasable', {
      size: 'sm',
      variant: current ? 'ghost' : 'primary',
      disabled: !plan.purchasable || current,
      title: 'Real checkout is not configured. Use Admin sandbox for local entitlement tests.',
    }),
  );
}

/* ------------------------------------------------------------------------- */
/* Developer / API                                                           */
/* ------------------------------------------------------------------------- */

function buildDeveloper() {
  return el('div', { class: 'stack' },
    pageHead('TGG FORGE // DEVELOPER CENTER', 'Developer / API', 'Provider-independent models, real local capabilities and the local JavaScript API. No hosted HTTP API, API key or OAuth layer is configured in this build.', [
      button('Model registry', { size: 'sm', onClick: () => document.getElementById('modelRegistry')?.scrollIntoView({ behavior: 'smooth' }) }),
      button('Copy API example', { size: 'sm', variant: 'ghost', onClick: () => copyText(apiExample()) }),
    ]),
    el('div', { class: 'admin-grid' },
      el('section', { class: 'panel', id: 'modelRegistry' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Model registry' }), el('span', { class: 'micro', text: 'AVAILABLE / UNAVAILABLE' })),
        el('div', {}, ...MODEL_REGISTRY.map((model) => el('div', { class: 'model-row' },
          el('div', { class: 'model-copy' },
            el('strong', {}, model.name, badge(forgeStatusLabel(model.status), model.status)),
            el('p', { text: model.notes }),
            el('div', { class: 'model-meta', text: `${model.vendor} · v${model.version} · ${model.costCredits === null ? 'cost not set' : `${model.costCredits} CR`} · ${model.integration}` }),
            el('div', { class: 'model-meta', text: `Licence: ${model.license}` }),
          ),
        ))),
      ),
      el('div', { class: 'stack' },
        		el('section', { class: 'panel' },
		  el('div', { class: 'panel-head' }, el('h2', { text: 'Local API' }), badge('DEVELOPER ONLY', 'import')),
          el('div', { class: 'panel-body' },
            el('p', { class: 'footnote', text: 'The local JavaScript API is available on this page as window.TGGForge. It is not authenticated and not a hosted service. Do not expose it to untrusted pages.' }),
            el('pre', { class: 'code' }, apiExample()),
            el('div', { class: 'row tight', style: { marginTop: '8px' } },
              button('Batch three local props', {
                size: 'sm', variant: 'ghost',
                onClick: async () => {
                  const jobs = await window.TGGForge.batch(['Relay beacon for the east roof', 'Cargo crate for bay three', 'Relay tower for the market']);
                  toast(`${jobs.length} batch jobs queued locally.`, 'success');
                  render();
                },
              }),
            ),
          ),
        ),
      ),
    ),
    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', { text: 'Capability matrix' }), badge('NO FABRICATED PROVIDERS', 'simulated')),
      el('div', { class: 'panel-body' }, el('div', { class: 'list' },
        ...CAPABILITY_MATRIX.map((item) => el('div', { class: 'list-row' },
          el('span', { class: 'name', text: item.label }),
          el('span', { class: 'value', text: item.detail }),
          badge(forgeStatusLabel(item.status), item.status),
        )),
      )),
    ),
    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', { text: 'Engine targets' }), el('span', { class: 'micro', text: 'VERIFIED = BROWSER ONLY' })),
      el('div', { class: 'panel-body' }, el('div', { class: 'list' },
        ...ENGINE_TARGETS.map((target) => el('div', { class: 'list-row' },
          el('span', { class: 'name', text: target.name }),
          badge(forgeStatusLabel(target.status), target.status),
          el('span', { class: 'value', text: target.detail }),
        )),
      )),
    ),
    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', { text: 'Formats & operations' }), el('span', { class: 'micro', text: 'COST IN CREDITS' })),
      el('div', { class: 'panel-body' }, el('div', { class: 'list' },
        ...Object.entries(JOB_TYPES).map(([id, type]) => el('div', { class: 'list-row' },
          el('span', { class: 'name', text: type.label }),
          el('span', { class: 'value', text: `${type.costCredits} CR · ${type.provider}` }),
        )),
        el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'GLB / glTF import' }), el('span', { class: 'value', text: '0 CR · self-contained only' })),
        el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'FBX' }), badge('Unavailable', 'unavailable')),
        el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Hosted HTTP API' }), badge('Unavailable', 'unavailable')),
      )),
    ),
  );
}

function apiExample() {
  return `const job = await TGGForge.generate({
  prompt: 'Courier mech for a night-market patrol',
  templateId: 'courier',
  seed: 27,
});

TGGForge.getAssets();
TGGForge.getSummary();
await TGGForge.batch(['Relay beacon', 'Cargo crate']);`;
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied.', 'success'); }
  catch { toast('Clipboard is unavailable; select the text manually.', 'info'); }
}

/* ------------------------------------------------------------------------- */
/* Admin sandbox                                                             */
/* ------------------------------------------------------------------------- */

function buildAdmin() {
  const summary = store.summary();
  const billing = store.state.settings.billing;
  const lastSucceeded = store.state.jobs.find((job) => job.status === 'succeeded' && job.cost > 0 && !job.refunded);
  const failedJob = store.state.jobs.find((job) => job.status === 'failed' && job.cost > 0 && !job.refunded);
  return el('div', { class: 'stack' },
    pageHead('TGG FORGE // LOCAL ADMIN', 'Admin & Billing', 'Administrator console for plan prices, sandbox billing, jobs, webhook deduplication and audit history. This is a local development console, not a production payment system.', [
      badge('SANDBOX — NO MONEY MOVES', 'simulated'),
    ]),
    el('div', { class: 'sandbox' },
      el('strong', { text: 'Sandbox billing tests' }),
      el('p', { class: 'footnote', text: 'These controls create sandbox entitlements and ledger records only. They are not a checkout and must not be exposed as one.' }),
      el('div', { class: 'row' },
        button('Confirm 500-credit pack', { size: 'sm', onClick: sandboxPack }),
        button('Replay same pack webhook', { size: 'sm', variant: 'ghost', onClick: sandboxReplayPack }),
        button('Start Studio sandbox', { size: 'sm', onClick: sandboxStudio }),
        button('Cancel sandbox plan', { size: 'sm', variant: 'ghost', onClick: sandboxCancel }),
      ),
      el('div', { class: 'row' },
        button('Allocate monthly credits', { size: 'sm', variant: 'ghost', onClick: sandboxMonthly }),
        button(lastSucceeded ? 'Refund last succeeded job' : 'No refundable job', { size: 'sm', variant: 'ghost', disabled: !lastSucceeded, onClick: () => sandboxRefund(lastSucceeded) }),
        button(failedJob ? 'Retry failed job' : 'No failed job', { size: 'sm', variant: 'ghost', disabled: !failedJob, onClick: () => failedJob && retryJob(failedJob.id) }),
      ),
      el('label', { class: 'check', style: { marginTop: '10px' } },
        el('input', {
          type: 'checkbox',
          checked: Boolean(store.state.settings.failureInjection),
          onchange: (event) => {
            store.setFailureInjection(event.target.checked);
            toast(`Failure injection ${event.target.checked ? 'enabled' : 'disabled'}.`, 'info');
            render();
          },
        }),
        'Fail the next generation (ledger release test)',
      ),
    ),
    el('div', { class: 'admin-grid' },
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Plan price configuration' }), el('span', { class: 'micro', text: 'DRAFT ONLY' })),
        el('div', { class: 'panel-body' },
          ...PLANS.map((plan) => {
            const input = el('input', { class: 'input', type: 'number', min: '0', step: '1', value: String(store.state.settings.planPrices[plan.id] ?? plan.priceUsd ?? '') });
            return el('div', { class: 'row tight', style: { marginBottom: '7px' } },
              el('span', { style: { flex: '1', fontSize: '11px' }, text: plan.name }),
              el('div', { style: { width: '90px' } }, input),
              button('Set', {
                size: 'sm', variant: 'ghost',
                onClick: () => {
                  try {
                    store.updatePlanPrice(plan.id, Number(input.value));
                    toast(`${plan.name} draft price set; no payment provider was contacted.`, 'success');
                    render();
                  } catch (error) { toast(error.message, 'error'); }
                },
              }),
            );
          }),
          el('p', { class: 'footnote', text: `Billing providers: ${Object.values(billing.providers).map((provider) => `${provider.label} ${provider.configured ? 'configured' : 'not configured'}`).join(' · ')}.` }),
        ),
      ),
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Workspace' }), el('span', { class: 'micro', text: `${store.state.webhookEvents.length} EVENTS` })),
        el('div', { class: 'panel-body' },
          el('div', { class: 'kv' },
            kv('Plan', store.plan.name),
            kv('Balance', `${store.balance} credits`),
            kv('Ledger', summary.ledger.ok ? 'balanced' : 'tampered'),
            kv('Assets', `${summary.usage.assets} / ${summary.entitlements.assets}`),
            kv('Storage', `${formatBytes(summary.usage.storedBytes)} / ${summary.entitlements.storageMb === Infinity ? 'custom' : `${summary.entitlements.storageMb} MB`}`),
            kv('Jobs', `${store.state.jobs.length} total`),
          ),
          el('div', { class: 'divider' }),
          el('div', { class: 'row tight' },
            button('Export audit JSON', { size: 'sm', variant: 'ghost', onClick: () => downloadJson({ audit: store.getAudit(), ledger: store.getLedger(), webhooks: store.state.webhookEvents }, 'tgg-forge-audit.json') }),
            button('Reset local workspace', {
              size: 'sm', variant: 'danger',
              onClick: async () => {
                if (!await gameConfirm('Reset the local Forge workspace? Metadata, jobs, projects and ledger return to a fresh Free account. Asset bytes remain in IndexedDB and can be removed by deleting assets before reset.')) return;
                store.resetLocalWorkspace();
                state.selectedAssetId = null;
                toast('Local workspace reset. Sandbox only.', 'info');
                render();
              },
            }),
          ),
        ),
      ),
    ),
    el('div', { class: 'admin-grid' },
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Jobs' }), el('span', { class: 'micro', text: `${store.state.jobs.length} TOTAL` })),
        el('div', { style: { maxHeight: '330px', overflowY: 'auto' } },
          ...(store.state.jobs.slice(0, 20).map(jobRow)),
          !store.state.jobs.length ? el('div', { class: 'empty' }, el('strong', { text: 'No jobs' })) : null,
        ),
      ),
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Audit trail' }), el('span', { class: 'micro', text: 'LOCAL APPEND-ONLY' })),
        el('div', { class: 'panel-body', style: { maxHeight: '330px', overflowY: 'auto' } },
          ...(store.getAudit().slice(0, 25).map((item) => el('div', { class: 'audit-row' },
            el('time', { text: shortTime(item.at) }),
            el('span', { class: 'action', text: item.action }),
            el('span', { class: 'detail', text: item.detail }),
          ))),
        ),
      ),
    ),
    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', { text: 'Webhook event log' }), el('span', { class: 'micro', text: 'IDEMPOTENCY KEYS' })),
      el('div', { class: 'panel-body flush' },
        store.state.webhookEvents.length
          ? el('div', { style: { overflowX: 'auto' } }, el('table', { class: 'table' },
            el('thead', {}, el('tr', {}, ...['Event ID', 'Type', 'Received', 'Provider'].map((head) => el('th', { text: head })))),
            el('tbody', {}, ...store.state.webhookEvents.map((event) => el('tr', {},
              el('td', { class: 'mono', text: event.id }),
              el('td', { text: event.type }),
              el('td', { text: `${shortDate(event.at)} ${shortTime(event.at)}` }),
              el('td', { text: event.provider }),
            ))),
          ))
          : el('div', { class: 'empty' }, el('strong', { text: 'No webhook events' }), 'Run the sandbox purchase test to create one.'),
      ),
    ),
  );
}

function sandboxPack() {
  try {
    const result = store.purchaseCredits({ packId: 'pack-500', eventId: 'evt_sandbox_pack_demo' });
    toast(`Sandbox pack confirmed: +${result.pack.credits} credits. No real money moved.`, 'success');
    render();
  } catch (error) { toast(error.message, 'error'); }
}

function sandboxReplayPack() {
  try {
    const result = store.purchaseCredits({ packId: 'pack-500', eventId: 'evt_sandbox_pack_demo' });
    toast(result.duplicate ? 'Duplicate webhook ignored; no second credit grant.' : 'Unexpected new grant.', 'info');
    render();
  } catch (error) { toast(error.message, 'error'); }
}

function sandboxStudio() {
  try {
    const result = store.startSandboxSubscription({ planId: 'studio', eventId: 'evt_sandbox_studio_demo' });
    toast(result.duplicate ? 'Duplicate subscription webhook ignored.' : 'Sandbox Studio plan activated; no payment was taken.', 'success');
    render();
  } catch (error) { toast(error.message, 'error'); }
}

function sandboxCancel() {
  try {
    const result = store.cancelSubscription({ eventId: 'evt_sandbox_cancel_demo' });
    toast(result.duplicate ? 'Duplicate cancellation ignored.' : 'Sandbox plan will cancel at period end.', 'info');
    render();
  } catch (error) { toast(error.message, 'error'); }
}

function sandboxMonthly() {
  try {
    const result = store.allocateMonthlyCredits();
    toast(result.allocated ? `Monthly allocation ${result.credits} credits.` : result.reason, result.allocated ? 'success' : 'info');
    render();
  } catch (error) { toast(error.message, 'error'); }
}

function sandboxRefund(job) {
  if (!job) return;
  try {
    store.refundJob(job.id, 'Admin sandbox refund test');
    toast(`Refunded ${job.cost} credits to the ledger.`, 'success');
    render();
  } catch (error) { toast(error.message, 'error'); }
}

/* ------------------------------------------------------------------------- */
/* Settings                                                                  */
/* ------------------------------------------------------------------------- */

function buildSettings() {
  const summary = store.summary();
  return el('div', { class: 'stack' },
    pageHead('TGG 3D FORGE // SETTINGS & HELP', 'Settings / Help', 'Local account, storage, provenance rules and the honest scope of this build. No hosted login, billing provider or external model is configured.', [
      button('Open Creative Universe', { size: 'sm', onClick: () => window.open('./index.html', 'tgg-universe') }),
    ]),
    el('div', { class: 'admin-grid' },
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Local account' })),
        el('div', { class: 'panel-body' },
          el('div', { class: 'kv' },
            kv('User', summary.user.name),
            kv('Identifier', summary.user.id),
            kv('Authentication', 'None — local development account'),
            kv('Plan', summary.plan.name),
            kv('Period', `${shortDate(summary.account.periodStart)} → ${shortDate(summary.account.periodEnd)}`),
            kv('Storage', `${formatBytes(summary.usage.storedBytes)} / ${summary.entitlements.storageMb === Infinity ? 'custom' : `${summary.entitlements.storageMb} MB`}`),
            kv('Asset cap', String(summary.entitlements.assets)),
          ),
          el('p', { class: 'footnote', style: { marginTop: '10px' }, text: 'No password, OAuth, team invitation or hosted account exists in this build. A real multi-user service needs an authentication and authorization layer behind a server.' }),
        ),
      ),
      el('section', { class: 'panel' },
        el('div', { class: 'panel-head' }, el('h2', { text: 'Links' })),
        el('div', { class: 'panel-body' },
          ...DEPARTMENTS.map((department) => el('div', { class: 'provider' },
            el('div', {}, el('strong', { text: department.name }), el('span', { class: 'detail', text: department.role })),
            el('a', { href: department.href, target: '_blank', rel: 'noopener', text: 'Open ↗' }),
          )),
        ),
      ),
    ),
    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', { text: 'Provenance and licensing rules' }), badge('REQUIRED', 'simulated')),
      el('div', { class: 'panel-body' },
        el('p', { class: 'footnote', text: 'Every saved asset records its source, model or tool, format, dimensions, measured polygon counts, textures, licence, commercial-use status, restrictions and revision history. Imported files default to “user-supplied — verify”; the CC0 sample records its public-domain dedication.' }),
        el('p', { class: 'footnote', style: { marginTop: '8px' }, text: 'TGG does not grant a blanket commercial licence for third-party models or user-supplied source assets. Local procedural output is TGG-generated output; its distribution terms remain subject to the platform terms.' }),
      ),
    ),
    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', { text: 'Implemented / simulated / unavailable' })),
      el('div', { class: 'panel-body' },
        el('div', { class: 'list' },
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Local procedural text-to-3D' }), badge('Implemented', 'local')),
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'GLB / glTF import and validated export' }), badge('Implemented', 'local')),
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Node rig / authored Idle-Walk clips' }), badge('Implemented', 'local')),
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Browser NPC patrol / prop collect playtest' }), badge('Implemented', 'local')),
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Credits, jobs, entitlements and ledger' }), badge('Implemented', 'local')),
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Sandbox payment and duplicate webhook tests' }), badge('Simulated', 'simulated')),
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'External AI / multi-view / AI texturing' }), badge('Unavailable', 'unavailable')),
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Real Stripe / PayPal checkout' }), badge('Unavailable', 'unavailable')),
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'Unreal / Unity import' }), badge('Unavailable', 'unavailable')),
          el('div', { class: 'list-row' }, el('span', { class: 'name', text: 'FBX, hosted API, hosted auth' }), badge('Unavailable', 'unavailable')),
        ),
      ),
    ),
    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', { text: 'Help' })),
      el('div', { class: 'panel-body' },
        el('p', { class: 'footnote', text: 'New here? Open 3D Forge, press “Generate asset” (3 credits), inspect the mesh and clips, then switch to Gameplay Forge, stage the patrol and run the playtest. Use Admin → Sandbox to test a purchase, replay the same webhook and refund a succeeded job.' }),
        el('p', { class: 'footnote', style: { marginTop: '8px' }, text: 'The Forge is additive: it does not modify TGG World, the Creative Universe project, Character Studio, Motion Studio or Auto Builder. All existing project data remains owned by those surfaces.' }),
        el('p', { class: 'footnote', style: { marginTop: '8px' }, text: `Forge version ${FORGE_VERSION} · local-first · WebGL + IndexedDB · no external keys.` }),
      ),
    ),
  );
}

/* ------------------------------------------------------------------------- */
/* Local public API and bootstrap                                            */
/* ------------------------------------------------------------------------- */

async function recoverMissingAsset(asset) {
  const provenance = asset.provenance || {};
  if (asset.provider !== 'tgg-local-procedural') return null;
  const templateId = provenance.templateId || asset.template;
  const seed = Number(provenance.seed);
  if (!templateId || !Number.isFinite(seed)) return null;
  const built = generateProceduralAsset({
    templateId,
    prompt: provenance.prompt || asset.name,
    seed,
  });
  const exported = await exportAndValidate(createRestPoseExportRoot(built.root, null), built.clips, {
    format: 'glb',
    name: asset.name,
  });
  return {
    bytes: exported.bytes,
    hash: exported.hash,
    stats: exported.stats,
    validation: exported.validation,
    format: 'glb',
    note: `Rebuilt the deterministic ${templateId} source from seed ${seed} after the IndexedDB bytes were missing. Any WebGL-only edits that were not captured in the recipe are not restored.`,
  };
}

async function bootstrap() {
  root.innerHTML = '<div class="view"><div class="info-box">Checking local asset metadata against IndexedDB…</div></div>';
  let report = null;
  try {
    report = await store.reconcileAssets({ recover: recoverMissingAsset });
  } catch (error) {
    console.warn('Forge asset reconciliation could not run.', error);
  }
  render();
  if (report?.repaired?.length) {
    toast(`Recovered ${report.repaired.length} missing asset${report.repaired.length === 1 ? '' : 's'} from the saved local recipe.`, 'success', 8000);
  }
  if (report?.missing?.length) {
    toast(`${report.missing.length} asset${report.missing.length === 1 ? '' : 's'} lost IndexedDB bytes and could not be rebuilt. Metadata is retained; re-import or remove only that asset.`, 'error', 10000);
  }
}

window.TGGForge = {
  version: FORGE_VERSION,
  store,
  state,
  navigate,
  render,
  reconcile: () => store.reconcileAssets({ recover: recoverMissingAsset }),
  async generate(options = {}) {
    const job = store.createJob({
      type: 'generate',
      prompt: options.prompt || '',
      templateId: options.templateId || 'courier',
      seed: options.seed || 27,
    });
    processQueue();
    return job;
  },
  async batch(prompts = []) {
    const jobs = prompts.map((prompt) => store.createJob({ type: 'generate', prompt, templateId: 'auto', seed: 27 }));
    processQueue();
    return jobs;
  },
  getAssets: () => store.state.assets.slice(),
  getProjects: () => store.state.projects.slice(),
  getSummary: () => store.summary(),
  getLedger: () => store.getLedger(),
  simulate: simulateScenario,
  createScenario,
  exportCurrent: () => exportCurrentAsset({ download: true }),
  importSample: () => importCasualManSample({ reopen: Boolean(store.getAsset('casual-man-cc0')) }),
};

window.addEventListener('popstate', () => {
  state.view = routeFromHash();
  render();
});

bootstrap();
