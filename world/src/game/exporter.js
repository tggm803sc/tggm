/**
 * Standalone game export. The current world is baked to GLB and inlined into a
 * single HTML file with a compact third-person controller. It runs from any
 * static host (three.js is loaded from a CDN in the exported file).
 */
import * as THREE from 'three';
import { app } from '../core/state.js';
import { view } from '../core/scene.js';
import { buildObjectGLB } from '../assets/io.js';
import { downloadBlob } from '../scan/capture.js';
import { PLAYER_CAPSULE, tagAuthoredAvatar } from './avatar.js';
import { CAMERA_OCCLUSION_SOURCE } from './camera-occlusion.js';
import { buildGameExportManifest, manifestScriptTag } from './export-manifest.js';
import { collectTerrainCollision } from './terrain-collision.js';
import { pickupRadius } from './pickup-config.js';
import { COLLECTIBLE_TYPES, normaliseCollectibleType } from './collectible-types.js';
import { gameCdnManifest } from './cdn.js';
import { DEFAULT_MAX_SLOPE_DEG, SLOPE_LIMIT_SOURCE } from './slope-limits.js';
import { CAPSULE_COLLISION_SOURCE } from './capsule-collision.js';
import { COYOTE_MS, JUMP_BUFFER_MS, MOVEMENT_SOURCE } from './movement.js';
import { gameLightingRig } from './game-lighting.js';
import { STEP_DOWN_SOURCE } from './step-down.js';
import { configuredSpawn } from './spawn-config.js';
import { PICKUP_DISTANCE_SOURCE } from './pickup-distance.js';
import { normaliseGameSettings } from './game-settings.js';
import { gameExportGate } from './export-budget.js';
import { gameQualitySettings } from './game-profile.js';
import { activeCharacterClip, gameAnimationExport } from './animation-export.js';
import {
  collectGameParticles,
  particleExportWarnings,
  GAME_PARTICLE_FORMAT,
  GAME_PARTICLE_VERSION,
  PARTICLE_RUNTIME_SOURCE,
} from './particle-export.js';

/**
 * The exported game is a single HTML file, so the controller's surface probe is
 * embedded as source. Tests evaluate this exact source against real three.js
 * geometry.
 */
export const SURFACE_PROBE_SOURCE = `
function createSurfaceProbe(THREE, root, fallbackY = 0) {
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  const ceiling = (Number.isFinite(bounds.max.y) ? bounds.max.y : fallbackY) + 10;
  const floor = Number.isFinite(fallbackY) ? fallbackY : 0;
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const origin = new THREE.Vector3();
  function hitsAt(x, z) {
    origin.set(x, ceiling, z);
    ray.set(origin, down);
    return ray.intersectObjects(meshes, false);
  }
  function topAt(x, z) {
    const hit = hitsAt(x, z)[0];
    return hit ? hit.point.y : floor;
  }
  function walkableAt(x, z, referenceY, maxStep = 0) {
    const limit = referenceY + Math.max(0, maxStep) + 1e-6;
    let best = -Infinity;
    const hits = hitsAt(x, z);
    for (let i = 0; i < hits.length; i++) {
      const y = hits[i].point.y;
      if (y <= limit && y > best) best = y;
    }
    return Number.isFinite(best) ? best : floor;
  }
  function nearestAt(x, z, referenceY) {
    const hits = hitsAt(x, z);
    let best = null;
    let distance = Infinity;
    for (let i = 0; i < hits.length; i++) {
      const y = hits[i].point.y;
      const d = Math.abs(y - referenceY);
      if (d < distance - 1e-6 || (Math.abs(d - distance) <= 1e-6 && best !== null && y < best)) {
        best = y;
        distance = d;
      }
    }
    return best === null ? floor : best;
  }
  function probe(x, z, referenceY, maxStep) {
    return Number.isFinite(referenceY) ? walkableAt(x, z, referenceY, maxStep) : topAt(x, z);
  }
  function hasSurfaceAt(x, z, referenceY, maxStep = 0) {
    if (!meshes.length) return true;
    const limit = referenceY + Math.max(0, maxStep) + 1e-6;
    const hits = hitsAt(x, z);
    for (let i = 0; i < hits.length; i++) if (hits[i].point.y <= limit) return true;
    return false;
  }
  probe.top = topAt;
  probe.nearest = nearestAt;
  probe.hasSurface = hasSurfaceAt;
  return probe;
}
function collectibleBaseY(authoredY, surfaceY) {
  return Math.max(authoredY, surfaceY + 0.65);
}
function floorAt(surfaceY, x, z, feetY, grounded, stepHeight, airborneStep = 0.02) {
  const floorY = surfaceY(x, z, feetY, grounded ? stepHeight : airborneStep);
  return { floorY, grounded: grounded && feetY - floorY <= airborneStep + 1e-6 };
}
`;

function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Build the game's GLB through the shared exporter so shader fallbacks,
 * validation and warnings match the normal GLB path. Collectibles are hidden
 * because the game controller recreates them from their positions.
 */
export async function buildGameGLB() {
  if (!view.world) return { ok: false, message: 'Open a scene first.', avatarBound: false };
  const hidden = [];
  view.world.traverse((o) => {
    if (o.userData?.gameTag === 'pickup' && o.visible) {
      hidden.push(o);
      o.visible = false;
    }
  });
  // This is the only place the avatar is tagged: animation channels and the
  // runtime player must resolve the same exported node name.
  const tagged = tagAuthoredAvatar(view.world);
  const char = tagged.node?.userData?.characterInstance || null;
  const animation = gameAnimationExport(char, activeCharacterClip(app.clips, app.project?.activeClipId, char));
  const particles = collectGameParticles(view.world);
  const vfxWarnings = particleExportWarnings(particles.systems);
  try {
    const built = await buildObjectGLB({
      objects: view.world,
      animations: animation.clips,
      runtimePoints: particles.points,
    });
    return {
      ...built,
      avatarBound: tagged.ok,
      animation: animation.info,
      particles: particles.systems,
      vfxWarnings,
      warnings: [...(built.warnings || []), ...animation.warnings, ...vfxWarnings],
    };
  } finally {
    tagged.restore();
    hidden.forEach((o) => {
      o.visible = true;
    });
  }
}

function collectPickups() {
  const list = [];
  view.world.traverse((o) => {
    if (o.userData?.gameTag === 'pickup') {
      const p = new THREE.Vector3();
      o.getWorldPosition(p);
      list.push([
        Number(p.x.toFixed(3)),
        Number(p.y.toFixed(3)),
        Number(p.z.toFixed(3)),
        normaliseCollectibleType(o.userData.collectibleType),
      ]);
    }
  });
  return list;
}

/**
 * The game starts where the scene's character is, falling back to the editor
 * camera target. This keeps the exported spawn scene-defined without adding a
 * separate spawn marker UI.
 */
function collectSpawn() {
  const configured = configuredSpawn(app.project?.game);
  if (configured) return configured;
  if (!view.world) return [0, 0, 0];
  view.world.updateMatrixWorld(true);
  const character = app.characters ? [...app.characters.values()][0] : null;
  if (character?.group) {
    const p = new THREE.Vector3();
    character.group.getWorldPosition(p);
    return [Number(p.x.toFixed(3)), Number(p.y.toFixed(3)), Number(p.z.toFixed(3))];
  }
  const target = view.controls?.target;
  return [
    Number((target?.x ?? 0).toFixed(3)),
    Number((target?.y ?? 0).toFixed(3)),
    Number((target?.z ?? 0).toFixed(3)),
  ];
}

/** A true void falls back to the scene's own lowest point, not world zero. */
function collectFallbackY() {
  if (!view.world) return 0;
  const bounds = new THREE.Box3().setFromObject(view.world);
  return bounds.isEmpty() ? 0 : Number(bounds.min.y.toFixed(3));
}

export async function exportGameHTML({ filename = 'tgg-game.html', confirmWarnings = null, offline = false } = {}) {
  const built = await buildGameGLB();
  const gate = gameExportGate(built);
  if (!gate.allowed) throw new Error(gate.blockers[0] || 'The game scene could not be exported.');
  if (gate.warnings.length && typeof confirmWarnings === 'function') {
    const proceed = await confirmWarnings(gate.warnings, gate.budget);
    if (!proceed) {
      return { ok: false, cancelled: true, message: 'Export cancelled.', warnings: gate.warnings, budget: gate.budget };
    }
  }
  let offlineRuntime = '';
  if (offline) {
    const response = await fetch(new URL('game-runtime.js', document.baseURI));
    if (!response.ok) throw new Error('The offline Three runtime is unavailable; run the runtime build first.');
    offlineRuntime = await response.text();
  }
  const base64 = arrayBufferToBase64(built.data);
  const pickups = collectPickups();
  const spawn = collectSpawn();
  const fallbackY = collectFallbackY();
  const gameSettings = normaliseGameSettings(app.project?.game?.settings);
  const env = app.project?.env || {};
  const sceneName = (app.project?.film?.title || app.project?.name || '').replace(/[<>&"]/g, '') || 'TGG Game';
  const character = [...app.characters.values()][0]?.params?.name || 'Explorer';
  const terrainCollision = collectTerrainCollision(view.world);
  const terrainNames = terrainCollision.map((entry) => entry.name);
  const maxSlopeDeg = terrainCollision[0]?.maxSlopeDeg ?? DEFAULT_MAX_SLOPE_DEG;
  const lighting = gameLightingRig(env);
  const radius = pickupRadius(app.project?.game?.pickupRadius);
  const particles = built.particles || [];
  const animation = built.animation || null;
  const manifest = buildGameExportManifest({
    title: sceneName,
    studioVersion: app.version,
    glbBytes: built.data.byteLength,
    pickups,
    spawn,
    fallbackY,
    pickupRadius: radius,
    environment: env,
    character,
    playerTag: PLAYER_CAPSULE.tagName,
    avatarBound: built.avatarBound,
    validation: built.validation,
    warnings: built.warnings,
    terrainCollision,
    lighting,
    cdn: gameCdnManifest({ offline }),
    animation,
    vfx: {
      format: GAME_PARTICLE_FORMAT,
      version: GAME_PARTICLE_VERSION,
      systems: particles.length,
      points: particles.reduce((total, system) => total + (system.count || 0), 0),
      presets: [...new Set(particles.map((system) => system.preset))],
      warnings: built.vfxWarnings || [],
    },
  });
  const html = gameTemplate({
    base64,
    pickups,
    spawn,
    fallbackY,
    pickupRadius: radius,
    env,
    title: sceneName,
    character,
    manifest,
    maxSlopeDeg,
    terrainNames,
    lighting,
    gameSettings,
    offlineRuntime,
    particles,
    animation,
  });
  const blob = new Blob([html], { type: 'text/html' });
  downloadBlob(blob, filename);
  return {
    ok: true,
    filename,
    size: blob.size,
    pickups: pickups.length,
    validation: built.validation,
    warnings: built.warnings,
    budget: gate.budget,
    materialReport: built.materialReport,
    spawn,
    fallbackY,
    avatarBound: built.avatarBound,
    offline: Boolean(offline),
    playerTag: PLAYER_CAPSULE.tagName,
    lighting,
    manifest,
    animation,
    particles: particles.length,
    particleSystems: particles,
  };
}

function gameTemplate({ base64, pickups, spawn, fallbackY, pickupRadius: radius, env, title, character, manifest, maxSlopeDeg, terrainNames, lighting, gameSettings, offlineRuntime = '', particles = [], animation = null }) {
  const bg = env.bottom || '#080a0e';
  const horizon = env.horizon || '#2a3340';
  const ground = env.ground || '#1a1f28';
  const fog = env.fog || '#080a0e';
  const accent = env.rim || '#4fd1c5';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover"/>
<meta name="theme-color" content="${bg}"/>
<title>${title} — TGG Game</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;height:100%;overflow:hidden;overscroll-behavior:none;background:${bg};font-family:system-ui,sans-serif;color:#f4f1e8}
  canvas{display:block;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
  #hud{position:fixed;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;padding:calc(18px + env(safe-area-inset-top)) calc(20px + env(safe-area-inset-right)) calc(18px + env(safe-area-inset-bottom)) calc(20px + env(safe-area-inset-left))}
  .top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
  .brand{font-size:11px;letter-spacing:.26em;text-transform:uppercase;opacity:.65}
  h1{font-size:15px;margin:4px 0 0;letter-spacing:.04em;font-weight:600}
  .stats{display:flex;gap:10px;flex-direction:column;align-items:flex-end}
  .chip{background:rgba(10,14,20,.65);border:1px solid rgba(255,255,255,.14);padding:7px 12px;border-radius:999px;font-variant-numeric:tabular-nums;font-size:13px;backdrop-filter:blur(10px)}
  .chip b{color:${accent}}
  .bottom{display:flex;justify-content:space-between;align-items:flex-end;gap:14px}
  .hint{font-size:12px;opacity:.65;max-width:50ch;line-height:1.5}
  #interact{position:fixed;left:50%;bottom:calc(88px + env(safe-area-inset-bottom));transform:translateX(-50%);padding:5px 11px;border:1px solid rgba(245,181,68,.3);border-radius:999px;background:rgba(8,10,14,.72);color:#f5b544;font-size:10px;letter-spacing:.12em;text-transform:uppercase;display:none}
  #joy{position:relative;width:124px;height:124px;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:rgba(8,10,15,.4);pointer-events:auto;touch-action:none;display:none}
  #diag{position:fixed;left:calc(18px + env(safe-area-inset-left));bottom:calc(84px + env(safe-area-inset-bottom));display:none;margin:0;padding:10px 12px;border-radius:10px;background:rgba(4,8,12,.82);border:1px solid rgba(255,255,255,.16);font:11px/1.5 ui-monospace,monospace;white-space:pre;color:#9ff5dc;pointer-events:none;z-index:4}
  #joy i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.25)}
  #jump{pointer-events:auto;width:70px;height:70px;border-radius:50%;border:1px solid rgba(255,255,255,.2);background:rgba(245,181,68,.18);color:#f5b544;font-weight:700;font-size:12px;letter-spacing:.1em;display:none}
  #win{position:fixed;inset:0;display:none;place-items:center;background:rgba(4,6,10,.72);backdrop-filter:blur(8px);text-align:center;padding:calc(24px + env(safe-area-inset-top)) calc(24px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(24px + env(safe-area-inset-left));z-index:5}
  #win .card{max-width:420px;border:1px solid rgba(255,255,255,.16);background:rgba(12,16,22,.92);padding:30px;border-radius:18px}
  #win h2{margin:0 0 8px;font-size:24px;letter-spacing:.02em}
  #win p{opacity:.7;line-height:1.6;font-size:14px}
  #win button{margin:14px 4px 0;border:0;background:${accent};color:#041014;min-width:44px;min-height:44px;padding:12px 22px;border-radius:10px;font:700 14px/1.2 system-ui,sans-serif;letter-spacing:.04em;cursor:pointer}
  #win button.secondary{background:transparent;border:1px solid rgba(255,255,255,.2);color:#f4f1e8}
  #win .stats-line{margin:12px 0 0;font-size:12px;opacity:.8;font-variant-numeric:tabular-nums}
  #pauseBtn{pointer-events:auto;border:1px solid rgba(255,255,255,.18);background:rgba(10,14,20,.65);color:#f4f1e8;min-width:44px;min-height:44px;padding:10px 14px;border-radius:999px;font:600 12px/1 system-ui,sans-serif;letter-spacing:.12em;cursor:pointer}
  #pause{position:fixed;inset:0;display:none;place-items:center;background:rgba(4,6,10,.66);backdrop-filter:blur(7px);text-align:center;padding:calc(24px + env(safe-area-inset-top)) calc(24px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(24px + env(safe-area-inset-left));z-index:6}
  #pause.show{display:grid}
  #pause .card{max-width:360px;border:1px solid rgba(255,255,255,.16);background:rgba(12,16,22,.94);padding:28px;border-radius:18px}
  #pause h2{margin:0 0 8px;font-size:22px}
  #pause p{opacity:.7;line-height:1.6;font-size:14px}
  #pause button{border:0;background:${accent};color:#041014;min-width:44px;min-height:44px;padding:12px 20px;border-radius:10px;font:700 14px/1.2 system-ui,sans-serif;cursor:pointer}
  #pause .settings{display:grid;gap:10px;margin:16px 0 4px;text-align:left}
  #pause .settings label{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.78}
  #pause .settings input[type=range]{width:130px;accent-color:${accent}}
  #pause .settings input[type=checkbox]{accent-color:${accent}}
  #pause .back-notice{margin:0 0 10px;padding:8px 10px;border:1px solid rgba(245,181,68,.35);border-radius:8px;color:#f5b544;font-size:11px;letter-spacing:.06em;text-transform:uppercase}
  @media (prefers-reduced-motion: reduce){#loading{transition:none}#loading .bar i{animation:none;width:100%}}
  #error{position:fixed;inset:0;display:none;place-items:center;background:rgba(4,6,10,.8);backdrop-filter:blur(8px);text-align:center;padding:calc(24px + env(safe-area-inset-top)) calc(24px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(24px + env(safe-area-inset-left));z-index:11}
  #error.show{display:grid}
  #error .card{max-width:400px;border:1px solid rgba(255,255,255,.16);background:rgba(12,16,22,.96);padding:28px;border-radius:18px}
  #error h2{margin:0 0 8px;font-size:22px}
  #error p{opacity:.72;line-height:1.6;font-size:13px}
  #error button{margin:6px 4px 0;border:1px solid rgba(255,255,255,.18);background:transparent;color:#f4f1e8;min-width:44px;min-height:44px;padding:12px 18px;border-radius:10px;font:700 14px/1.2 system-ui,sans-serif;cursor:pointer}
  #error button:first-of-type{background:${accent};border-color:transparent;color:#041014}
  #win button:focus-visible,#pause button:focus-visible,#error button:focus-visible,#pauseBtn:focus-visible,#jump:focus-visible{outline:3px solid #fff;outline-offset:3px}
  #loading{position:fixed;inset:0;display:grid;place-items:center;background:${bg};z-index:10;transition:opacity .45s ease;padding:calc(24px + env(safe-area-inset-top)) calc(24px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(24px + env(safe-area-inset-left))}
  #loading.done{opacity:0;pointer-events:none}
  #loading .card{width:min(360px,100%);text-align:center}
  #loading h2{margin:10px 0 16px;font-size:18px;font-weight:600;letter-spacing:.02em}
  #loading .bar{height:3px;background:rgba(255,255,255,.12);border-radius:999px;overflow:hidden}
  #loading .bar i{display:block;width:38%;height:100%;background:${accent};border-radius:999px;animation:load 1.1s ease-in-out infinite}
  #loading p{margin:12px 0 0;font-size:12px;opacity:.6}
  @keyframes load{0%{transform:translateX(-110%)}100%{transform:translateX(360%)}}
  @media (pointer:coarse){#joy,#jump{display:block}}
</style>
</head>
<body>
<div id="loading" role="status" aria-live="polite"><div class="card"><div class="brand">TGG Creative Universe</div><h2>Loading ${title}</h2><div class="bar"><i></i></div><p id="loadStatus">Preparing scene…</p></div></div>
<div id="hud">
  <div class="top">
    <div><div class="brand">TGG Creative Universe</div><h1>${title}</h1></div>
    <div class="stats">
      <div class="chip">SCORE <b id="score">0</b></div>
      <div class="chip">BEST <b id="best">0</b></div>
      <div class="chip"><span id="picked">0</span> / <span id="total">${pickups.length}</span> found</div>
      <div class="chip">TIME <b id="time">0:00.0</b></div>
      <button id="pauseBtn">PAUSE</button>
    </div>
  </div>
  <pre id="diag" aria-live="off"></pre>
  <div id="interact"></div>
  <div class="bottom">
    <div class="hint" id="hint">WASD / arrows to move · Shift to run · Space to jump · gamepad supported · drag to orbit · C checkpoint · R restore · H diagnostics. Playing ${character}.</div>
    <div style="display:flex;gap:12px;align-items:center">
      <div id="joy"><i></i></div>
      <button id="jump">JUMP</button>
    </div>
  </div>
</div>
<div id="win"><div class="card"><h2>All signals found</h2><p id="winText">You collected every signal node. The universe is yours.</p><p class="stats-line" id="winStats"></p><div><button onclick="location.reload()">PLAY AGAIN</button><button class="secondary" id="keepExploring">KEEP EXPLORING</button></div></div></div>
<div id="pause" role="dialog" aria-modal="true" aria-label="Game paused"><div class="card"><h2>Paused</h2><p id="backNotice" class="back-notice" hidden>Press Back again to leave the run.</p><p>Take a breath. Your run is waiting.</p><div class="settings"><label>Look speed <input id="lookSensitivity" type="range" min="0.4" max="2" step="0.05"/></label><label>Control hints <input id="showHints" type="checkbox"/></label><label>Sound cues <input id="soundCues" type="checkbox"/></label><label>Reduce motion <input id="reduceMotion" type="checkbox"/></label></div><button id="resumeBtn">RESUME</button></div></div>
<div id="error" role="alertdialog" aria-modal="true" aria-labelledby="errorTitle"><div class="card"><div class="brand">TGG Creative Universe</div><h2 id="errorTitle">Scene could not load</h2><p id="errorText">The embedded scene could not be decoded. Retry, or continue with the fallback world.</p><button id="retryBtn">RETRY</button><button id="continueBtn">CONTINUE ANYWAY</button></div></div>
${manifestScriptTag(manifest)}
${offlineRuntime ? `<script>${offlineRuntime}</script>` : ''}
<script type="module">
${offlineRuntime
  ? `const THREE = globalThis.THREE;\nconst { GLTFLoader } = globalThis;`
  : `const CDN_SOURCES = ${JSON.stringify(gameCdnManifest().sources)};
let THREE;
let GLTFLoader;
for (const source of CDN_SOURCES) {
  try {
    THREE = await import(source.module);
    ({ GLTFLoader } = await import(source.loader));
    break;
  } catch (error) {
    THREE = null;
  }
}
if (!THREE || !GLTFLoader) {
  const error = document.getElementById('error');
  if (error) error.style.display = 'grid';
  const text = document.getElementById('errorText');
  if (text) text.textContent = 'The pinned Three runtime could not be loaded from either CDN. Cache the runtime or connect once, then retry.';
  throw new Error('No pinned Three CDN source is available.');
}`}

const PICKUPS = ${JSON.stringify(pickups)};
const PICKUP_TYPES = ${JSON.stringify(COLLECTIBLE_TYPES)};
const PARTICLES = ${JSON.stringify(particles)};
const ANIMATION_LOOP = ${animation && animation.loop === false ? 'false' : 'true'};
const PICKUP_RADIUS = ${JSON.stringify(radius)};
const SPAWN = ${JSON.stringify(spawn)};
const FALLBACK_Y = ${JSON.stringify(fallbackY)};
const GAME_SETTINGS = ${JSON.stringify(gameSettings)};
const PLAYER_TAG = ${JSON.stringify(PLAYER_CAPSULE.tagName)};
const MAX_SLOPE_DEG = ${maxSlopeDeg};
const JUMP_BUFFER_MS = ${JUMP_BUFFER_MS};
const COYOTE_MS = ${COYOTE_MS};
const PLAYER_RADIUS = ${PLAYER_CAPSULE.radius};
const PLAYER_HEIGHT = ${PLAYER_CAPSULE.length + PLAYER_CAPSULE.radius * 2};
const TERRAIN_NAMES = ${JSON.stringify(terrainNames)};
const b64 = "${base64}";
function toArrayBuffer(b64){
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
  return bytes.buffer;
}
const DESKTOP_QUALITY=${JSON.stringify(gameQualitySettings('desktop'))};
const MOBILE_QUALITY=${JSON.stringify(gameQualitySettings('mobile'))};
const QUALITY=(matchMedia('(pointer:coarse)').matches||innerWidth<760)?MOBILE_QUALITY:DESKTOP_QUALITY;
function showFatal(title,message,{continueAllowed=false}={}){
  const loading=document.getElementById('loading'); if(loading) loading.classList.add('done');
  const titleEl=document.getElementById('errorTitle'); if(titleEl) titleEl.textContent=title;
  const textEl=document.getElementById('errorText'); if(textEl) textEl.textContent=message;
  const cont=document.getElementById('continueBtn'); if(cont) cont.style.display=continueAllowed?'':'none';
  const error=document.getElementById('error'); if(error) error.classList.add('show');
}
const retryBtn=document.getElementById('retryBtn'); if(retryBtn) retryBtn.addEventListener('click',()=>location.reload());
const WEBGL_AVAILABLE=(()=>{ try{ const probe=document.createElement('canvas'); const gl=(globalThis.WebGL2RenderingContext&&probe.getContext('webgl2'))||(globalThis.WebGLRenderingContext&&(probe.getContext('webgl')||probe.getContext('experimental-webgl'))); if(gl){ try{ gl.getExtension('WEBGL_lose_context')?.loseContext(); }catch{} } return !!gl; }catch{ return false; } })();
if(!WEBGL_AVAILABLE){
  showFatal('Graphics not available','This device could not start WebGL. Use a current browser with hardware acceleration, or open the game on a device that supports WebGL.',{continueAllowed:false});
} else {
try {
const renderer = new THREE.WebGLRenderer({antialias:QUALITY.antialias});
renderer.setPixelRatio(Math.min(devicePixelRatio,QUALITY.pixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = QUALITY.shadows;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('${bg}');
scene.fog = new THREE.FogExp2(new THREE.Color('${fog}').getHex(), 0.014);
const camera = new THREE.PerspectiveCamera(55, innerWidth/innerHeight, 0.05, 300);
camera.position.set(5,3.4,6);
const lighting=${JSON.stringify(lighting.lights)};
lighting.forEach((def)=>{
  const color=new THREE.Color(def.color||'#ffffff');
  let light;
  if(def.type==='hemisphere') light=new THREE.HemisphereLight(color,new THREE.Color(def.groundColor||'${ground}'),def.intensity??1);
  else if(def.type==='directional'){light=new THREE.DirectionalLight(color,def.intensity??1);light.castShadow=true;light.shadow.mapSize.set(2048,2048);}
  else light=new THREE.PointLight(color,def.intensity??1,def.distance??0,2);
  if(def.position) light.position.fromArray(def.position);
  scene.add(light);
});
const ground = new THREE.Mesh(new THREE.CircleGeometry(70,96), new THREE.MeshStandardMaterial({color:'${ground}',roughness:.9,metalness:.05}));
ground.rotation.x = -Math.PI/2; ground.receiveShadow = true; ground.position.y = FALLBACK_Y; scene.add(ground);
const grid = new THREE.GridHelper(60, 60, '${horizon}', '${horizon}'); grid.material.transparent=true; grid.material.opacity=.22; grid.position.y = FALLBACK_Y + .002; scene.add(grid);

const avatar = new THREE.Group();
const body = new THREE.Mesh(new THREE.CapsuleGeometry(${PLAYER_CAPSULE.radius},${PLAYER_CAPSULE.length},6,16), new THREE.MeshStandardMaterial({color:'${accent}',emissive:'${accent}',emissiveIntensity:.25,roughness:.35,metalness:.45}));
body.position.y=${PLAYER_CAPSULE.centerY}; body.castShadow=true; avatar.add(body);
const visor = new THREE.Mesh(new THREE.SphereGeometry(.15,16,12), new THREE.MeshStandardMaterial({color:'#fff3c4',emissive:'#f5b544',emissiveIntensity:2.4}));
visor.position.set(0,${PLAYER_CAPSULE.eyeHeight},.3); visor.scale.z=.45; avatar.add(visor);
scene.add(avatar);
avatar.position.set(SPAWN[0], FALLBACK_Y, SPAWN[2]);
const ring = new THREE.Mesh(new THREE.RingGeometry(.4,.52,36), new THREE.MeshBasicMaterial({color:'${accent}',transparent:true,opacity:.5,side:THREE.DoubleSide}));
ring.rotation.x=-Math.PI/2; ring.position.y=.02; avatar.add(ring);

const items = [];
const vfxSystems = [];
PICKUPS.forEach(([x,y,z,type],i)=>{
  const def = PICKUP_TYPES[type] || PICKUP_TYPES.signal;
  const g = new THREE.Group();
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.32,0), new THREE.MeshStandardMaterial({color:def.color,emissive:def.color,emissiveIntensity:1.4,roughness:.2,metalness:.3}));
  crystal.scale.y=1.8; crystal.castShadow=true; g.add(crystal);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(.52,.02,8,40), new THREE.MeshBasicMaterial({color:'#f5b544',transparent:true,opacity:.65}));
  halo.rotation.x=Math.PI/2; halo.position.y=-.1; g.add(halo);
  g.userData.baseY = Math.max(y, .4);
  g.userData.score = def.score;
  g.position.set(x, g.userData.baseY, z);
  g.userData.spin = .6 + i*.13;
  scene.add(g); items.push(g);
});

${SURFACE_PROBE_SOURCE}
${SLOPE_LIMIT_SOURCE}
${CAPSULE_COLLISION_SOURCE}
${MOVEMENT_SOURCE}
${STEP_DOWN_SOURCE}
${PICKUP_DISTANCE_SOURCE}
${CAMERA_OCCLUSION_SOURCE}
${PARTICLE_RUNTIME_SOURCE}
const STEP_HEIGHT=.6;
let score=0, collected=0, won=false, paused=false, contextLost=false, vy=0, grounded=true, yaw=0, dragging=false, px=0, py=0, respawns=0;
let jumpQueuedAt=-1e9, leftGroundAt=-1e9, elapsed=0, checkpoint=null;
let lookSensitivity=GAME_SETTINGS.lookSensitivity, showHints=GAME_SETTINGS.showHints, soundCues=GAME_SETTINGS.sound, vfxTime=0;
const REDUCE_KEY='tggcu:game:reduce-motion:'+${JSON.stringify(title)};
let reduceMotion=(()=>{ try{ const saved=localStorage.getItem(REDUCE_KEY); if(saved==='1') return true; if(saved==='0') return false; }catch{} return matchMedia('(prefers-reduced-motion: reduce)').matches; })();
const BEST_KEY='tggcu:game:best:'+${JSON.stringify(title)};
let best=0;
try{ best=Math.max(0,Number(localStorage.getItem(BEST_KEY))||0); }catch{}
let surfaceY=()=>FALLBACK_Y;
const sceneMeshes=[];
let obstacles=[];
function cameraTarget(){
  return avatar.position.clone().add(new THREE.Vector3(0,${PLAYER_CAPSULE.eyeHeight},0));
}
function cameraDesired(target){
  const desired=new THREE.Vector3(target.x+Math.sin(yaw)*4.4,target.y+1.9,target.z+Math.cos(yaw)*4.4);
  desired.y=Math.max(desired.y,surfaceY(desired.x,desired.z)+.8);
  return occludeCamera(THREE, sceneMeshes, target, desired);
}
const keys=new Set();
let padJump=false;
function readPad(){
  try{
    const pad=navigator.getGamepads?.()[0];
    if(!pad) return null;
    const press=i=>!!(pad.buttons?.[i]?.pressed||Number(pad.buttons?.[i]?.value)>.5);
    let x=Number(pad.axes?.[0])||0, z=Number(pad.axes?.[1])||0;
    const len=Math.hypot(x,z);
    if(len<=.18){x=0;z=0;} else {const scale=Math.min(1,len)/len;x*=scale;z*=scale;}
    return {x,z,run:len>=.8||press(1)||press(7)||press(10),jump:press(0)||press(3)};
  }catch{ return null; }
}
function joystickVector(){
  const len=Math.hypot(joyVec.x,joyVec.y);
  if(len<=.12) return {x:0,z:0,run:false};
  const scale=Math.min(1,len)/len;
  return {x:joyVec.x*scale,z:joyVec.y*scale,run:len>=.86};
}
let diagOn=false, fps=0;
const diagEl=document.getElementById('diag');
const interactEl=document.getElementById('interact');
const hintEl=document.getElementById('hint');
const timeEl=document.getElementById('time');
const winStats=document.getElementById('winStats');
const lookInput=document.getElementById('lookSensitivity');
const hintsInput=document.getElementById('showHints');
const soundInput=document.getElementById('soundCues');
const motionInput=document.getElementById('reduceMotion');
const bestEl=document.getElementById('best');
bestEl.textContent=String(best);
lookInput.value=String(lookSensitivity);
hintsInput.checked=showHints;
soundInput.checked=soundCues;
motionInput.checked=reduceMotion;
hintEl.hidden=!showHints;
lookInput.addEventListener('input',()=>{ lookSensitivity=Number(lookInput.value)||1; });
hintsInput.addEventListener('change',()=>{ showHints=hintsInput.checked; hintEl.hidden=!showHints; });
soundInput.addEventListener('change',()=>{ soundCues=soundInput.checked; });
motionInput.addEventListener('change',()=>{ reduceMotion=motionInput.checked; try{ localStorage.setItem(REDUCE_KEY,reduceMotion?'1':'0'); }catch{} });
let audioContext=null;
function cue(name){
  if(!soundCues) return;
  const plan=name==='jump'?[260,420,.09,.035,'square']:name==='pickup'?[620,940,.12,.045,'triangle']:[520,1040,.42,.05,'sine'];
  try{
    audioContext ||= new (window.AudioContext||window.webkitAudioContext)();
    if(audioContext.state==='suspended'){ const resumed=audioContext.resume?.(); resumed?.catch?.(()=>{}); }
    const start=audioContext.currentTime||0, osc=audioContext.createOscillator(), gain=audioContext.createGain();
    osc.type=plan[4]; osc.frequency.setValueAtTime(plan[0],start); osc.frequency.linearRampToValueAtTime(plan[1],start+plan[2]);
    gain.gain.setValueAtTime(plan[3],start); gain.gain.exponentialRampToValueAtTime(.0001,start+plan[2]);
    osc.connect(gain); gain.connect(audioContext.destination); osc.start(start); osc.stop(start+plan[2]);
  }catch{}
}
function recordBest(){
  if(score<=best) return;
  best=score; bestEl.textContent=String(best);
  try{ localStorage.setItem(BEST_KEY,String(best)); }catch{}
}
addEventListener('beforeunload',recordBest);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) recordBest(); });
document.getElementById('keepExploring').addEventListener('click',()=>{ document.getElementById('win').style.display='none'; });
function formatTime(seconds){
  return Math.floor(seconds/60)+':'+(seconds%60).toFixed(1).padStart(4,'0');
}
function showWin(){
  recordBest();
  winStats.textContent=score+' points · '+collected+' / '+items.length+' signals · '+formatTime(elapsed)+' · best '+best;
  document.getElementById('win').style.display='grid';
}
const pauseEl=document.getElementById('pause');
const pauseBtn=document.getElementById('pauseBtn');
const loadingEl=document.getElementById('loading');
const loadStatus=document.getElementById('loadStatus');
const errorEl=document.getElementById('error');
const errorText=document.getElementById('errorText');
let backPaused=false;
function armBackHistory(){ try{ history.pushState({tggRun:true},''); }catch{} }
function showBackNotice(show){ const el=document.getElementById('backNotice'); if(el) el.hidden=!show; }
function setPaused(next){
  const wasBackPaused=backPaused;
  paused=!!next;
  pauseEl.classList.toggle('show',paused);
  pauseBtn.textContent=paused?'RESUME':'PAUSE';
  keys.clear();
  if(paused){ jumpQueuedAt=-1e9; }
  else { clock.getDelta(); if(wasBackPaused){ backPaused=false; showBackNotice(false); armBackHistory(); } }
}
armBackHistory();
addEventListener('popstate',()=>{
  if(backPaused) return;
  backPaused=true;
  setPaused(true);
  showBackNotice(true);
});
renderer.domElement.addEventListener('webglcontextlost',(event)=>{
  event.preventDefault();
  contextLost=true;
  paused=true;
  keys.clear(); dragging=false; joyVec={x:0,y:0};
  showFatal('Graphics context lost','The browser lost the WebGL context. Reload the game to continue. Your run is paused.',{continueAllowed:false});
},false);
renderer.domElement.addEventListener('webglcontextrestored',()=>{
  const text=document.getElementById('errorText'); if(text) text.textContent='Graphics restored. Reloading the game…';
  location.reload();
},false);
pauseBtn.addEventListener('pointerdown',e=>e.stopPropagation());
pauseBtn.addEventListener('click',e=>{e.stopPropagation();setPaused(!paused);});
document.getElementById('resumeBtn').addEventListener('click',()=>setPaused(false));
document.getElementById('continueBtn').addEventListener('click',()=>{ errorEl.classList.remove('show'); animate(); });
function saveCheckpoint(){
  if(paused) return;
  checkpoint={position:avatar.position.toArray(),score,collected,time:elapsed,won,visible:items.map(g=>g.visible)};
}
function restoreCheckpoint(){
  if(paused||!checkpoint) return;
  avatar.position.fromArray(checkpoint.position);
  score=checkpoint.score; collected=checkpoint.collected; elapsed=checkpoint.time; won=checkpoint.won;
  vy=0; grounded=true;
  scoreEl.textContent=String(score); pickedEl.textContent=String(collected);
  timeEl.textContent=formatTime(elapsed);
  items.forEach((g,i)=>{ if(i<checkpoint.visible.length) g.visible=checkpoint.visible[i]; });
  if(won) showWin(); else document.getElementById('win').style.display='none';
}
addEventListener('keydown',e=>{
  if(e.code==='Escape'||e.code==='KeyP'){ e.preventDefault(); setPaused(!paused); return; }
  if(e.code==='KeyH'){ diagOn=!diagOn; diagEl.style.display=diagOn?'block':'none'; return; }
  if(paused) return;
  if(e.code==='KeyC'){ saveCheckpoint(); return; }
  if(e.code==='KeyR'){ restoreCheckpoint(); return; }
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  if(e.code==='Space'){ jumpQueuedAt=performance.now(); return; }
  keys.add(e.code);
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('pointerdown',e=>{
  if(e.target!==renderer.domElement) return;
  dragging=true; px=e.clientX; py=e.clientY;
  try{ renderer.domElement.setPointerCapture(e.pointerId); }catch{}
});
addEventListener('pointerup',()=>{dragging=false;});
addEventListener('pointercancel',()=>{dragging=false;});
addEventListener('pointermove',e=>{
  if(!dragging) return;
  yaw -= (e.clientX-px)*.006*lookSensitivity;
  px=e.clientX; py=e.clientY;
});
const joy = document.getElementById('joy');
const knob = joy.querySelector('i');
let joyVec={x:0,y:0};
function joyMove(e){
  const r=joy.getBoundingClientRect();
  const t=e.touches?e.touches[0]:e;
  let x=(t.clientX-r.left-r.width/2)/(r.width/2), y=(t.clientY-r.top-r.height/2)/(r.height/2);
  const l=Math.hypot(x,y); if(l>1){x/=l;y/=l;}
  joyVec={x,y}; knob.style.transform='translate('+(x*30)+'px,'+(y*30)+'px)';
}
joy.addEventListener('pointerdown',e=>{joy.setPointerCapture(e.pointerId);joyMove(e);});
joy.addEventListener('pointermove',e=>{if(e.buttons)joyMove(e);});
joy.addEventListener('pointerup',()=>{joyVec={x:0,y:0};knob.style.transform='';});
document.getElementById('jump').addEventListener('click',()=>{ jumpQueuedAt=performance.now(); });
const scoreEl=document.getElementById('score'), pickedEl=document.getElementById('picked');
document.getElementById('total').textContent = String(items.length);

const clock=new THREE.Clock();
let mixer=null, boundAvatar=null, animationLabel='none';
if(location.search.indexOf('tggDebug')>=0){
  globalThis.__TGG_GAME__={scene,renderer,avatar,items,vfxSystems,get mixer(){return mixer;},get score(){return score;},get collected(){return collected;}};
}
function animate(){
  if(contextLost) return;
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.05);
  if(paused){ renderer.render(scene,camera); return; }
  elapsed+=dt; timeEl.textContent=formatTime(elapsed);
  if(mixer) mixer.update(dt);
  vfxTime+=dt*(reduceMotion?0.25:1);
  vfxSystems.forEach((system)=>{ system.material.uniforms.uTime.value=vfxTime; });
  const t=performance.now()/1000;
  const stick=joystickVector(), pad=readPad();
  let ix=stick.x, iz=stick.z;
  if(pad){ix+=pad.x;iz+=pad.z;if(pad.jump&&!padJump)jumpQueuedAt=performance.now();}
  padJump=!!pad?.jump;
  if(keys.has('KeyW')||keys.has('ArrowUp')) iz-=1;
  if(keys.has('KeyS')||keys.has('ArrowDown')) iz+=1;
  if(keys.has('KeyA')||keys.has('ArrowLeft')) ix-=1;
  if(keys.has('KeyD')||keys.has('ArrowRight')) ix+=1;
  const len=Math.hypot(ix,iz); if(len>1){ix/=len;iz/=len;}
  const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  const move=new THREE.Vector3().addScaledVector(forward,-iz).addScaledVector(right,ix);
  const moving=move.lengthSq()>.001;
  if(moving){
    move.normalize();
    const beforeX=avatar.position.x, beforeZ=avatar.position.z;
    const speed=(keys.has('ShiftLeft')||pad?.run?5:2.8)*dt;
    const next=resolveCapsuleMove(obstacles, {x:avatar.position.x,z:avatar.position.z}, {x:avatar.position.x+move.x*speed,z:avatar.position.z+move.z*speed}, avatar.position.y, PLAYER_RADIUS, PLAYER_HEIGHT);
    avatar.position.x=next.x; avatar.position.z=next.z;
    const floorStep=grounded?STEP_HEIGHT:0.02;
    const hasFloor=!surfaceY.hasSurface || surfaceY.hasSurface(avatar.position.x,avatar.position.z,avatar.position.y,floorStep);
    if(grounded && hasFloor && !withinSlopeLimit(slopeDegreesAt(surfaceY, avatar.position.x, avatar.position.z, avatar.position.y, STEP_HEIGHT), MAX_SLOPE_DEG)){
      avatar.position.x=beforeX; avatar.position.z=beforeZ;
    }
    const target=Math.atan2(move.x,move.z);
    let d=target-avatar.rotation.y; while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2;
    avatar.rotation.y+=d*Math.min(1,dt*12);
  }
  const wasGrounded=grounded;
  const floorStep=grounded?STEP_HEIGHT:0.02;
  const hasFloor=!surfaceY.hasSurface || surfaceY.hasSurface(avatar.position.x,avatar.position.z,avatar.position.y,floorStep);
  const step=hasFloor?floorAt(surfaceY,avatar.position.x,avatar.position.z,avatar.position.y,grounded,STEP_HEIGHT):{floorY:-Infinity,grounded:false};
  grounded=step.grounded;
  const nowMs=performance.now();
  if(wasGrounded && !grounded) leftGroundAt=nowMs;
  const stepDown=stepDownTarget(wasGrounded,vy,avatar.position.y,step.floorY,STEP_HEIGHT);
  vy-=13*dt; avatar.position.y+=vy*dt;
  if(avatar.position.y<=step.floorY){avatar.position.y=step.floorY;vy=0;grounded=true;}
  if(stepDown!==null){vy=0;grounded=true;avatar.position.y=stepDownY(avatar.position.y,stepDown,dt);}
  if(shouldJump(grounded, jumpQueuedAt, leftGroundAt, nowMs)){
    vy=4.8; grounded=false; jumpQueuedAt=-1e9; leftGroundAt=-1e9; cue('jump');
  }
  if(avatar.position.y < SPAWN[1]-25){
    respawns++;
    avatar.position.set(SPAWN[0],surfaceY.nearest(SPAWN[0],SPAWN[2],SPAWN[1]),SPAWN[2]);
    vy=0; grounded=true;
  }
  if(!reduceMotion) ring.rotation.z+=dt*.5;
  items.forEach((g,i)=>{
    if(!g.visible) return;
    if(reduceMotion){ g.position.y=g.userData.baseY; }
    else { g.rotation.y += dt*(.6+i*.05); g.position.y = g.userData.baseY + Math.sin(t*1.6+i)*0.12; }
    if(pickupDistance(g.position,avatar.position)<PICKUP_RADIUS){
      g.visible=false; collected++; score+=g.userData.score||100; scoreEl.textContent=String(score); pickedEl.textContent=String(collected);
      cue('pickup'); recordBest();
      if(collected>=items.length && !won){
        won=true; score+=500; scoreEl.textContent=String(score); cue('win');
        showWin();
      }
    }
  });
  let prompt='', promptDistance=PICKUP_RADIUS*2;
  items.forEach(g=>{
    if(!g.visible) return;
    const d=pickupDistance(g.position,avatar.position);
    if(d<=promptDistance){promptDistance=d;prompt='Signal node · '+d.toFixed(1)+' m';}
  });
  interactEl.textContent=prompt;
  interactEl.style.display=prompt?'block':'none';
  fps=fps?fps*.9+(1/Math.max(dt,.001))*.1:1/Math.max(dt,.001);
  if(diagOn){
    diagEl.textContent=[
      'fps       '+fps.toFixed(0),
      'triangles '+renderer.info.render.triangles,
      'animation '+animationLabel,
      'vfx       '+vfxSystems.length+' system(s)',
      'position  '+avatar.position.x.toFixed(2)+', '+avatar.position.y.toFixed(2)+', '+avatar.position.z.toFixed(2),
      'grounded  '+String(grounded),
      'respawns  '+respawns,
      'pickups   '+collected+' / '+items.length,
      'radius    '+PICKUP_RADIUS.toFixed(2)+' m',
    ].join(String.fromCharCode(10));
  }
  const target=cameraTarget();
  const desired=cameraDesired(target);
  camera.position.lerp(desired,Math.min(1,dt*8));
  camera.lookAt(target);
  renderer.render(scene,camera);
}

let sceneFailed=false;
let loadWatchdog=null;
function failSceneLoad(err){
  if(sceneFailed) return;
  sceneFailed=true;
  if(loadWatchdog) clearTimeout(loadWatchdog);
  console.error('TGG scene load failed', err);
  showFatal('Scene could not load',(err&&err.message)?('The embedded scene could not be decoded: '+err.message):'The embedded scene could not be decoded. Retry, or continue with the fallback world.',{continueAllowed:true});
}
loadWatchdog=setTimeout(()=>failSceneLoad(new Error('The scene did not finish loading.')),15000);
try {
new GLTFLoader().parse(toArrayBuffer(b64), '', (gltf)=>{
  if(sceneFailed) return;
  if(loadWatchdog) clearTimeout(loadWatchdog);
  gltf.scene.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
  gltf.scene.updateMatrixWorld(true);
  const authored=gltf.scene.getObjectByName(PLAYER_TAG);
  if(authored){
    authored.parent&&authored.parent.remove(authored);
    authored.position.set(0,0,0); authored.quaternion.set(0,0,0,1); authored.scale.set(1,1,1);
    authored.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
    avatar.add(authored);
    body.visible=false; visor.visible=false;
    avatar.userData.bound=PLAYER_TAG;
    boundAvatar=authored;
  }
  gltf.scene.traverse(o=>{ if(o.isMesh && !o.isSkinnedMesh && !o.userData.helper) sceneMeshes.push(o); });
  obstacles = capsuleBoxes(THREE, sceneMeshes.filter(m=>!TERRAIN_NAMES.includes(m.name)), STEP_HEIGHT);
  scene.add(gltf.scene);
  PARTICLES.forEach((def)=>{
    try { const system=createGameParticleSystem(THREE,def); scene.add(system); vfxSystems.push(system); }
    catch(error){ console.warn('TGG particle system could not be recreated', def && def.name, error); }
  });
  if(gltf.animations && gltf.animations.length){
    try {
      mixer=new THREE.AnimationMixer(boundAvatar || gltf.scene);
      const action=mixer.clipAction(gltf.animations[0]);
      action.setLoop(ANIMATION_LOOP?THREE.LoopRepeat:THREE.LoopOnce, ANIMATION_LOOP?Infinity:1);
      action.clampWhenFinished=!ANIMATION_LOOP;
      action.play();
      animationLabel=(gltf.animations[0].name||'Clip')+' '+Number(gltf.animations[0].duration||0).toFixed(2)+'s';
    } catch(error) {
      mixer=null;
      console.warn('TGG character animation could not start', error);
    }
  }
  surfaceY=createSurfaceProbe(THREE, gltf.scene, FALLBACK_Y);
  items.forEach(g=>{ g.userData.baseY=collectibleBaseY(g.userData.baseY,surfaceY.top(g.position.x,g.position.z)); });
  avatar.position.set(SPAWN[0],surfaceY.nearest(SPAWN[0],SPAWN[2],SPAWN[1]),SPAWN[2]);
  const target=cameraTarget();
  camera.position.copy(cameraDesired(target));
  camera.lookAt(target);
  loadStatus.textContent='Ready';
  loadingEl.classList.add('done');
  setTimeout(()=>loadingEl.remove(),600);
  animate();
}, failSceneLoad);
} catch(err) {
  failSceneLoad(err);
}
addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});
} catch(error) {
  console.error('TGG game start failed', error);
  showFatal('Graphics not available','The game could not start its 3D renderer. Use a current browser with hardware acceleration, or try another device.',{continueAllowed:false});
}
}
</script>
</body>
</html>`;
}
