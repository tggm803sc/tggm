import { createExperience } from './scene.js';
import { qualityFor } from './world.js';

const canvas = document.getElementById('scene');
const hud = {
  title: document.getElementById('hud-title'),
  time: document.getElementById('hud-time'),
  weather: document.getElementById('hud-weather'),
  event: document.getElementById('hud-event'),
  objective: document.getElementById('hud-objective'),
  fps: document.getElementById('hud-fps'),
  quality: document.getElementById('hud-quality'),
  coords: document.getElementById('hud-coords'),
  prompt: document.getElementById('interact-prompt'),
  toast: document.getElementById('toast'),
  start: document.getElementById('start-screen'),
  startButton: document.getElementById('start-button'),
  sound: document.getElementById('sound-button'),
  speed: document.getElementById('speed-button'),
  qualityButton: document.getElementById('quality-button'),
  camera: document.getElementById('camera-button'),
  soundState: document.getElementById('sound-state'),
};

const params = new URLSearchParams(location.search);
const quality = params.get('quality') || window.__TGG_QUALITY__ || 'balanced';
const speed = Number(params.get('speed') || (quality === 'immersive' ? 2 : 1));
const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7cf6c9';

let toastTimer = 0;
let audio = null;
let soundOn = false;

function showToast(message, seconds = 3) {
  hud.toast.textContent = message;
  hud.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hud.toast.classList.remove('show'), seconds * 1000);
}

function fmtTime(time) {
  const hour = Math.floor(time);
  const minute = Math.floor((time - hour) * 60);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function showWebglFallback() {
  document.body.classList.add('webgl-unavailable');
  window.__TGG_FALLBACK__ = 'webgl';
  const start = document.getElementById('start-screen');
  start.classList.remove('hidden');
  start.innerHTML = `
    <div class="start-card">
      <span class="eyebrow">RENDERER BLOCKED</span>
      <h1>WebGL unavailable</h1>
      <p>This browser or device cannot create a WebGL context. The project is intact, but the real-time 3D/4D view needs hardware-accelerated WebGL.</p>
      <div class="start-features">
        <span>ENABLE HARDWARE ACCELERATION</span>
        <span>TRY ANOTHER BROWSER</span>
        <span>2D FALLBACK SAFE</span>
      </div>
      <button id="retry-webgl" type="button">TRY AGAIN</button>
      <small>No fake scene is shown. The builder records this as a blocked 3D check.</small>
    </div>`;
  document.getElementById('retry-webgl')?.addEventListener('click', () => location.reload());
}

const webglContext = (() => {
  try {
    return canvas.getContext('webgl2') || canvas.getContext('webgl');
  } catch {
    return null;
  }
})();

if (!webglContext) {
  showWebglFallback();
} else {
const experience = createExperience(canvas, {
  quality,
  seed: Number(params.get('seed') || 7),
  accent,
  onState: (state) => {
    hud.time.textContent = `DAY ${state.day} · ${fmtTime(state.time)}`;
    hud.weather.textContent = state.weather.toUpperCase();
    hud.event.textContent = state.event.label;
    hud.objective.textContent = state.objective;
    hud.fps.textContent = `${state.fps} FPS`;
    hud.quality.textContent = state.quality.toUpperCase();
    hud.coords.textContent = `${state.position.x}, ${state.position.z}`;
    hud.prompt.classList.toggle('show', Boolean(state.near));
    if (state.completed) hud.prompt.textContent = 'City listening · E to pulse';
    else if (state.near) hud.prompt.textContent = 'E · change the signal';
    if (audio) updateAudioListener(state);
  },
});

experience.setTimeSpeed(speed);

/* ---------------------------------------------------------------- audio --- */
function createAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = 0.055;
  master.connect(ctx.destination);
  const notes = [110, 164.81, 220, 329.63];
  const sources = notes.map((frequency, index) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = index % 2 ? 'sine' : 'triangle';
    oscillator.frequency.value = frequency;
    gain.gain.value = 0.12 / (index + 1);
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 4;
    panner.maxDistance = 40;
    const angle = (index / notes.length) * Math.PI * 2;
    panner.positionX.value = Math.cos(angle) * 8;
    panner.positionZ.value = Math.sin(angle) * 8;
    panner.positionY.value = 1.8;
    oscillator.connect(gain).connect(panner).connect(master);
    oscillator.start();
    return { oscillator, gain, panner };
  });
  return { ctx, master, sources };
}

function updateAudioListener(state) {
  if (!audio) return;
  const listener = audio.ctx.listener;
  const x = state.position.x;
  const z = state.position.z;
  const set = (param, value) => {
    if (!param) return;
    if (param.setValueAtTime) param.setValueAtTime(value, audio.ctx.currentTime);
    else param.value = value;
  };
  set(listener.positionX, x);
  set(listener.positionZ, z);
  set(listener.forwardX, Math.sin(state.camera === 'first-person' ? 0 : 0));
  set(listener.forwardZ, -1);
  set(listener.upX, 0);
  set(listener.upY, 1);
  set(listener.upZ, 0);
  const level = Number.isFinite(state.event.audio) ? state.event.audio : 0.62;
  audio.sources.forEach((source, index) => {
    source.gain.gain.value = (0.03 + level * 0.035) / (index + 1);
  });
}

function toggleSound() {
  if (!audio) audio = createAudio();
  if (!audio) {
    showToast('Spatial audio is not supported in this browser.');
    return;
  }
  if (audio.ctx.state === 'suspended') audio.ctx.resume();
  soundOn = !soundOn;
  audio.master.gain.setTargetAtTime(soundOn ? 0.055 : 0, audio.ctx.currentTime, 0.08);
  hud.soundState.textContent = soundOn ? 'SOUND ON' : 'SOUND OFF';
  hud.sound.setAttribute('aria-pressed', String(soundOn));
  showToast(soundOn ? 'Spatial audio enabled. The signal rings are panned around you.' : 'Spatial audio muted.');
}

/* ---------------------------------------------------------------- input --- */
const input = { forward: 0, right: 0, sprint: false };
function applyInput() {
  experience.setInput(input);
}
const keys = new Set();
function syncKeys() {
  input.forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  input.right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  applyInput();
}
window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
    keys.add(event.code);
    syncKeys();
  }
  if (event.code === 'KeyE') interact();
  if (event.code === 'KeyV') toggleCamera();
  if (event.code === 'KeyM') toggleSound();
  if (event.code === 'BracketLeft') setSpeed(Math.max(0.25, speed - 0.25));
  if (event.code === 'BracketRight') setSpeed(Math.min(8, speed + 0.25));
  if (event.code === 'Digit1') setQuality('mobile');
  if (event.code === 'Digit2') setQuality('balanced');
  if (event.code === 'Digit3') setQuality('high');
  if (event.code === 'Digit4') setQuality('ultra');
});
window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
  syncKeys();
});

let dragging = false;
let lastX = 0;
let lastY = 0;
canvas.addEventListener('pointerdown', (event) => {
  dragging = true;
  lastX = event.clientX;
  lastY = event.clientY;
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!dragging) return;
  experience.orbit(event.clientX - lastX, event.clientY - lastY);
  lastX = event.clientX;
  lastY = event.clientY;
});
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  experience.zoom(event.deltaY);
}, { passive: false });

const stick = document.getElementById('stick');
const stickKnob = document.getElementById('stick-knob');
let stickPointer = null;
function stickMove(event) {
  if (stickPointer !== event.pointerId) return;
  const rect = stick.getBoundingClientRect();
  const dx = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
  const dy = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
  const length = Math.hypot(dx, dy);
  const nx = length > 1 ? dx / length : dx;
  const ny = length > 1 ? dy / length : dy;
  input.right = nx;
  input.forward = -ny;
  experience.setInput(input);
  stickKnob.style.transform = `translate(${nx * 28}px, ${ny * 28}px)`;
}
stick?.addEventListener('pointerdown', (event) => {
  stickPointer = event.pointerId;
  stick.setPointerCapture(event.pointerId);
  stickMove(event);
});
stick?.addEventListener('pointermove', stickMove);
function releaseStick(event) {
  if (stickPointer !== event.pointerId) return;
  stickPointer = null;
  input.forward = 0;
  input.right = 0;
  experience.setInput(input);
  stickKnob.style.transform = 'translate(0, 0)';
}
stick?.addEventListener('pointerup', releaseStick);
stick?.addEventListener('pointercancel', releaseStick);
document.getElementById('touch-action')?.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  interact();
});

function interact() {
  const result = experience.interact();
  showToast(result.message);
  if (audio) updateAudioListener(result.state || experience.getState());
}
function toggleCamera() {
  showToast(`Camera: ${experience.toggleCamera()}`);
}
function setQuality(id) {
  const next = experience.setQuality(id);
  hud.quality.textContent = String(next).toUpperCase();
  hud.qualityButton.textContent = `QUALITY · ${String(next).toUpperCase()}`;
  showToast(`Graphics: ${qualityFor(id).pixelRatio}× · ${qualityFor(id).shadows ? 'shadows on' : 'shadows off'}`);
}
function setSpeed(next) {
  const value = experience.setTimeSpeed(next);
  hud.speed.textContent = `TIME ${value}×`;
  showToast(`4D clock: ${value}×`);
}

hud.startButton.addEventListener('click', () => {
  hud.start.classList.add('hidden');
  canvas.focus();
  if (!audio) {
    audio = createAudio();
    if (audio) {
      soundOn = true;
      audio.master.gain.value = 0.055;
      hud.soundState.textContent = 'SOUND ON';
      hud.sound.setAttribute('aria-pressed', 'true');
    }
  }
  if (audio?.ctx.state === 'suspended') audio.ctx.resume();
  showToast('WASD to move · drag to orbit · E changes a signal ring.');
});
hud.sound.addEventListener('click', toggleSound);
document.getElementById('touch-camera')?.addEventListener('click', toggleCamera);
document.getElementById('touch-quality')?.addEventListener('click', () => {
  const order = ['mobile', 'balanced', 'high', 'ultra'];
  const index = order.indexOf(hud.quality.textContent.toLowerCase());
  setQuality(order[(index + 1) % order.length]);
});
hud.speed.addEventListener('click', () => setSpeed(speed >= 4 ? 1 : speed + 1));
hud.qualityButton.addEventListener('click', () => {
  const order = ['mobile', 'balanced', 'high', 'ultra', 'immersive'];
  const current = hud.quality.textContent.toLowerCase();
  setQuality(order[(order.indexOf(current) + 1) % order.length]);
});
hud.camera.addEventListener('click', toggleCamera);

window.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'builder:set-quality' && data.quality) setQuality(data.quality);
  if (data.type === 'builder:set-time' && data.speed) setSpeed(Number(data.speed));
  if (data.type === 'builder:interact') interact();
  if (data.type === 'builder:reset-camera') showToast(`Camera: ${experience.toggleCamera()}`);
});

window.addEventListener('beforeunload', () => experience.destroy());
}
