import * as THREE from 'three';
import { awardCareerEvent } from './career-progression.js';
import { careerHud, readSelectedCareer } from './career-save.js';
import { createSeededRandom } from './random.js';
import { Rain } from './rain.js';
import { sampleWorldLighting, worldHourAt } from './world-lighting.js';
import { calculateChaseCameraPose } from './camera-visibility.js';
import { sampleWeather } from './weather-cycle.js';
import { createWorldAtmosphere } from './world-atmosphere.js';
import { sampleLightningFlash } from './world-lightning.js';
import { sampleWorldFogDensity } from './world-fog.js';
import { createCity, HALF } from './city.js';
import { Car } from './car.js';
import { Traffic } from './traffic.js';
import { Signals } from './signals.js';
import { setupMinimap, drawMinimap } from './hud.js';
import { EngineAudio } from './audio.js';
import { createGraphicsStudio } from './graphics/studio.js';
import { detectDevice, resolvePixelRatioCap } from './graphics/quality.js';
import { createCharacter, CHARACTER_PRESETS } from './character.js';
import { loadPlayerProfile } from './player-profile.js';
import { applyAvatarStyle, applyPlayerAvatar, loadPlayerAvatar, savePlayerAvatar } from './player-avatar.js';
import {
  SAVE_KEY,
  BACKUP_KEY,
  defaultProgress,
  parseProgress,
  serializeProgress,
  mergeRunProgress,
  formatTime,
} from './progress.js';
import {
  resolveApiBase,
  createCloudSave,
  mergeProgress,
  saveToProgress,
  localBeatsRemote,
  makeRunId,
  readPendingRun,
  writePendingRun,
  clearPendingRun,
  isRetryable,
  retryDelay,
} from './cloud.js';

const SPAWN = { x: 39, z: 39, heading: Math.PI };

// Access storage once behind a guard. Browsers in private/restricted contexts can
// throw from the localStorage getter itself, before getItem/setItem is reached.
const safeStorage = (() => {
  try { return window.localStorage; } catch { return null; }
})();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060a);
scene.fog = new THREE.FogExp2(0x04060a, 0.0038);

const camera = new THREE.PerspectiveCamera(
  62,
  window.innerWidth / window.innerHeight,
  0.2,
  1400,
);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// Phones throw away pixels here: the scene is fog-heavy, so a 1.75x ratio buys
// nothing visible and costs fill rate.
const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 620;
const maxPixelRatio = smallScreen ? 1.25 : 1.75;
let qualityPixelRatioCap = resolvePixelRatioCap('medium', window.devicePixelRatio || 1, maxPixelRatio);
renderer.setPixelRatio(qualityPixelRatioCap);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
document.getElementById('scene').appendChild(renderer.domElement);

const graphicsStudio = createGraphicsStudio({
  renderer,
  scene,
  camera,
  quality: detectDevice({
    width: window.innerWidth,
    dpr: window.devicePixelRatio || 1,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
    deviceMemory: navigator.deviceMemory || 4,
    mobile: smallScreen || /Android|iPhone|iPad/i.test(navigator.userAgent || ''),
  }),
  storage: safeStorage,
  applyQuality(name) {
    qualityPixelRatioCap = resolvePixelRatioCap(name, window.devicePixelRatio || 1, maxPixelRatio);
    renderer.setPixelRatio(qualityPixelRatioCap);
    renderer.setSize(window.innerWidth, window.innerHeight);
    return { profile: name, pixelRatio: renderer.getPixelRatio() };
  },
});
// Apply the detected tier immediately; otherwise the menu could report one profile
// while the renderer kept its pre-studio pixel ratio until the player changed it.
graphicsStudio.setQuality(graphicsStudio.quality().name);

// Create character (Local protagonist)
let character = null;
(async () => {
  try {
    const playerStorage = safeStorage;
    const profileResult = loadPlayerProfile(playerStorage);
    const playerProfile = profileResult.status === 'ok' ? profileResult.profile : null;
    character = await createCharacter('local');
    const savedAvatar = loadPlayerAvatar(playerStorage);
    if (savedAvatar.status === 'ok') {
      applyPlayerAvatar(character, savedAvatar.appearance);
    } else {
      // The profile's chosen style seeds the first real runtime avatar. It never
      // replaces a previously saved custom face or wardrobe.
      applyAvatarStyle(character, playerProfile?.avatar ?? 'streetwear');
      savePlayerAvatar(playerStorage, character);
    }
    scene.add(character.getGroup());
    // Position character at Studio 808 for character close-up view
    character.getGroup().position.set(195, 0, -117);
    character.getGroup().rotation.y = Math.PI;
    // Expose the same player avatar and identity to the studio/profile UI.
    graphicsStudio.setCharacter?.(character);
    window.__tggCharacterRuntime = { character, graphicsStudio, profile: playerProfile };
    window.dispatchEvent(new Event('tgg:character-ready'));
  } catch (error) {
    console.error('[TGG Character Studio] Local protagonist failed to initialize:', error);
    showToast('Character loading failed. The world is still available; try reloading.');
  }
})();


const hemisphere = new THREE.HemisphereLight(0x33486b, 0x06080b, 1.2);
scene.add(hemisphere);
const moon = new THREE.DirectionalLight(0xa7c2ff, 1.7);
moon.position.set(-140, 240, 110);
scene.add(moon);
const sun = new THREE.DirectionalLight(0xffe0b2, 0.04);
sun.position.set(140, 220, -110);
scene.add(sun);

const nightSky = new THREE.Color(0x04060a);
const twilightSky = new THREE.Color(0x41445c);
const daySky = new THREE.Color(0x91b7d1);
const nightFog = new THREE.Color(0x04060a);
const twilightFog = new THREE.Color(0x32394d);
const dayFog = new THREE.Color(0x9cb6c5);
const nightHemisphere = new THREE.Color(0x33486b);
const twilightHemisphere = new THREE.Color(0x8a7890);
const dayHemisphere = new THREE.Color(0xbad7ed);
const nightGround = new THREE.Color(0x06080b);
const twilightGround = new THREE.Color(0x292b31);
const dayGround = new THREE.Color(0x596b50);
const lightningSky = new THREE.Color(0xc5d9ef);
const lightningFog = new THREE.Color(0xb6c8dc);
const lightningHemisphere = new THREE.Color(0xd4e5f5);

// Stars above the fog: stable across reloads and independent of traffic simulation.
const skyRandom = createSeededRandom(861308);
const starPositions = [];
for (let i = 0; i < 700; i += 1) {
  const radius = 900;
  const theta = skyRandom() * Math.PI * 2;
  const phi = Math.acos(0.15 + skyRandom() * 0.85);
  starPositions.push(
    Math.sin(phi) * Math.cos(theta) * radius,
    Math.cos(phi) * radius,
    Math.sin(phi) * Math.sin(theta) * radius,
  );
}
const starGeometry = new THREE.BufferGeometry();
starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
const starMaterial = new THREE.PointsMaterial({
  color: 0x9fb4cc,
  size: 1.6,
  sizeAttenuation: false,
  transparent: true,
  opacity: 0.75,
  fog: false,
});
scene.add(new THREE.Points(starGeometry, starMaterial));

function applyWorldLighting(hour, lightningFlash = 0) {
  const state = sampleWorldLighting(hour);
  const flash = THREE.MathUtils.clamp(Number(lightningFlash) || 0, 0, 1);
  scene.background.copy(nightSky).lerp(twilightSky, state.twilight).lerp(daySky, state.daylight).lerp(lightningSky, flash * 0.42);
  scene.fog.color.copy(nightFog).lerp(twilightFog, state.twilight).lerp(dayFog, state.daylight).lerp(lightningFog, flash * 0.72);
  hemisphere.color.copy(nightHemisphere).lerp(twilightHemisphere, state.twilight).lerp(dayHemisphere, state.daylight).lerp(lightningHemisphere, flash * 0.62);
  hemisphere.groundColor.copy(nightGround).lerp(twilightGround, state.twilight).lerp(dayGround, state.daylight);
  hemisphere.intensity = state.hemisphereIntensity + flash * 0.9;
  sun.intensity = state.sunIntensity + flash * 1.8;
  moon.intensity = state.moonIntensity + flash * 1.4;
  starMaterial.opacity = state.starOpacity;
  renderer.toneMappingExposure = state.exposure;
  return state;
}

const city = createCity();
scene.add(city.group);
// Light rain and wet asphalt establish the neon-noir night mood without
// changing vehicle physics, traffic logic, or mission timing.
city.setWetness(0.42);
const rain = new Rain(scene, { count: smallScreen ? 220 : 650, seed: 861309 });
rain.setIntensity(smallScreen ? 0.72 : 1);

let weatherAccumulator = 0;
let currentWetness = 0.42;
function updateWeather(dt) {
  weatherAccumulator += dt;
  if (weatherAccumulator < 2) return;
  weatherAccumulator = 0;
  const weather = sampleWeather(elapsed);
  rain.setIntensity(weather.rainIntensity * (smallScreen ? 0.72 : 1));
  if (Math.abs(weather.wetness - currentWetness) >= 0.02) {
    city.setWetness(weather.wetness);
    currentWetness = weather.wetness;
  }
}

function canOccupy(x, z) {
  if (Math.abs(x) > HALF - 10 || Math.abs(z) > HALF - 10) return false;
  for (const block of city.blocks) {
    if (
      Math.abs(x - block.x) < block.half + 1.4 &&
      Math.abs(z - block.z) < block.half + 1.4
    ) {
      return false;
    }
  }
  return true;
}

const car = new Car(canOccupy);
scene.add(car.group);

const traffic = new Traffic();
scene.add(traffic.group);

// Native atmosphere layer: instanced horizon terrain and slow cloud drift.
// The layer is quality-aware and follows the active vehicle without per-object scans.
const atmosphere = createWorldAtmosphere(THREE, scene, { smallScreen });
atmosphere.apply({
  weather: sampleWeather(0).rainIntensity,
  daylight: sampleWorldLighting(worldHourAt(0)).daylight,
  quality: graphicsStudio.quality().name,
});
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) atmosphere.dispose();
});

const signals = new Signals();
scene.add(signals.group);

const stops = [
  {
    name: 'Studio 808',
    pos: new THREE.Vector3(195, 0, -117),
    objective: 'Drive to Studio 808',
    arrival: 'Studio 808 · session logged (DEMO)',
  },
  {
    name: 'The Vault',
    pos: new THREE.Vector3(-117, 0, 195),
    objective: 'Deliver the master to The Vault',
    arrival: 'The Vault · master delivered (DEMO)',
  },
];

const marker = new THREE.Group();
const beamMaterial = new THREE.MeshBasicMaterial({
  color: 0xc7ff00,
  transparent: true,
  opacity: 0.16,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
  toneMapped: false,
});
const beam = new THREE.Mesh(
  new THREE.CylinderGeometry(2.2, 3.6, 72, 18, 1, true),
  beamMaterial,
);
beam.position.y = 36;
const ringMaterial = new THREE.MeshBasicMaterial({
  color: 0xc7ff00,
  transparent: true,
  opacity: 0.55,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
  toneMapped: false,
});
const ring = new THREE.Mesh(new THREE.RingGeometry(7.4, 9.4, 48), ringMaterial);
ring.rotation.x = -Math.PI / 2;
ring.position.y = 0.14;
marker.add(beam, ring);
scene.add(marker);

const audio = new EngineAudio();
const input = { throttle: false, brake: false, left: false, right: false, signalLeft: false, signalRight: false, handbrake: false };

const overlayStart = document.getElementById('start');
const overlayComplete = document.getElementById('complete');
const objectiveText = document.getElementById('objective');
const distanceText = document.getElementById('distance');
const compass = document.getElementById('compass');
const speedText = document.getElementById('speed');
const gearText = document.getElementById('gear');
const toastElement = document.getElementById('toast');
const minimap = setupMinimap(document.getElementById('minimap'));
const timerText = document.getElementById('timer');
const bestText = document.getElementById('bestTime');
const weatherStatusText = document.getElementById('weatherStatus');
const stageProgressText = document.getElementById('stageProgress');
const runSummaryText = document.getElementById('runSummary');
const careerStatusText = document.getElementById('careerStatus');
const startBestText = document.getElementById('startBest');

const state = { stage: 0, complete: false, runTime: 0, best: null, runs: 0, legs: [] };
let running = false;
let elapsed = 0;
let toastTimer = 0;
let lastBump = -10;
let lastImpact = -10;
let legMark = 0;

// Device-local progress only: localStorage on the player's browser, not a
// server-side career. Clearing site data resets it; it never leaves the device.
const progress = defaultProgress();
let progressWritable = true;
let progressStatus = 'empty';

function loadProgress() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(SAVE_KEY);
  } catch {
    progressStatus = 'unavailable';
    progressWritable = false;
    return;
  }
  const parsed = parseProgress(raw);
  Object.assign(progress, parsed.progress);
  progressStatus = parsed.status;
  if (progressStatus === 'corrupt') {
    // Keep the unreadable payload for inspection, then start from a clean slate.
    try {
      window.localStorage.setItem(BACKUP_KEY, raw);
    } catch {
      /* storage full or blocked; the game still boots */
    }
  }
  if (progressStatus === 'newer') progressWritable = false;
}

function mergeLatestSaveBeforeWrite() {
  try {
    const latestRaw = window.localStorage.getItem(SAVE_KEY);
    const latest = parseProgress(latestRaw);
    if (latest.status === 'newer') {
      progressWritable = false;
      progressStatus = 'newer';
      return false;
    }
    if (latest.status === 'corrupt' && latestRaw !== null) {
      try { window.localStorage.setItem(BACKUP_KEY, latestRaw); } catch { /* best-effort recovery */ }
    }
    // Merge append-only journal entries before a run-record write so a second
    // tab cannot erase cargo milestones completed while this tab was open.
    Object.assign(progress, mergeProgress(progress, latest.progress));
    return true;
  } catch {
    return false;
  }
}

function writeProgress() {
  if (!progressWritable) {
    return progressStatus === 'newer'
      ? 'not overwritten · save is from a newer build'
      : 'not saved · storage unavailable';
  }
  if (!mergeLatestSaveBeforeWrite()) {
    return progressStatus === 'newer'
      ? 'not overwritten · save is from a newer build'
      : 'not saved · storage blocked or unreadable';
  }
  try {
    window.localStorage.setItem(SAVE_KEY, serializeProgress(progress));
    return 'saved on this device';
  } catch {
    return 'not saved · storage blocked';
  }
}

loadProgress();
state.best = progress.best;
state.runs = progress.runs;

let lastSaved =
  progressStatus === 'ok' || progressStatus === 'migrated' ? 'local save loaded' : 'no save yet';

// Optional career sync. The app-served build talks to its own origin; the static
// GitHub Pages build has no /api/world, finds nothing, and stays device-local.
const apiBase = resolveApiBase({
  pageOrigin: window.location.origin,
  override: new URLSearchParams(window.location.search).get('api') ?? '',
  meta: document.querySelector('meta[name="tgg-api-base"]')?.getAttribute('content') ?? '',
});
const cloud = createCloudSave({ base: apiBase ?? '' });
let cloudRevision = 0;
const cloudNote = { state: apiBase === null ? 'off' : 'idle' };

function applyCloudSave(save) {
  cloudRevision = save.revision;
  const merged = mergeProgress(progress, saveToProgress(save));
  const changed = merged.best !== progress.best || merged.runs !== progress.runs;
  if (changed) {
    Object.assign(progress, merged);
    state.best = progress.best;
    state.runs = progress.runs;
    if (progressWritable) writeProgress();
    reflectProgress();
  }
  return changed;
}

async function pushCloudSave() {
  const result = await cloud.push(progress, cloudRevision);
  if (result.state === 'ok' && result.save) {
    cloudRevision = result.save.revision;
    cloudNote.state = 'pushed';
    lastSaved = 'saved on this device · career published';
  } else if (result.state === 'conflict' && result.save) {
    const changed = applyCloudSave(result.save);
    cloudNote.state = 'conflict';
    lastSaved = changed
      ? 'career server had a fresher save · reloaded it'
      : 'saved on this device · server save current';
  } else if (result.state === 'signed-out') {
    cloudNote.state = 'signed-out';
    lastSaved = 'saved on this device · sign in on the app to sync';
  } else if (result.state !== 'disabled') {
    cloudNote.state = 'offline';
    lastSaved = 'saved on this device · career server offline';
  }
  reflectProgress();
}

async function loadCloudSave() {
  const result = await cloud.load();
  if (result.state === 'ok') {
    if (result.save) {
      const changed = applyCloudSave(result.save);
      cloudNote.state = changed ? 'merged' : 'current';
      lastSaved = changed ? 'server save merged' : 'server save current';
      // Played offline on this device and beat the server: publish that result.
      if (localBeatsRemote(progress, saveToProgress(result.save))) await pushCloudSave();
    } else {
      cloudNote.state = 'empty';
      if (progress.best !== null || progress.runs > 0) await pushCloudSave();
    }
  } else if (result.state === 'signed-out') {
    cloudNote.state = 'signed-out';
    lastSaved = 'saved on this device · sign in on the app to sync';
  } else if (result.state !== 'disabled') {
    cloudNote.state = 'offline';
    lastSaved = 'saved on this device · career server offline';
  }
  reflectProgress();
}

// One queued run, retried with the same id until the server acknowledges it.
// Without this a lost response means a fresh id on the next attempt, which the
// server legitimately counts as another run.
const runStore = safeStorage;
let retryAttempt = 0;
let retryTimer = null;

function scheduleRunRetry() {
  if (retryTimer || !cloud.enabled) return;
  const wait = retryDelay(retryAttempt);
  retryAttempt += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    flushPendingRun();
  }, wait);
}

async function flushPendingRun() {
  if (!cloud.enabled) return;
  const pending = readPendingRun(runStore);
  if (!pending) return;

  const result = await cloud.submitRun(pending);
  if (result.state === 'ok') {
    clearPendingRun(runStore, pending.runId);
    retryAttempt = 0;
    if (result.save) cloudRevision = Math.max(cloudRevision, result.save.revision);
    cloudNote.state = 'synced';
    lastSaved = result.duplicate
      ? 'saved on this device · run already synced'
      : 'saved on this device · run synced';
  } else if (result.state === 'signed-out') {
    // The run stays queued: signing in later delivers it with the same id.
    cloudNote.state = 'signed-out';
    lastSaved = 'saved on this device · sign in to sync runs';
  } else if (result.state !== 'disabled') {
    const retrying = isRetryable(result.state);
    cloudNote.state = 'offline';
    lastSaved = retrying
      ? 'saved on this device · run queued, will retry'
      : 'saved on this device · sync failed';
    if (retrying) scheduleRunRetry();
  }
  reflectProgress();
}

function syncRunToCloud() {
  if (!cloud.enabled) return;
  if (!readPendingRun(runStore)) {
    writePendingRun(runStore, {
      runId: makeRunId(),
      totalMs: Math.round(state.runTime * 1000),
      legs: state.legs.map((leg) => Math.round(leg * 1000)),
    });
  }
  flushPendingRun();
}

// A phone that lost signal in the tunnel retries as soon as it is back.
window.addEventListener('online', () => {
  retryAttempt = 0;
  flushPendingRun();
});

function reflectProgress() {
  if (careerStatusText) careerStatusText.textContent = careerHud(safeStorage).text;
  bestText.textContent = `Best ${state.best ? formatTime(state.best) : '—'}`;
  stageProgressText.textContent = state.complete
    ? 'Act I complete'
    : `Stage ${state.stage + 1} of ${stops.length}`;
  startBestText.textContent = progressStatus === 'newer'
    ? `Best run ${state.best ? formatTime(state.best) : formatTime(progress.lastRun)} · newer build save (read-only)`
    : state.best
      ? `Best run ${formatTime(state.best)} · ${state.runs} completed`
      : 'No completed run on this device yet';
  const splits = state.legs.map((time, index) => `${index + 1}: ${formatTime(time)}`).join(' · ');
  runSummaryText.textContent = state.complete
    ? `Run ${formatTime(state.runTime)}${splits ? ` (${splits})` : ''} · ${lastSaved}`
    : '';
}

reflectProgress();
loadCloudSave();
// A run queued in an earlier session (closed tab, dead signal) goes out now.
flushPendingRun();

car.reset(SPAWN.x, SPAWN.z, SPAWN.heading);
marker.position.copy(stops[0].pos);

const camPosition = new THREE.Vector3();
const camLook = new THREE.Vector3();
const desiredCamPosition = new THREE.Vector3();
const desiredCamLook = new THREE.Vector3();

const CAMERA_MODES = Object.freeze([
  { id: 'chase', label: 'CHASE' },
  { id: 'close', label: 'CLOSE' },
  { id: 'far', label: 'FAR' },
  { id: 'hood', label: 'HOOD' },
  { id: 'side', label: 'SIDE' },
  { id: 'cockpit', label: 'COCKPIT' },
  { id: 'cinematic', label: 'CINEMA' },
  { id: 'rear', label: 'REAR' },
]);
let cameraModeIndex = 0;
let desiredCameraFov = 62;
const cameraButton = document.getElementById('btnCamera');

function calculateCameraPose() {
  const forward = car.forward;
  const rightX = forward.z;
  const rightZ = -forward.x;
  const mode = CAMERA_MODES[cameraModeIndex].id;
  switch (mode) {
    case 'close':
      desiredCamPosition.set(car.pos.x - forward.x * 7.4, 3.7, car.pos.z - forward.z * 7.4);
      desiredCamLook.set(car.pos.x + forward.x * 8, 1.35, car.pos.z + forward.z * 8);
      desiredCameraFov = 66;
      break;
    case 'far':
      desiredCamPosition.set(car.pos.x - forward.x * 18, 7.4, car.pos.z - forward.z * 18);
      desiredCamLook.set(car.pos.x + forward.x * 15, 1.8, car.pos.z + forward.z * 15);
      desiredCameraFov = 60;
      break;
    case 'hood':
      desiredCamPosition.set(car.pos.x + forward.x * 1.65, 1.05, car.pos.z + forward.z * 1.65);
      desiredCamLook.set(car.pos.x + forward.x * 28, 1.1, car.pos.z + forward.z * 28);
      desiredCameraFov = 74;
      break;
    case 'side':
      desiredCamPosition.set(car.pos.x - forward.x * 3.8 + rightX * 6.2, 3.3, car.pos.z - forward.z * 3.8 + rightZ * 6.2);
      desiredCamLook.set(car.pos.x + forward.x * 4, 1.35, car.pos.z + forward.z * 4);
      desiredCameraFov = 64;
      break;
    case 'cockpit':
      desiredCamPosition.set(car.pos.x - forward.x * 0.35, 1.12, car.pos.z - forward.z * 0.35);
      desiredCamLook.set(car.pos.x + forward.x * 22, 1.2, car.pos.z + forward.z * 22);
      desiredCameraFov = 80;
      break;
    case 'cinematic':
      desiredCamPosition.set(car.pos.x - forward.x * 13 + rightX * 7, 7, car.pos.z - forward.z * 13 + rightZ * 7);
      desiredCamLook.set(car.pos.x + forward.x * 8, 1.1, car.pos.z + forward.z * 8);
      desiredCameraFov = 58;
      break;
    case 'rear':
      desiredCamPosition.set(car.pos.x + forward.x * 8, 4.5, car.pos.z + forward.z * 8);
      desiredCamLook.set(car.pos.x - forward.x * 8, 1.4, car.pos.z - forward.z * 8);
      desiredCameraFov = 66;
      break;
    default: {
      const pose = calculateChaseCameraPose({
        x: car.pos.x,
        z: car.pos.z,
        forwardX: forward.x,
        forwardZ: forward.z,
        speed: car.speed,
        braking: input.brake,
      });
      desiredCamPosition.set(pose.camera.x, pose.camera.y, pose.camera.z);
      desiredCamLook.set(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
      desiredCameraFov = pose.fov;
      break;
    }
  }
}

function updateCameraLabel() {
  const mode = CAMERA_MODES[cameraModeIndex];
  cameraButton.textContent = `CAM · ${mode.label}`;
  cameraButton.setAttribute('aria-label', `Camera view: ${mode.label.toLowerCase()}`);
  cameraButton.title = `Change camera view · ${mode.label}`;
}

function cycleCamera() {
  cameraModeIndex = (cameraModeIndex + 1) % CAMERA_MODES.length;
  updateCameraLabel();
  // updateCamera eases to the new target on the next animation frames.
}

function snapCamera() {
  calculateCameraPose();
  camPosition.copy(desiredCamPosition);
  camLook.copy(desiredCamLook);
  camera.position.copy(camPosition);
  camera.lookAt(camLook);
  camera.fov = desiredCameraFov;
  camera.updateProjectionMatrix();
}

function updateCamera(dt) {
  calculateCameraPose();
  const follow = 1 - Math.exp(-5.5 * dt);
  camPosition.lerp(desiredCamPosition, follow);
  camLook.lerp(desiredCamLook, 1 - Math.exp(-7 * dt));
  camera.position.copy(camPosition);
  camera.lookAt(camLook);
  camera.fov = desiredCameraFov + Math.min(9, Math.abs(car.speed) * 0.24);
  camera.updateProjectionMatrix();
}

function showToast(text) {
  toastElement.textContent = text;
  toastElement.classList.add('show');
  toastTimer = 3.2;
}

function advanceStage() {
  state.stage += 1;
  if (state.stage < stops.length) {
    // Close the leg that just finished so the completion card shows real splits.
    state.legs.push(state.runTime - legMark);
    legMark = state.runTime;
    marker.position.copy(stops[state.stage].pos);
    objectiveText.textContent = stops[state.stage].objective;
    reflectProgress();
    return;
  }
  state.complete = true;
  marker.visible = false;
  running = false;
  state.legs.push(state.runTime - legMark);
  legMark = state.runTime;
  const previousBest = progress.best;
  const merged = mergeRunProgress(progress, state.runTime);
  let careerReward = null;
  if (progressWritable) {
    Object.assign(progress, merged);
    // The run record and career reward share the same verified save write.
    // The milestone ID makes replayed runs idempotent and prevents double XP.
    const careerId = readSelectedCareer(safeStorage);
    if (careerId) {
      const award = awardCareerEvent(progress.career, careerId, 'act1:run-complete');
      if (award.changed) {
        progress.career = award.progression;
        careerReward = award.reward;
      }
    }
    lastSaved = writeProgress();
  } else {
    // A save from a newer build stays authoritative: report, never adopt it.
    lastSaved = writeProgress();
  }
  state.best = progress.best;
  state.runs = progress.runs;
  const isBest =
    progressWritable &&
    progress.best !== null &&
    progress.best === state.runTime &&
    (previousBest === null || state.runTime <= previousBest);
  reflectProgress();
  overlayComplete.classList.remove('hidden');
  showToast(
    (isBest ? `New best run · ${lastSaved}` : `Run logged · ${lastSaved}`)
    + (careerReward ? ` · +${careerReward.xpAwarded} XP` : ''),
  );
  // Local write already happened; the server copy is best-effort and never
  // delays the completion card or the next run.
  syncRunToCloud();
}

function updateMission(dt, time) {
  ring.rotation.z += dt * 0.6;
  beamMaterial.opacity = 0.12 + Math.sin(time * 2.4) * 0.05;
  ringMaterial.opacity = 0.42 + Math.sin(time * 3) * 0.16;

  if (state.complete) return;
  const target = stops[state.stage].pos;
  const distance = Math.hypot(target.x - car.pos.x, target.z - car.pos.z);
  if (distance < 12) {
    showToast(stops[state.stage].arrival);
    advanceStage();
  }
}

function restart() {
  state.stage = 0;
  state.complete = false;
  car.reset(SPAWN.x, SPAWN.z, SPAWN.heading);
  clearTurnSignals();
  marker.position.copy(stops[0].pos);
  marker.visible = true;
  objectiveText.textContent = stops[0].objective;
  overlayComplete.classList.add('hidden');
  overlayStart.classList.add('hidden');
  running = true;
  state.runTime = 0;
  state.legs = [];
  legMark = 0;
  reflectProgress();
  toastTimer = 0;
  toastElement.classList.remove('show');
  snapCamera();
}

function start() {
  audio.start();
  overlayStart.classList.add('hidden');
  running = true;
  state.runTime = 0;
  state.legs = [];
  legMark = 0;
  if (progressStatus === 'corrupt') showToast('Unreadable save kept aside · starting fresh');
  if (progressStatus === 'newer') showToast('Save is from a newer build · read-only');
  const target = stops[0].pos;
  const distance = Math.round(Math.hypot(target.x - car.pos.x, target.z - car.pos.z));
  showToast(`Studio 808 · ${distance} m`);
}

function setTurnSignal(side) {
  const key = side === 'left' ? 'signalLeft' : 'signalRight';
  const other = side === 'left' ? 'signalRight' : 'signalLeft';
  input[key] = !input[key];
  if (input[key]) input[other] = false;
  const leftButton = document.getElementById('btnSignalLeft');
  const rightButton = document.getElementById('btnSignalRight');
  leftButton?.setAttribute('aria-pressed', String(input.signalLeft));
  rightButton?.setAttribute('aria-pressed', String(input.signalRight));
  leftButton?.classList.toggle('active', input.signalLeft);
  rightButton?.classList.toggle('active', input.signalRight);
}

function clearTurnSignals() {
  input.signalLeft = false;
  input.signalRight = false;
  const leftButton = document.getElementById('btnSignalLeft');
  const rightButton = document.getElementById('btnSignalRight');
  leftButton?.setAttribute('aria-pressed', 'false');
  rightButton?.setAttribute('aria-pressed', 'false');
  leftButton?.classList.remove('active');
  rightButton?.classList.remove('active');
}

function bindHold(element, key) {
  const on = (event) => {
    event.preventDefault();
    input[key] = true;
    element.setPointerCapture?.(event.pointerId);
  };
  const off = (event) => {
    event.preventDefault();
    input[key] = false;
  };
  element.addEventListener('pointerdown', on);
  element.addEventListener('pointerup', off);
  element.addEventListener('pointercancel', off);
  element.addEventListener('pointerleave', off);
}

bindHold(document.getElementById('btnGas'), 'throttle');
bindHold(document.getElementById('btnBrake'), 'brake');
bindHold(document.getElementById('btnLeft'), 'left');
bindHold(document.getElementById('btnRight'), 'right');
bindHold(document.getElementById('btnHandbrake'), 'handbrake');
document.getElementById('btnSignalLeft').addEventListener('click', () => setTurnSignal('left'));
document.getElementById('btnSignalRight').addEventListener('click', () => setTurnSignal('right'));

document.getElementById('btnStart').addEventListener('click', start);
document.getElementById('btnAgain').addEventListener('click', restart);
document.getElementById('btnRestart').addEventListener('click', restart);
cameraButton.addEventListener('click', cycleCamera);
updateCameraLabel();

const muteButton = document.getElementById('btnMute');
muteButton.addEventListener('click', () => {
  const muted = audio.toggleMute();
  muteButton.style.color = muted ? '#8d98a6' : '';
});

window.addEventListener('keydown', (event) => {
  const activeElement = document.activeElement;
  const isTextEntry = activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeElement.tagName);
  if (isTextEntry) return;

  const key = event.key.toLowerCase();
  if (!overlayStart.classList.contains('hidden')) {
    if (['enter', ' '].includes(key) && !['BUTTON', 'A'].includes(activeElement?.tagName)) {
      event.preventDefault();
      start();
    }
    return;
  }

  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    event.preventDefault();
  }
  if (key === 'w' || key === 'arrowup') input.throttle = true;
  if (key === 's' || key === 'arrowdown') input.brake = true;
  if (key === 'a' || key === 'arrowleft') input.left = true;
  if (key === 'd' || key === 'arrowright') input.right = true;
  if (key === ' ') input.handbrake = true;
  if (key === 'r') restart();
  if (key === 'm') {
    const muted = audio.toggleMute();
    muteButton.style.color = muted ? '#8d98a6' : '';
  }
  if (key === 'c') cycleCamera();
  if (!event.repeat && key === 'q') setTurnSignal('left');
  if (!event.repeat && key === 'e') setTurnSignal('right');
});

window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'w' || key === 'arrowup') input.throttle = false;
  if (key === 's' || key === 'arrowdown') input.brake = false;
  if (key === 'a' || key === 'arrowleft') input.left = false;
  if (key === 'd' || key === 'arrowright') input.right = false;
  if (key === ' ') input.handbrake = false;
});

window.addEventListener('blur', () => {
  input.throttle = false;
  input.brake = false;
  input.left = false;
  input.right = false;
  input.handbrake = false;
  clearTurnSignals();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  qualityPixelRatioCap = Math.min(qualityPixelRatioCap, window.devicePixelRatio || 1, maxPixelRatio);
  renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), qualityPixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const legSplitText = document.getElementById('legSplit');
let hudAccumulator = 0;
function updateHud(dt, time) {
  hudAccumulator += dt;
  if (hudAccumulator < 0.08) {
    drawMinimap(minimap, car.pos, state.complete ? null : stops[state.stage].pos, time, traffic.positions);
    return;
  }
  hudAccumulator = 0;

  const kmh = Math.round(Math.abs(car.speed) * 3.6);
  speedText.textContent = String(kmh);
  timerText.textContent = formatTime(state.runTime);
  if (weatherStatusText) {
    const weather = sampleWeather(time);
    const label = weather.rainIntensity < 0.05
      ? 'CLEAR'
      : weather.rainIntensity >= 0.9
        ? 'STORM'
        : weather.rainIntensity >= 0.62
          ? 'RAIN'
          : 'DRIZZLE';
    weatherStatusText.textContent = label;
    weatherStatusText.dataset.weather = label.toLowerCase();
  }
  if (legSplitText) {
    // The legs already banked sum to the moment this leg started.
    const legStart = state.legs.reduce((total, leg) => total + leg, 0);
    legSplitText.textContent = state.complete
      ? ''
      : `L${state.stage + 1} ${formatTime(Math.max(0, state.runTime - legStart))}`;
  }
  gearText.textContent = car.speed < -0.4 ? 'R' : kmh === 0 ? 'N' : 'D';

  if (!state.complete) {
    const target = stops[state.stage].pos;
    const dx = target.x - car.pos.x;
    const dz = target.z - car.pos.z;
    distanceText.textContent = `${Math.round(Math.hypot(dx, dz))} m`;
    const relative = Math.atan2(dx, dz) - car.heading;
    compass.style.transform = `rotate(${(-relative * 180) / Math.PI}deg)`;
  } else {
    distanceText.textContent = 'delivered';
    compass.style.transform = 'rotate(0deg)';
  }

  if (toastTimer > 0) {
    toastTimer -= 0.08 * 4;
    if (toastTimer <= 0) toastElement.classList.remove('show');
  }

  drawMinimap(minimap, car.pos, state.complete ? null : stops[state.stage].pos, time, traffic.positions);
}

snapCamera();

const clock = new THREE.Clock();

// A backgrounded tab must not bank run time, hold a key down, or keep the
// engine note sounding. On return the clock delta is thrown away so the coupe
// does not lurch forward by however long the phone was in a pocket.
let paused = typeof document !== 'undefined' && document.hidden;
function releaseInputs() {
  input.throttle = false;
  input.brake = false;
  input.left = false;
  input.right = false;
  input.handbrake = false;
}

document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  if (paused) {
    releaseInputs();
    audio.suspend();
  } else {
    clock.getDelta();
    audio.resume();
  }
});

// Adaptive quality: when frames run slow the scene sheds pixels rather than
// dropping inputs. A stretch of fast frames buys pixels back, but never above
// the screen's own cap, so a transient stall does not leave the game blurry.
let slowFrames = 0;
let fastFrames = 0;
function adaptQuality(dt) {
  if (dt > 1 / 24) {
    slowFrames += 1;
    fastFrames = 0;
  } else if (dt < 1 / 50) {
    fastFrames += 1;
    slowFrames = Math.max(0, slowFrames - 1);
  } else {
    slowFrames = Math.max(0, slowFrames - 1);
    fastFrames = Math.max(0, fastFrames - 1);
  }

  const ratio = renderer.getPixelRatio();
  if (slowFrames > 45 && ratio > 0.8) {
    renderer.setPixelRatio(Math.max(0.8, ratio - 0.25));
    slowFrames = 0;
  } else if (fastFrames > 180 && ratio < qualityPixelRatioCap) {
    renderer.setPixelRatio(Math.min(qualityPixelRatioCap, ratio + 0.15));
    fastFrames = 0;
  }
}

// Dev hook for automated checks only; inert unless the URL ends in #debug.
if (window.location.hash === '#debug') {
  window.__tgg = {
    car,
    traffic,
    signals,
    stops,
    state,
    restart,
    formatTime,
    saveKey: SAVE_KEY,
    renderer,
    scene,
    camera,
    progress,
    progressStatus: () => progressStatus,
    adaptQuality,
    graphicsStudio,
    graphicsReport: () => graphicsStudio.report(),
    graphicsAssets: () => graphicsStudio.manifest(),
    paused: () => paused,
    quality: () => ({ ratio: renderer.getPixelRatio(), max: qualityPixelRatioCap, deviceMax: maxPixelRatio }),
    cloud: () => ({
      ...cloudNote,
      revision: cloudRevision,
      enabled: cloud.enabled,
      base: cloud.base,
    }),
  };
}

function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta();
  const dt = paused ? 0 : Math.min(raw, 0.05);
  elapsed += dt;
  const worldHour = worldHourAt(elapsed);
  const weatherSample = sampleWeather(elapsed);
  const lightningFlash = sampleLightningFlash(elapsed, weatherSample.rainIntensity);
  const lighting = applyWorldLighting(worldHour, lightningFlash);
  scene.fog.density = sampleWorldFogDensity({
    baseDensity: 0.0038,
    rainIntensity: weatherSample.rainIntensity,
    daylight: lighting.daylight,
  });
  city.setLightning(lightningFlash);
  const nightFactor = 1 - lighting.daylight;
  car.setNightFactor(nightFactor);
  traffic.setNightFactor(nightFactor);
  adaptQuality(dt);
  updateWeather(dt);
  rain.update(dt, car.pos);
  atmosphere.apply({
    weather: weatherSample.rainIntensity,
    daylight: lighting.daylight,
    quality: graphicsStudio.quality().name,
  });
  atmosphere.update(elapsed, car.pos);

  const bumped = traffic.update(dt, car.pos, elapsed);
  signals.update(elapsed);  if (bumped && running && elapsed - lastBump > 2.5) {
    lastBump = elapsed;
    car.speed *= -0.18;
    showToast('Traffic · mind the paint');
  }

  if (running) {
    if (!state.complete) state.runTime += dt;
    car.update(dt, input);
    if (car.impact > 9 && elapsed - lastImpact > 2.5) {
      lastImpact = elapsed;
      showToast('Wall · ease off');
    }
    updateCamera(dt);
    updateMission(dt, elapsed);
    audio.update(car.speed, input.throttle);
  }

  updateHud(dt, elapsed);
  graphicsStudio.tick(performance.now());
  renderer.render(scene, camera);
}

requestAnimationFrame(frame);
