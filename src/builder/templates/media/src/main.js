import { SAVE_KEY, STEPS, TRACKS, activeTracks, createPattern, density, loadPattern, mixReport, noteFrequency, savePattern, toggleStep, transportStep } from './music.js';

const grid = document.getElementById('grid');
const playButton = document.getElementById('play');
const bpmInput = document.getElementById('bpm');
const bpmValue = document.getElementById('bpm-value');
const densityEl = document.getElementById('density');
const saveStateEl = document.getElementById('save-state');
const saveButton = document.getElementById('save');
const exportButton = document.getElementById('export');
const resetButton = document.getElementById('reset');
const clockEl = document.getElementById('clock');
const canvas = document.getElementById('scope');
const ctx = canvas.getContext('2d');

const saved = loadPattern(localStorage);
let pattern = saved?.pattern || createPattern(2);
let bpm = saved?.bpm || 108;
let playing = false;
let step = 0;
let lastTick = performance.now();
let audio = null;
let analyser = null;
let data = null;

function buildGrid() {
  grid.innerHTML = '';
  TRACKS.forEach((track) => {
    const row = document.createElement('div');
    row.className = 'track';
    const label = document.createElement('span');
    label.className = 'track-label';
    label.textContent = track.label;
    row.append(label);
    const cells = document.createElement('div');
    cells.className = 'cells';
    for (let index = 0; index < STEPS; index += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `cell${pattern[track.id][index] ? ' on' : ''}${index === step && playing ? ' current' : ''}`;
      cell.dataset.track = track.id;
      cell.dataset.step = String(index);
      cell.style.setProperty('--track', track.color);
      cell.setAttribute('aria-label', `${track.label} step ${index + 1}`);
      cell.setAttribute('aria-pressed', String(Boolean(pattern[track.id][index])));
      cell.addEventListener('click', () => {
        pattern = toggleStep(pattern, track.id, index);
        saveStateEl.textContent = 'UNSAVED';
        render();
        if (audio && pattern[track.id][index]) trigger(track, audio.ctx.currentTime);
      });
      cells.append(cell);
    }
    row.append(cells);
    grid.append(row);
  });
}

function render() {
  document.querySelectorAll('.cell').forEach((cell) => {
    const track = cell.dataset.track;
    const index = Number(cell.dataset.step);
    cell.className = `cell${pattern[track][index] ? ' on' : ''}${index === step && playing ? ' current' : ''}`;
    cell.setAttribute('aria-pressed', String(Boolean(pattern[track][index])));
  });
  const report = mixReport(pattern, bpm);
  densityEl.textContent = `${report.density}% DENSITY`;
  clockEl.textContent = `STEP ${String(step + 1).padStart(2, '0')} / ${STEPS}`;
  bpmValue.textContent = String(report.bpm);
}

function ensureAudio() {
  if (audio) return audio;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  const audioCtx = new AudioCtx();
  const master = audioCtx.createGain();
  master.gain.value = 0.18;
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  data = new Uint8Array(analyser.frequencyBinCount);
  master.connect(analyser).connect(audioCtx.destination);
  audio = { ctx: audioCtx, master };
  return audio;
}

function trigger(track, when) {
  if (!audio) return;
  const oscillator = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  oscillator.type = track.id === 'kick' ? 'sine' : track.id === 'bass' ? 'triangle' : 'sawtooth';
  oscillator.frequency.value = track.id === 'kick' ? 72 : noteFrequency(track.note);
  const duration = track.id === 'kick' ? 0.16 : 0.22;
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(track.id === 'kick' ? 0.5 : 0.18, when + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  oscillator.connect(gain).connect(audio.master);
  oscillator.start(when);
  oscillator.stop(when + duration + 0.02);
}

function draw() {
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, '#7cf6c9');
  gradient.addColorStop(0.5, '#8db9ff');
  gradient.addColorStop(1, '#f0a35e');
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x < width; x += 3) {
    const value = analyser && playing ? data[Math.floor((x / width) * data.length)] / 255 : Math.sin(x * 0.04 + performance.now() * 0.002) * 0.18 + 0.2;
    const y = height / 2 + (value - 0.2) * height * 0.7;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function loop(now) {
  const delta = now - lastTick;
  if (playing) {
    const next = transportStep(step, delta, bpm);
    if (next.step !== step) {
      step = next.step;
      lastTick = now;
      const tracks = activeTracks(pattern, step);
      tracks.forEach((trackId) => trigger(TRACKS.find((track) => track.id === trackId), audio?.ctx.currentTime || 0));
      render();
    }
  }
  if (analyser) analyser.getByteFrequencyData(data);
  draw();
  requestAnimationFrame(loop);
}

playButton.addEventListener('click', async () => {
  audio = ensureAudio();
  if (!audio) return;
  if (audio.ctx.state === 'suspended') await audio.ctx.resume();
  playing = !playing;
  lastTick = performance.now();
  playButton.textContent = playing ? 'PAUSE' : 'PLAY';
  playButton.classList.toggle('playing', playing);
  render();
});

bpmInput.addEventListener('input', () => {
  bpm = Number(bpmInput.value);
  saveStateEl.textContent = 'UNSAVED';
  render();
});

saveButton.addEventListener('click', () => {
  const ok = savePattern(localStorage, pattern, bpm);
  saveStateEl.textContent = ok ? 'SAVED' : 'LOCAL';
});

exportButton.addEventListener('click', () => {
  const report = mixReport(pattern, bpm);
  const payload = JSON.stringify({ format: 'tgg-pattern-v1', key: SAVE_KEY, bpm: report.bpm, density: report.density, pattern }, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = '__PROJECT_SLUG__-pattern.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
});

resetButton.addEventListener('click', () => {
  pattern = createPattern(2);
  bpm = 108;
  bpmInput.value = '108';
  saveStateEl.textContent = 'LOCAL';
  render();
});

bpmInput.value = String(bpm);
buildGrid();
render();
requestAnimationFrame(loop);
