import * as THREE from 'three';
import { careerHud } from './src/career-save.js';
import { createCity } from './src/city.js';
import { Traffic } from './src/traffic.js';
import { Signals } from './src/signals.js';
import { Rain } from './src/rain.js';
import { canCargoVanOccupyWithTraffic } from './src/airport-cargo-navigation.js';
import { createAirportCargoMissionRuntime } from './src/airport-cargo-mission-runtime.js';
import { AIRPORT_CARGO_INTRO_BEATS, RETURN_TO_CITY_TAGLINE } from './src/cargo-story-intro.js';
import { createReturnToCityStage } from './src/return-to-city-stage.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080d14);
scene.fog = new THREE.FogExp2(0x080d14, 0.0015);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, 1100);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const smallScreen = Math.min(innerWidth, innerHeight) < 620;
const maxPixelRatio = smallScreen ? 1.15 : 1.5;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxPixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
document.getElementById('scene').appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0x819ab4, 0x18212b, 1.5));
const sun = new THREE.DirectionalLight(0xd8e7ff, 2.1);
sun.position.set(-90, 180, 80);
scene.add(sun);

// Reuse the same city, traffic, pedestrians, signals and rain systems as the
// main TGG World route so the airport job begins in a living city, not an empty
// test arena.
const city = createCity();
city.setWetness(0.42);
scene.add(city.group);
const traffic = new Traffic(861307);
const signals = new Signals();
const rain = new Rain(scene, { count: smallScreen ? 160 : 420, seed: 861309 });
scene.add(traffic.group, signals.group);
traffic.update(0, { x: 39, z: 39 }, 0);

const storage = (() => {
  try { return window.localStorage; } catch { return null; }
})();
const runtime = createAirportCargoMissionRuntime({
  scene,
  canOccupy: (x, z) => canCargoVanOccupyWithTraffic(x, z, traffic.positions),
  hq: { x: 39, z: 39 },
  hqRadius: 15,
  storage,
});
const van = runtime.van;
const input = { throttle: false, brake: false, left: false, right: false, handbrake: false };
const objective = document.getElementById('objective');
const stage = document.getElementById('stage');
const status = document.getElementById('status');
const careerStatus = document.getElementById('careerStatus');
const speed = document.getElementById('speed');
const toast = document.getElementById('toast');
const distance = document.getElementById('distance');
const startOverlay = document.getElementById('start');
const completeOverlay = document.getElementById('complete');
const storyIntro = document.getElementById('storyIntro');
const storyBeatTitle = document.getElementById('storyBeatTitle');
const storyBeatDescription = document.getElementById('storyBeatDescription');
const storyStep = document.getElementById('storyStep');
const storyTagline = document.querySelector('.tagline');
const storyNext = document.getElementById('storyNext');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let storyBeatIndex = 0;
let storyTime = 0;
let storyReady = false;
let storyStage = null;
let running = false;
let toastTime = 0;
let worldTime = 0;

const waypoint = new THREE.Group();
const waypointBeamMaterial = new THREE.MeshBasicMaterial({
  color: 0xc7ff00, transparent: true, opacity: 0.18,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const waypointRingMaterial = new THREE.MeshBasicMaterial({
  color: 0xc7ff00, transparent: true, opacity: 0.72,
  blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
});
const waypointBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 3, 34, 16, 1, true), waypointBeamMaterial);
waypointBeam.position.y = 17;
const waypointRing = new THREE.Mesh(new THREE.RingGeometry(5.4, 7.2, 40), waypointRingMaterial);
waypointRing.rotation.x = -Math.PI / 2;
waypointRing.position.y = 0.12;
waypoint.add(waypointBeam, waypointRing);
scene.add(waypoint);

function targetForStage(currentStage) {
  if (currentStage === 'collect-van' || currentStage === 'return-van') return { x: 39, z: 39 };
  if (currentStage === 'load-cargo') return { x: 410, z: -120 };
  if (currentStage === 'deliver-to-airport') return { x: 535, z: -120 };
  return null;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  toastTime = 2.8;
}
function syncHud() {
  const view = runtime.snapshot();
  if (careerStatus) careerStatus.textContent = careerHud(storage).text;
  objective.textContent = view.objective;
  stage.textContent = view.state.stage.toUpperCase().replaceAll('-', ' ');
  const saveLabel = view.saveStatus === 'saved' || view.saveStatus === 'ok'
    ? ' · SAVE OK'
    : view.saveStatus === 'newer'
      ? ' · READ ONLY'
      : view.saveStatus === 'unavailable'
        ? ' · SESSION ONLY'
        : '';
  status.textContent = (view.state.stage === 'complete' ? 'MAYA STORY UNLOCKED' : 'SALT FLATS · FREIGHT ROUTE') + saveLabel;
  const target = targetForStage(view.state.stage);
  waypoint.visible = Boolean(target);
  if (target) waypoint.position.set(target.x, 0, target.z);
}
function setStoryReady(ready) {
  storyReady = ready;
  // Keep the Continue button focused while the new shot starts, so keyboard
  // players can advance every beat without re-tabbing between story buttons.
  storyNext.setAttribute('aria-disabled', String(!ready));
}

function renderStoryBeat() {
  const beat = AIRPORT_CARGO_INTRO_BEATS[storyBeatIndex];
  storyIntro.dataset.beat = String(storyBeatIndex);
  storyBeatTitle.textContent = beat.title;
  storyBeatDescription.textContent = beat.description;
  storyTagline.textContent = RETURN_TO_CITY_TAGLINE;
  storyStep.textContent = `RETURN TO CITY · ${storyBeatIndex + 1} / ${AIRPORT_CARGO_INTRO_BEATS.length}`;
  storyNext.textContent = ['STEP ONTO THE CURB','LOOK DOWN THE STREET','WATCH THE SIDEWALK',
    'MEET TARIQ','VIEW THE CARGO JOB'][storyBeatIndex];
  storyTime = 0;
  setStoryReady(false);
  if (storyStage) {
    const pose = storyStage.apply(camera, storyBeatIndex, storyTime, {reducedMotion:reducedMotion.matches});
    if (pose.ready !== storyReady) setStoryReady(pose.ready);
  }
}

function finishStoryIntro() {
  if (!storyStage) return;
  storyStage.dispose();
  storyStage = null;
  van.group.visible = true;
  document.body.classList.remove('return-to-city');
  storyIntro.classList.add('hidden');
  startOverlay.classList.remove('hidden');
  document.getElementById('begin').focus({preventScroll:true});
}

function advanceStoryIntro() {
  if (!storyStage || !storyReady) return;
  if (storyBeatIndex < AIRPORT_CARGO_INTRO_BEATS.length - 1) {
    storyBeatIndex += 1;
    renderStoryBeat();
  } else {
    finishStoryIntro();
  }
}

function begin() {
  if (runtime.snapshot().state.stage === 'complete') return;
  startOverlay.classList.add('hidden');
  const result = runtime.snapshot().state.stage === 'collect-van'
    ? runtime.collectVan()
    : { changed: false, saveStatus: runtime.snapshot().saveStatus };
  if (result.changed) showToast('Cargo van collected · follow the route to Salt Flats');
  else if (result.saveStatus === 'unavailable') showToast('Session-only progress · device storage is unavailable');
  else if (runtime.snapshot().saveStatus === 'corrupt') showToast('Unreadable cargo save backed up · fresh shift started');
  else showToast('Cargo shift resumed · follow the waypoint');
  running = true;
  syncHud();
}
document.getElementById('begin').addEventListener('click', begin);
storyNext.addEventListener('click', advanceStoryIntro);
document.getElementById('storySkip').addEventListener('click', finishStoryIntro);
for (const button of document.querySelectorAll('[data-control]')) {
  const key = button.dataset.control;
  const on = (event) => { event.preventDefault(); input[key] = true; button.setPointerCapture?.(event.pointerId); };
  const off = (event) => { event.preventDefault(); input[key] = false; };
  button.addEventListener('pointerdown', on);
  button.addEventListener('pointerup', off);
  button.addEventListener('pointercancel', off);
  button.addEventListener('pointerleave', off);
}
addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'w' || key === 'arrowup') input.throttle = true;
  if (key === 's' || key === 'arrowdown') input.brake = true;
  if (key === 'a' || key === 'arrowleft') input.left = true;
  if (key === 'd' || key === 'arrowright') input.right = true;
});
addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'w' || key === 'arrowup') input.throttle = false;
  if (key === 's' || key === 'arrowdown') input.brake = false;
  if (key === 'a' || key === 'arrowleft') input.left = false;
  if (key === 'd' || key === 'arrowright') input.right = false;
});
addEventListener('blur', () => Object.assign(input, { throttle: false, brake: false, left: false, right: false }));
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxPixelRatio));
});

const clock = new THREE.Clock();
const look = new THREE.Vector3();
const desired = new THREE.Vector3();
function frame() {
  requestAnimationFrame(frame);
  const elapsed = clock.getDelta();
  const dt = Math.min(elapsed, 0.05);
  worldTime += dt;
  signals.update(worldTime);
  traffic.update(dt, van.pos, worldTime);
  rain.update(dt, van.pos);
  if (running) {
    van.update(dt, input);
    const target = targetForStage(runtime.snapshot().state.stage);
    if (target) distance.textContent = `${Math.round(Math.hypot(target.x - van.pos.x, target.z - van.pos.z))} M`;
    else distance.textContent = 'ROUTE CLEAR';
    const result = runtime.updateInteraction();
    if (result.changed) {
      showToast(result.objective);
      syncHud();
      if (result.state.stage === 'complete') {
        running = false;
        completeOverlay.classList.remove('hidden');
      }
    }
    speed.textContent = `${Math.round(Math.abs(van.speed) * 3.6)} KM/H`;
  }
  if (storyStage) {
    storyTime += Math.min(elapsed,.16);
    const pose = storyStage.apply(camera, storyBeatIndex, storyTime, {reducedMotion:reducedMotion.matches});
    if (pose.ready !== storyReady) setStoryReady(pose.ready);
    waypoint.visible = false;
  } else {
    const forward = van.forward;
    desired.set(van.pos.x - forward.x * 12, 6.5, van.pos.z - forward.z * 12);
    camera.position.lerp(desired, 1 - Math.exp(-5 * dt));
    look.set(van.pos.x + forward.x * 8, 1.3, van.pos.z + forward.z * 8);
    camera.lookAt(look);
  }
  if (toastTime > 0) {
    toastTime -= dt;
    if (toastTime <= 0) toast.classList.remove('show');
  }
  renderer.render(scene, camera);
}
syncHud();
const initialStage = runtime.snapshot().state.stage;
if (initialStage === 'complete') {
  storyIntro.classList.add('hidden');
  startOverlay.classList.add('hidden');
  completeOverlay.classList.remove('hidden');
} else if (initialStage === 'collect-van') {
  storyStage = createReturnToCityStage();
  scene.add(storyStage.group);
  van.group.visible = false;
  document.body.classList.add('return-to-city');
  startOverlay.classList.add('hidden');
  storyIntro.classList.remove('hidden');
  renderStoryBeat();
} else {
  storyIntro.classList.add('hidden');
  startOverlay.classList.remove('hidden');
}
if (runtime.snapshot().saveStatus === 'newer') {
  showToast('Cargo progress belongs to a newer build · read-only mode');
} else if (runtime.snapshot().saveStatus === 'corrupt') {
  showToast('Unreadable cargo save backed up · fresh shift started');
}
requestAnimationFrame(frame);
