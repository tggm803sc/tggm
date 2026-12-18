/**
 * Bounded, opt-in QA evidence. No page URLs, arbitrary keys, device IDs,
 * exception contents, save data or account fields are collected.
 */
export const REPORT_SCHEMA = 'tgg.beta.report.v1';
export const PLAYTEST_LIMITS = Object.freeze({
  durationMs: 5 * 60_000, events: 300, screenshots: 2, imageBytes: 768 * 1024,
  audioBytes: 512 * 1024, audioMs: 15_000, title: 120, notes: 2000,
});
const KEY_ACTIONS = Object.freeze({
  KeyW: 'move-forward', ArrowUp: 'move-forward', KeyS: 'move-backward', ArrowDown: 'move-backward',
  KeyA: 'move-left', ArrowLeft: 'move-left', KeyD: 'move-right', ArrowRight: 'move-right',
  KeyE: 'interact', KeyF: 'interact', ShiftLeft: 'run', ShiftRight: 'run',
  Space: 'jump', KeyC: 'camera', KeyV: 'camera', KeyH: 'horn',
  KeyP: 'phone', KeyB: 'build', KeyR: 'radio',
});
export const PLAYTEST_ACTIONS = Object.freeze([
  ...new Set(Object.values(KEY_ACTIONS)),
  'boost', 'brake', 'handbrake', 'steer-left', 'steer-right', 'look-left',
  'look-right', 'look-up', 'look-down', 'exit', 'pass', 'back',
]);
const ALLOWED_IMAGES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const PLAYTEST_AUDIO_TYPES = Object.freeze(['audio/webm', 'audio/ogg', 'audio/mp4']);
const safeLabel = (value, fallback) => /^[a-z\d][a-z\d_-]{0,79}$/i.test(value ?? '') ? value : fallback;
const finitePositive = (value) => Number.isFinite(value) && value > 0;

// randomUUID is secure-context-only; private HTTP preview can still capture
// an offline report. This id identifies the report, it is not a credential.
function localReportId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function binaryBytes(data) {
  if (typeof data !== 'string' || data.length % 4 || !/^[a-z\d+/]+={0,2}$/i.test(data)) return Infinity;
  return data.length * 3 / 4 - (data.match(/=+$/)?.[0].length ?? 0);
}
function validMedia(media, types, limit) {
  return media && types.has(media.mime) && binaryBytes(media.data) <= limit;
}

export function keyboardPlaytestAction(event, mode) {
  if (!event || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return null;
  const t = event.target;
  if (t?.isContentEditable || t?.closest?.('input, textarea, select, [contenteditable], [role="textbox"]')) return null;
  const action = Object.hasOwn(KEY_ACTIONS, event.code) ? KEY_ACTIONS[event.code] : null;
  if (mode === 'vehicle') {
    if (action === 'move-left') return 'steer-left';
    if (action === 'move-right') return 'steer-right';
    if (action === 'run') return 'boost';
    if (action === 'jump') return 'handbrake';
  }
  return action;
}

export function controllerPlaytestActions(input, pad, mode) {
  if (!input || !pad) return [];
  const active = [];
  const left = mode === 'vehicle' ? 'steer-left' : 'move-left';
  const right = mode === 'vehicle' ? 'steer-right' : 'move-right';
  if (input.x < -0.25) active.push(left);
  if (input.x > 0.25) active.push(right);
  if (input.y > 0.25) active.push('move-forward');
  if (input.y < -0.25) active.push('move-backward');
  if (input.lookX < -0.25) active.push('look-left');
  if (input.lookX > 0.25) active.push('look-right');
  if (input.lookY < -0.25) active.push('look-up');
  if (input.lookY > 0.25) active.push('look-down');
  if (input.accelerate > 0.2) active.push('move-forward');
  if (input.brake > 0.2) active.push('brake');
  if (input.sprint && mode !== 'vehicle') active.push('run');
  if (input.handbrake && mode === 'vehicle') active.push('handbrake');
  if (input.act) active.push(mode === 'vehicle' && pad.buttons?.[2]?.pressed ? 'horn' : 'interact');
  if (input.leaveVehicle && mode === 'vehicle') active.push('exit');
  if (input.vehicleCamera) active.push('camera');
  return active;
}

export function createPlaytestRecorder({
  now = () => performance.now(),
  date = () => new Date().toISOString(),
  id = localReportId,
} = {}) {
  let run = null;
  let screenshotList = [];
  let audio = null;
  let notes = '';
  let title = '';
  let device = {};
  let scene = 'unknown';
  let build = 'dev';
  const safeRound = (n, upper, fallback = 0) => Number.isFinite(n) ? Math.min(Math.max(0, Math.round(n)), upper) : fallback;
  const sources = new Set();
  const keyboard = new Map();
  let gamepad = new Set();
  let recording = false;
  const elapsed = () => run ? safeRound((run.ended ?? now()) - run.started, PLAYTEST_LIMITS.durationMs) : 0;
  const metrics = () => ({
    fps: run?.samples ? Math.round(run.fpsSum / run.samples) : null,
    minFps: run?.minFps ?? null,
    heapBytes: run?.heapBytes ?? null,
    durationMs: elapsed(),
  });

  function edge(source, action, phase) {
    if (!recording || !PLAYTEST_ACTIONS.includes(action)) return;
    sources.add(source);
    if (run.inputs.length >= PLAYTEST_LIMITS.events) return;
    run.inputs.push({ tMs: elapsed(), action, phase });
  }
  function end() {
    if (!recording) return;
    releaseKeyboard();
    pad([]);
    run.ended = Math.min(now(), run.started + PLAYTEST_LIMITS.durationMs);
    recording = false;
  }
  function isRecording() {
    if (recording && elapsed() >= PLAYTEST_LIMITS.durationMs) end();
    return recording;
  }
  function releaseKeyboard() {
    for (const a of new Set(keyboard.values())) edge('keyboard', a, 'end');
    keyboard.clear();
  }
  function key(event, down, mode) {
    if (!isRecording()) return;
    if (!down) {
      if (!keyboard.has(event.code)) return;
      const action = keyboard.get(event.code);
      keyboard.delete(event.code);
      if (![...keyboard.values()].includes(action)) edge('keyboard', action, 'end');
    } else if (!keyboard.has(event.code)) {
      const action = keyboardPlaytestAction(event, mode);
      if (!action) return;
      if (![...keyboard.values()].includes(action)) edge('keyboard', action, 'start');
      keyboard.set(event.code, action);
    }
  }
  function pad(actions) {
    if (!recording) return;
    const next = new Set(actions.filter(a => PLAYTEST_ACTIONS.includes(a)));
    for (const a of gamepad) if (!next.has(a)) edge('gamepad', a, 'end');
    for (const a of next) if (!gamepad.has(a)) edge('gamepad', a, 'start');
    gamepad = next;
  }

  return {
    start(context = {}) {
      if (isRecording()) return;
      sources.clear();
      run = { id: id(), started: now(), createdAt: date(), ended: null, inputs: [],
        samples: 0, fpsSum: 0, minFps: null, heapBytes: null, lastSample: -Infinity };
      device = {
        profile: safeLabel(context.profile, 'unknown'),
        width: safeRound(context.width, 16384),
        height: safeRound(context.height, 16384),
      };
      scene = safeLabel(context.scene, 'unknown');
      build = safeLabel(context.build, 'dev');
      screenshotList = [];
      audio = null;
      recording = true;
    },
    stop: end,
    get active() { return isRecording(); },
    get hasTrace() { return Boolean(run); },
    get metrics() { return metrics(); },
    get screenshotCount() { return screenshotList.length; },
    get screenshots() { return screenshotList.map(media => ({ ...media })); },
    get audio() { return audio && { ...audio }; },
    get eventCount() { return run?.inputs.length ?? 0; },
    key,
    releaseKeyboard,
    pad,
    sample(fps, getHeapBytes = () => null) {
      if (!isRecording() || now() - run.lastSample < 1000) return;
      run.lastSample = now();
      if (finitePositive(fps)) {
        const roundedFps = safeRound(fps, 1000);
        ++run.samples;
        run.fpsSum += roundedFps;
        run.minFps = Math.min(run.minFps ?? roundedFps, roundedFps);
      }
      const bytes = getHeapBytes();
      if (finitePositive(bytes)) run.heapBytes = safeRound(bytes, Number.MAX_SAFE_INTEGER);
    },
    screenshot(media) {
      if (!run || screenshotList.length >= PLAYTEST_LIMITS.screenshots || !validMedia(media, ALLOWED_IMAGES, PLAYTEST_LIMITS.imageBytes)) return false;
      screenshotList.push({ mime: media.mime, data: media.data });
      return true;
    },
    removeScreenshots() { screenshotList = []; },
    voice(media) {
      if (!run || !validMedia(media, new Set(PLAYTEST_AUDIO_TYPES), PLAYTEST_LIMITS.audioBytes)) return false;
      audio = { mime: media.mime, data: media.data };
      return true;
    },
    removeVoice() { audio = null; },
    feedback(nextTitle, nextNotes) {
      title = String(nextTitle ?? '').slice(0, PLAYTEST_LIMITS.title);
      notes = String(nextNotes ?? '').slice(0, PLAYTEST_LIMITS.notes);
    },
    discard() {
      end();
      run = null;
      screenshotList = [];
      audio = null;
      notes = '';
      title = '';
    },
    envelope() {
      if (!run || recording) return null;
      return {
        schema: REPORT_SCHEMA,
        signature: null,
        report: {
          id: run.id, createdAt: run.createdAt, build, scene,
          device: { ...device, input: sources.size > 1 ? 'mixed' : [...sources][0] || 'none' },
          title: title.trim() || 'TGG World playtest',
          notes: notes.trim(),
          metrics: metrics(),
          inputs: run.inputs.map(input => ({ ...input })),
          screenshots: screenshotList.map(media => ({ ...media })),
          audio: audio && { ...audio },
        },
      };
    },
  };
}
