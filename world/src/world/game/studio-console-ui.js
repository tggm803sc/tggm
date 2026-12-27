import { studioUploadDelayMs } from './tgg-built-object-use.js';
import { qualifiesForVideo } from '../surreal-video.js';
/**
 * TGG Studio — the console.
 *
 * A small real DAW, not a rhythm minigame: import a beat or a song from disk,
 * record a vocal over it from the microphone, hear the take through a live
 * chain, and bounce the mix to a WAV you can keep. Everything runs on Web Audio
 * in the player's own browser; nothing is uploaded anywhere.
 *
 * The panel is deliberately a control room, not a toy: one transport, two
 * lanes, a rack of five presets with real sliders underneath, and a bounce.
 * Every control writes to the audio graph immediately, so the take you hear is
 * the take you keep.
 */
import { h } from '../../ui/dom.js';
import { createStudioKeysPanel } from './studio-keys-panel.js';
import { createProceduralBeatPanel } from './studio-procedural-beat-panel.js';
import { studioSourcePosition, studioTrackOffset } from './studio-transport.js';
import {
  AUDIO_ACCEPT,
  CHAIN_PRESETS,
  MAX_IMPORT_BYTES,
  clampChain,
  dbToGain,
  decodePeaks,
  encodeWav,
  TUNINGS,
  formatClock,
  importLine,
  presetById,
  selfTestSummary,
  studioSessionRecord,
  tuningById,
  tuningRatio,
} from '../studio-console.js';
// The 2027 control-room skin is imported by the browser entry (`main.js`), not
// here: this module is imported by the session, which the Node test runner
// loads directly, and Node cannot evaluate a stylesheet.

const LANE_BUCKETS = 900;
const SLIDERS = [
  { key: 'gainDb', label: 'Trim', min: -24, max: 24, step: 0.5, unit: 'dB' },
  { key: 'lowDb', label: 'Low', min: -18, max: 18, step: 0.5, unit: 'dB' },
  { key: 'highDb', label: 'High', min: -18, max: 18, step: 0.5, unit: 'dB' },
  { key: 'comp', label: 'Comp', min: -60, max: 0, step: 1, unit: 'dB' },
  { key: 'verb', label: 'Room', min: 0, max: 1, step: 0.01, unit: '' },
];

function audioContextClass() {
  return typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
}

/** A short synthetic room so the reverb send works without an impulse file. */
function roomImpulse(ctx, seconds = 1.8) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      const decay = (1 - index / length) ** 3;
      data[index] = (Math.random() * 2 - 1) * decay;
    }
  }
  return impulse;
}

function drawLane(canvas, peaks, { played = 0, color = '#d9c7a2' } = {}) {
  if (!canvas) return;
  const ratio = Math.min(2, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
  const width = canvas.clientWidth || 480;
  const height = canvas.clientHeight || 96;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(8, 10, 14, 0.72)';
  ctx.fillRect(0, 0, width, height);
  // Bar grid: the lane should look like a timeline even before a file loads.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let bar = 1; bar < 8; bar += 1) {
    const x = Math.round((bar / 8) * width) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  const mid = height / 2;
  const bars = peaks?.length || 0;
  if (bars) {
    const barWidth = width / bars;
    ctx.fillStyle = color;
    for (let index = 0; index < bars; index += 1) {
      const peak = Math.max(0, Math.min(1, peaks[index] || 0));
      const tall = Math.max(1, peak * (height - 6));
      ctx.fillRect(index * barWidth, mid - tall / 2, Math.max(1, barWidth - 0.4), tall);
    }
  } else {
    ctx.strokeStyle = 'rgba(217, 199, 162, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, mid + 0.5);
    ctx.lineTo(width, mid + 0.5);
    ctx.stroke();
  }
  const x = Math.max(0, Math.min(width, played * width));
  ctx.strokeStyle = '#f4e6c8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, height);
  ctx.stroke();
}

export function mountStudioConsole({ root, initial = {}, selfTest = false, release = null, onRelease = null, sessions = null, offerVideo = false, fiberConnected = false, onMix = null } = {}) {
  return new Promise((resolve) => {
    const overlay = h('div', {
      class: 'w-overlay w-console',
      role: 'dialog',
      'aria-label': 'TGG Studio console',
      'aria-modal': 'true',
    });

    const titleInput = h('input', {
      class: 'w-console-title-input',
      type: 'text',
      maxlength: '48',
      value: initial.title || '',
      placeholder: 'Name the session',
      'aria-label': 'Session name',
    });
    const releaseBtn = h('button', { class: 'w-btn primary', type: 'button', text: 'Release…', onclick: () => openRelease() });
    const closeBtn = h('button', {
      class: 'w-icon-btn',
      type: 'button',
      text: '✕',
      'aria-label': 'Leave the console',
      onclick: () => close(null),
    });
    const status = h('span', { class: 'w-console-status', 'aria-live': 'polite', text: 'Load a beat to start the session.' });

    const clock = h('strong', { class: 'w-console-clock', text: '0:00.0' });
    const playBtn = h('button', {
      class: 'w-btn w-console-play',
      type: 'button',
      text: '▶ Play',
      'aria-label': 'Play the session',
      onclick: () => toggleTransport(),
    });
    const loopBtn = h('button', { class: 'w-btn w-console-toggle', type: 'button', text: 'Loop off', 'aria-pressed': 'false', onclick: () => toggleLoop() });
    const bpmInput = h('input', {
      class: 'w-console-bpm',
      type: 'number',
      min: '40',
      max: '220',
      step: '1',
      value: String(initial.bpm || 92),
      'aria-label': 'Session tempo in BPM',
    });

    // ------------------------------------------------------------ tuning ---
    // The room's reference pitch. 440 is concert; 432 is a real varispeed and
    // says so, because a sample cannot be retuned without moving in time too.
    const tuningRow = h('div', { class: 'w-console-tuning', role: 'group', 'aria-label': 'Session tuning' });
    const tuningLine = h('span', { class: 'w-console-tuning-line', text: '' });

    // ----------------------------------------------------------- sessions --
    const sessionSelect = h('select', {
      class: 'w-console-session-select',
      'aria-label': 'Open a saved session',
      onchange: (event) => {
        const found = state.sessions.find((entry) => entry.id === event.target.value);
        event.target.value = '';
        if (found) applySession(found);
      },
    });
    const saveSessionBtn = h('button', {
      class: 'w-btn',
      type: 'button',
      text: 'Save session',
      title: 'Keep the desk state — title, tempo, tuning, chain and notes — in this career',
      onclick: () => saveSession(),
    });

    // ------------------------------------------------------------- lanes ---
    const timeline = h('input', {
      class: 'w-console-timeline', type: 'range', min: '0', max: '1000', step: '1', value: '0',
      disabled: true, 'aria-label': 'Playback position', 'aria-valuetext': 'No audio loaded',
      oninput: () => {
        state.seekPreview = Number(timeline.value) / 1000 * duration();
        paintPosition(state.seekPreview);
      },
      onchange: () => seekTransport(Number(timeline.value) / 1000 * duration()),
      onpointercancel: () => {
        state.seekPreview = null;
        paintPosition(state.offset);
      },
    });
    const beatCanvas = h('canvas', { class: 'w-console-lane-canvas', 'aria-label': 'Beat waveform' });
    const vocalCanvas = h('canvas', { class: 'w-console-lane-canvas', 'aria-label': 'Vocal waveform' });
    const beatLine = h('span', { class: 'w-console-lane-sub', text: 'No beat loaded' });
    const vocalLine = h('span', { class: 'w-console-lane-sub', text: 'No take recorded' });
    const fileInput = h('input', {
      class: 'w-console-file',
      type: 'file',
      accept: AUDIO_ACCEPT,
      'aria-label': 'Import a beat or song',
      onchange: (event) => {
        const file = event.target.files?.[0];
        // Clear the value so picking the same file twice still fires.
        event.target.value = '';
        importFile(file);
      },
    });
    const importBtn = h(
      'label',
      { class: 'w-btn w-console-import', title: 'Choose a WAV, MP3, M4A, OGG or FLAC file' },
      h('span', { text: 'Import beat / song' }),
      fileInput,
    );
    const recordBtn = h('button', { class: 'w-btn', type: 'button', text: '● Record vocal', 'aria-label': 'Record a vocal take', onclick: () => toggleRecord() });
    const monitorBtn = h('button', {
      class: 'w-btn w-console-toggle',
      type: 'button',
      text: 'Monitor off',
      'aria-pressed': 'false',
      title: 'Hear the mic through the chain while you record — use headphones',
      onclick: () => toggleMonitor(),
    });
    const checkBtn = h('button', {
      class: 'w-btn',
      type: 'button',
      text: 'Check mic',
      title: 'Open the microphone and watch the meter for four seconds',
      onclick: () => checkMic(),
    });
    const meterFill = h('span', { class: 'w-console-meter-fill' });
    const meter = h('div', { class: 'w-console-meter', 'aria-hidden': 'true' }, meterFill);
    const bounceBtn = h('button', { class: 'w-btn', type: 'button', text: 'Bounce mix', onclick: () => bounce() });
    const selfTestBtn = h('button', {
      class: 'w-btn',
      type: 'button',
      text: 'Self-test recording',
      title: 'Runs the record path with a synthetic device instead of the microphone',
      onclick: () => runSelfTest(),
    });

    // ------------------------------------------------------------- rack ----
    const presetRow = h('div', { class: 'w-console-presets', role: 'group', 'aria-label': 'Vocal chain preset' });
    const sliderRow = h('div', { class: 'w-console-sliders' });
    const chain = clampChain({ ...presetById(initial.chain?.presetId || 'dry'), ...initial.chain });

    beatCanvas.addEventListener('dragover', (event) => {
      event.preventDefault();
      beatCanvas.classList.add('drop');
    });
    beatCanvas.addEventListener('dragleave', () => beatCanvas.classList.remove('drop'));
    beatCanvas.addEventListener('drop', (event) => {
      event.preventDefault();
      beatCanvas.classList.remove('drop');
      importFile(event.dataTransfer?.files?.[0]);
    });

    const state = {
      chain,
      beat: null,
      vocal: null,
      playing: false,
      loop: false,
      recording: false,
      startedAt: 0,
      startOffset: 0,
      startRate: 1,
      offset: 0,
      seekPreview: null,
      raf: 0,
      meterRaf: 0,
      saving: false,
      bounced: null,
      // Resolves the open take when the player presses Stop.
      stopTake: null,
      monitor: false,
      checking: false,
      peakSeen: 0,
      lastSelfTest: null,
      tuningId: tuningById(initial.tuning).id,
      sessions: Array.isArray(sessions?.list) ? [...sessions.list] : [],
    };

    // ------------------------------------------------------------ audio ----
    let ctx = null;
    let graph = null;
    let beatSource = null;
    let vocalSource = null;
    let recorder = null;
    let previewMicPending = 0;
    let previewSelfTesting = false;
    const canAudition=()=>!state.playing&&!state.recording&&!state.monitor&&!state.checking&&!mic&&!previewMicPending&&!previewSelfTesting;
    const beatPreview = createProceduralBeatPanel({canPlay:()=>{if(!canAudition())return false;keysPreview.stop();return true;}});
    const keysPreview = createStudioKeysPanel({canEnable:canAudition,beforeEnable:()=>beatPreview.stop()});

    function ensureAudio() {
      const Context = audioContextClass();
      if (!Context) {
        status.textContent = 'This browser has no Web Audio, so the console cannot run here.';
        return null;
      }
      if (!ctx) {
        ctx = new Context();
        const master = ctx.createGain();
        master.gain.value = 0.9;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -2;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.002;
        limiter.release.value = 0.12;
        master.connect(limiter);
        limiter.connect(ctx.destination);

        const beatBus = ctx.createGain();
        beatBus.gain.value = 0.85;
        beatBus.connect(master);

        const vocal = buildVocalChain(ctx, state.chain);
        vocal.dry.connect(master);
        vocal.wet.connect(master);
        const roomAnalyser = onMix ? ctx.createAnalyser() : null;
        if (roomAnalyser) { roomAnalyser.fftSize = 256; limiter.connect(roomAnalyser); }
        graph = { master, beatBus, ...vocal, roomAnalyser, roomSamples: roomAnalyser ? new Uint8Array(256) : null };
        applyChain();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    /**
     * The vocal chain: trim, both shelves, the compressor, then a dry/room
     * split. Live and offline are built from this one function so a bounce can
     * never drift from what the player hears.
     */
    function buildVocalChain(context, chain) {
      const bus = context.createGain();
      bus.gain.value = dbToGain(chain.gainDb);
      const low = context.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 180;
      low.gain.value = chain.lowDb;
      const high = context.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 6000;
      high.gain.value = chain.highDb;
      const comp = context.createDynamicsCompressor();
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.006;
      comp.release.value = 0.18;
      comp.threshold.value = chain.comp;
      const dry = context.createGain();
      dry.gain.value = 1 - chain.verb * 0.5;
      const wet = context.createGain();
      wet.gain.value = chain.verb;
      const convolver = context.createConvolver();
      convolver.buffer = roomImpulse(context);
      bus.connect(low);
      low.connect(high);
      high.connect(comp);
      comp.connect(dry);
      comp.connect(convolver);
      convolver.connect(wet);
      return { bus, low, high, comp, dry, wet };
    }

    /** Write the rack into the live graph — this is what makes it real time. */
    function applyChain() {
      onMix?.(state.chain);
      if (!graph) return;
      const now = ctx.currentTime;
      graph.bus.gain.setTargetAtTime(dbToGain(state.chain.gainDb), now, 0.02);
      graph.low.gain.setTargetAtTime(state.chain.lowDb, now, 0.02);
      graph.high.gain.setTargetAtTime(state.chain.highDb, now, 0.02);
      graph.comp.threshold.setTargetAtTime(state.chain.comp, now, 0.02);
      graph.wet.gain.setTargetAtTime(state.chain.verb, now, 0.02);
      graph.dry.gain.setTargetAtTime(1 - state.chain.verb * 0.5, now, 0.02);
    }

    function duration() {
      return state.beat?.buffer?.duration || state.vocal?.buffer?.duration || 0;
    }

    // --------------------------------------------------------- transport ---
    function toggleTransport() {
      if (state.playing) stopTransport();
      else playTransport();
    }

    function playTransport() {
      keysPreview.stop();
      beatPreview.stop();
      if (!state.beat && !state.vocal) {
        status.textContent = 'Nothing to play yet — import a beat or record a take.';
        return;
      }
      if (!ensureAudio()) return;
      stopTransport(true);
      const startAt = ctx.currentTime + 0.06;
      const offset = state.offset >= duration() ? 0 : state.offset;
      const rate = tuningRatio(state.tuningId);
      state.startedAt = startAt;
      state.startOffset = offset;
      state.startRate = rate;

      function startLane(lane, bus) {
        if (!lane) return null;
        const cue = studioTrackOffset(offset, lane.buffer.duration, state.loop);
        if (cue === null) return null;
        const source = ctx.createBufferSource();
        source.buffer = lane.buffer;
        source.loop = state.loop;
        source.playbackRate.value = rate;
        source.connect(bus);
        source.start(startAt, cue);
        return source;
      }

      beatSource = startLane(state.beat, graph.beatBus);
      vocalSource = startLane(state.vocal, graph.bus);
      state.playing = true;
      playBtn.textContent = '■ Stop';
      tick();
    }

    function paintPosition(seconds) {
      const total = duration();
      timeline.disabled = !total;
      const ratio = total ? Math.max(0, Math.min(1, seconds / total)) : 0;
      if (state.seekPreview === null) timeline.value = String(Math.round(ratio * 1000));
      const position = formatClock(seconds);
      const label = total ? position + ' of ' + formatClock(total) : 'No audio loaded';
      if (clock.textContent !== position) clock.textContent = position;
      if (timeline.getAttribute('aria-valuetext') !== label) timeline.setAttribute('aria-valuetext', label);
      paintAll(ratio);
    }

    function readPosition(loop = state.loop) {
      return studioSourcePosition({
        now: ctx.currentTime, startAt: state.startedAt, offset: state.startOffset,
        rate: state.startRate, length: duration(), loop,
      });
    }

    function seekTransport(seconds) {
      state.seekPreview = null;
      state.offset = seconds;
      if (state.playing && seconds < duration()) playTransport();
      else {
        if (state.playing) stopTransport(true);
        paintPosition(seconds);
      }
    }

    function stopTransport(keepOffset = false) {
      if (beatSource) {
        try {
          beatSource.stop();
        } catch {
          // A source that already ended throws; nothing to clean up.
        }
        beatSource.disconnect();
        beatSource = null;
      }
      if (vocalSource) {
        try {
          vocalSource.stop();
        } catch {
          // Same as above.
        }
        vocalSource.disconnect();
        vocalSource = null;
      }
      if (!keepOffset) state.offset = 0;
      state.seekPreview = null;
      state.playing = false;
      playBtn.textContent = '▶ Play';
      if (state.raf) cancelAnimationFrame(state.raf);
      state.raf = 0;
      if (!keepOffset) paintPosition(0);
      onMix?.(state.chain);
    }

    function tick() {
      if (!state.playing) return;
      state.offset = readPosition();
      if (!state.loop && state.offset >= duration()) {
        const preview = state.seekPreview;
        stopTransport(true);
        state.seekPreview = preview;
        paintPosition(preview ?? state.offset);
        return;
      }
      if (state.seekPreview === null) paintPosition(state.offset);
      if (graph?.roomAnalyser) { graph.roomAnalyser.getByteTimeDomainData(graph.roomSamples); onMix(state.chain, graph.roomSamples); }
      state.raf = requestAnimationFrame(tick);
    }

    function toggleLoop() {
      if (state.playing) state.offset = readPosition();
      state.loop = !state.loop;
      loopBtn.textContent = state.loop ? 'Loop on' : 'Loop off';
      loopBtn.setAttribute('aria-pressed', String(state.loop));
      // Re-cue both sources at the currently audible position; simply
      // toggling .loop on an ended source cannot bring that lane back.
      if (state.playing) playTransport();
    }

    function paintAll(playedRatio) {
      drawLane(beatCanvas, state.beat?.peaks, { played: playedRatio });
      drawLane(vocalCanvas, state.vocal?.peaks, { played: playedRatio, color: '#9fc9d9' });
    }

    // ------------------------------------------------------------ import ---
    async function importFile(file) {
      if (!file) return;
      if (file.size > MAX_IMPORT_BYTES) {
        status.textContent = `${file.name} is ${Math.round(file.size / 1048576)} MB — the console takes up to ${MAX_IMPORT_BYTES / 1048576} MB.`;
        return;
      }
      if (!ensureAudio()) return;
      status.textContent = `Decoding ${file.name}…`;
      try {
        const bytes = await file.arrayBuffer();
        const buffer = await ctx.decodeAudioData(bytes);
        // Mix the channels into one envelope: the lane is a picture of the
        // song, and a two-channel picture doubles the bars for no information.
        const mono = new Float32Array(buffer.length);
        for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
          const data = buffer.getChannelData(channel);
          for (let index = 0; index < data.length; index += 1) mono[index] += data[index] / buffer.numberOfChannels;
        }
        stopTransport();
        state.beat = {
          name: file.name,
          buffer,
          bytes: file.size,
          peaks: decodePeaks(mono, LANE_BUCKETS),
        };
        beatLine.textContent = importLine({
          name: file.name,
          durationSeconds: buffer.duration,
          sampleRate: buffer.sampleRate,
          channels: buffer.numberOfChannels,
        });
        paintPosition(0);
        status.textContent = 'Beat loaded. Press play, or record over it.';
        bounceBtn.disabled = false;
        // A beat-only session is still a session: it can be named and kept.
        releaseBtn.disabled = false;
        if (!titleInput.value.trim()) titleInput.value = file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 48);
      } catch (error) {
        status.textContent = `Could not decode ${file.name}. Try a WAV, MP3, M4A or OGG file.`;
        // The console must not die on a bad file.
        void error;
      }
    }

    // ---------------------------------------------------------- microphone --
    /**
     * One microphone, opened when something needs it and handed back when
     * nothing does. The meter always watches it; the monitor toggle also routes
     * it through the vocal bus, which is the only reason it stays open after a
     * take.
     */
    let mic = null;

    async function openMic() {
      keysPreview.stop();
      beatPreview.stop();
      if (!ensureAudio()) throw new Error('no-audio');
      if (mic) return mic;
      const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
      if (!media?.getUserMedia) throw new Error('no-api');
      let stream;
      previewMicPending++;
      try { stream = await media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } }); }
      finally { previewMicPending--; }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      mic = { stream, source, analyser };
      startMeter(analyser);
      applyMonitor();
      return mic;
    }

    function closeMic() {
      if (!mic) return;
      stopMeter();
      try {
        mic.source.disconnect();
      } catch {
        // Already disconnected.
      }
      mic.stream.getTracks().forEach((track) => track.stop());
      mic = null;
    }

    /** The monitor is a second destination for the same source: the chain. */
    function applyMonitor() {
      if (!mic || !graph) return;
      try {
        mic.source.disconnect(graph.bus);
      } catch {
        // Not connected yet.
      }
      if (state.monitor) mic.source.connect(graph.bus);
    }

    function startMeter(analyser) {
      stopMeter();
      const data = new Uint8Array(analyser.fftSize);
      const step = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let index = 0; index < data.length; index += 1) {
          peak = Math.max(peak, Math.abs(data[index] - 128) / 128);
        }
        state.peakSeen = Math.max(state.peakSeen, peak);
        if (state.recording || state.monitor) onMix?.(state.chain, data);
        meterFill.style.width = `${Math.round(Math.min(1, peak * 1.6) * 100)}%`;
        state.meterRaf = requestAnimationFrame(step);
      };
      state.meterRaf = requestAnimationFrame(step);
    }

    /** Hand the device back only when nothing is watching or hearing it. */
    function releaseMicIfIdle() {
      if (!state.monitor && !state.recording && !state.checking) closeMic();
    }

    function stopMeter() {
      if (state.meterRaf) cancelAnimationFrame(state.meterRaf);
      state.meterRaf = 0;
      meterFill.style.width = '0%';
    }

    /** Say what actually went wrong, so the button can be tried again. */
    function micErrorText(error) {
      const name = error?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        return 'Microphone blocked. Allow this site to use the microphone, then try again.';
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return 'No microphone found. Plug one in, then try again.';
      }
      if (name === 'NotReadableError' || name === 'TrackStartError') {
        return 'The microphone is busy in another app. Close it, then try again.';
      }
      if (error?.message === 'no-api') return 'This browser has no microphone API. Open the console in a current browser to record.';
      if (error?.message === 'no-audio') return 'Web Audio is unavailable, so nothing can be recorded or played here.';
      return 'The take could not be decoded back into the session. Try again.';
    }

    function setMonitorButton() {
      monitorBtn.setAttribute('aria-pressed', String(state.monitor));
      monitorBtn.textContent = state.monitor ? 'Monitor on' : 'Monitor off';
      monitorBtn.classList.toggle('on', state.monitor);
    }

    /** Hear yourself: the mic through the same chain the take will use. */
    async function toggleMonitor() {
      state.monitor = !state.monitor;
      setMonitorButton();
      if (!state.monitor) {
        applyMonitor();
        status.textContent = 'Monitoring off.';
        releaseMicIfIdle();
        return;
      }
      try {
        await openMic();
        status.textContent = 'Monitoring through the chain — wear headphones or the mic will feed back.';
      } catch (error) {
        state.monitor = false;
        setMonitorButton();
        status.textContent = micErrorText(error);
      }
    }

    /** Four seconds of meter, so the mic is confirmed before a take is cut. */
    async function checkMic() {
      if (state.checking) return;
      state.checking = true;
      checkBtn.textContent = 'Listening…';
      try {
        await openMic();
        state.peakSeen = 0;
        status.textContent = 'Listening for four seconds — say something into the mic.';
        setTimeout(() => {
          if (!state.checking) return;
          state.checking = false;
          checkBtn.textContent = 'Check mic';
          const peak = state.peakSeen;
          const device = mic?.stream.getAudioTracks()[0]?.label || 'default input';
          status.textContent = peak > 0.02
            ? `Mic works · peak ${Math.round(peak * 100)}% · ${device}`
            : 'No signal. Check the input device, then press Check mic again.';
          releaseMicIfIdle();
        }, 4000);
      } catch (error) {
        state.checking = false;
        checkBtn.textContent = 'Check mic';
        status.textContent = micErrorText(error);
      }
    }

    // ---------------------------------------------------------- recording --
    /**
     * A fake device for the self-test: the console's own oscillator through a
     * MediaStreamDestination. It is a real MediaStream, so everything after the
     * source is the same code a microphone uses.
     */
    function syntheticMicStream(context) {
      const destination = context.createMediaStreamDestination();
      const carrier = context.createOscillator();
      carrier.type = 'sawtooth';
      carrier.frequency.value = 174.6;
      const tremolo = context.createOscillator();
      tremolo.frequency.value = 4.5;
      const depth = context.createGain();
      depth.gain.value = 0.05;
      const envelope = context.createGain();
      envelope.gain.value = 0.09;
      tremolo.connect(depth);
      depth.connect(envelope.gain);
      carrier.connect(envelope);
      envelope.connect(destination);
      carrier.start();
      tremolo.start();
      return destination.stream;
    }

    /**
     * One take: stream in, MediaRecorder, encoded blob, decoded buffer.
     *
     * This is the only record path — the Record button passes the microphone,
     * the self-test passes a synthetic device — and the only difference between
     * them is the stream factory. `durationMs` turns the take into a fixed pass
     * instead of waiting for the stop button. The caller owns the stream.
     */
    async function recordTake({ getStream, durationMs = 0 }) {
      if (!ensureAudio()) throw new Error('no-audio');
      const stream = await getStream();
      if (!stream) throw new Error('no-stream');
      const chunks = [];
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        throw new Error('no-recorder');
      }
      let codec = null;
      const started = new Promise((resolve) => {
        recorder.addEventListener('start', () => {
          codec = recorder.mimeType || null;
          resolve();
        }, { once: true });
        setTimeout(resolve, 600);
      });
      const finished = new Promise((resolve, reject) => {
        recorder.addEventListener('stop', async () => {
          try {
            const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' });
            if (!blob.size) {
              resolve(null);
              return;
            }
            const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
            const mono = new Float32Array(buffer.length);
            for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
              const data = buffer.getChannelData(channel);
              for (let index = 0; index < data.length; index += 1) mono[index] += data[index] / buffer.numberOfChannels;
            }
            resolve({ buffer, blob, codec, peaks: decodePeaks(mono, LANE_BUCKETS), name: 'Vocal take' });
          } catch (error) {
            reject(error);
          }
        }, { once: true });
      });
      recorder.addEventListener('dataavailable', (event) => {
        if (event.data?.size) chunks.push(event.data);
      });
      recorder.start();
      await started;
      if (durationMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, durationMs));
        stopTake();
      } else {
        await new Promise((resolve) => {
          state.stopTake = resolve;
        });
      }
      const take = await finished;
      state.stopTake = null;
      return take;
    }

    function stopTake() {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      state.stopTake?.();
    }

    /** Put a decoded take in the lane and let it be bounced and kept. */
    function applyTake(take) {
      stopTransport();
      state.vocal = take;
      state.takeCapturedAt = Date.now();
      vocalLine.textContent = `Vocal take · ${formatClock(take.buffer.duration)} · ${state.presetId} chain`;
      paintPosition(0);
      bounceBtn.disabled = false;
      releaseBtn.disabled = false;
    }

    let takePromise = null;

    async function toggleRecord() {
      if (state.recording) {
        stopTake();
        return;
      }
      if (takePromise) return;
      try {
        await openMic();
      } catch (error) {
        status.textContent = micErrorText(error);
        return;
      }
      state.recording = true;
      recordBtn.textContent = '■ Stop recording';
      recordBtn.classList.add('recording');
      status.textContent = state.monitor
        ? 'Recording with monitor on — wear headphones.'
        : 'Recording. Say something — the meter shows the room, not the mix.';
      takePromise = recordTake({ getStream: async () => (await openMic()).stream })
        .then((take) => {
          if (!take) {
            status.textContent = 'The take came back empty. Press Record and try again.';
            return null;
          }
          applyTake(take);
          status.textContent = `Take recorded · ${formatClock(take.buffer.duration)} · press Play to hear it through the chain.`;
          return take;
        })
        .catch((error) => {
          status.textContent = micErrorText(error);
          return null;
        })
        .finally(() => {
          takePromise = null;
          state.recording = false;
          recordBtn.textContent = '● Record vocal';
          recordBtn.classList.remove('recording');
          releaseMicIfIdle();
        });
      const take = await takePromise;
      // Play the take back so the player hears what was captured.
      if (take && !state.playing) playTransport();
    }

    // ------------------------------------------------------------ tuning ---
    function paintTuning() {
      tuningRow.innerHTML = '';
      TUNINGS.forEach((tuning) => {
        const on = state.tuningId === tuning.id;
        tuningRow.appendChild(
          h('button', {
            type: 'button',
            class: `w-console-tune ${on ? 'on' : ''}`,
            'aria-pressed': on ? 'true' : 'false',
            title: tuning.line,
            text: tuning.label,
            onclick: () => setTuning(tuning.id),
          }),
        );
      });
      tuningLine.textContent = tuningById(state.tuningId).line;
    }

    function setTuning(id) {
      const next = tuningById(id);
      if (state.tuningId === next.id) return;
      if (state.playing) state.offset = readPosition();
      state.tuningId = next.id;
      paintTuning();
      // A running transport keeps its offset and adopts the new pitch, so the
      // player hears the difference instead of being stopped by it.
      if (state.playing) {
        playTransport();
      }
      status.textContent = `${next.label} — ${next.line}`;
    }

    // ----------------------------------------------------------- sessions --
    function paintSessionSelect() {
      sessionSelect.innerHTML = '';
      sessionSelect.appendChild(
        h('option', {
          value: '',
          text: state.sessions.length ? `Open session… (${state.sessions.length})` : 'No saved sessions',
        }),
      );
      state.sessions.forEach((session) => {
        sessionSelect.appendChild(
          h('option', {
            value: session.id,
            text: `${session.title} · ${session.bpm} BPM · ${tuningById(session.tuning).label}`,
          }),
        );
      });
      sessionSelect.disabled = !state.sessions.length;
    }

    function deskRecord(overrides = {}) {
      return studioSessionRecord({
        title: titleInput.value || initial.title || '',
        bpm: Number(bpmInput.value) || initial.bpm || 92,
        peaks: state.vocal?.peaks || state.beat?.peaks || [],
        chain: { presetId: state.presetId || state.chain?.presetId || 'dry', ...state.chain },
        recorded: !!state.vocal,
        durationSeconds: duration(),
        tuning: state.tuningId,
        ...overrides,
      });
    }

    function saveSession() {
      const record = { ...deskRecord(), takeCapturedAt:state.vocal ? state.takeCapturedAt : null };
      if (!record.title) record.title = 'Studio 808 — Session';
      const result = sessions?.onSave?.(record);
      if (!result || result.ok === false) {
        status.textContent = result?.reason || 'No session book is open, so this desk cannot be kept from here.';
        return null;
      }
      const saved = result.session || record;
      state.sessions = [saved, ...state.sessions.filter((entry) => entry.id !== saved.id)].slice(0, 8);
      paintSessionSelect();
      status.textContent = `Saved “${saved.title}” · ${saved.bpm} BPM · ${tuningById(saved.tuning).label}. Open it from the desk list next time.`;
      return saved;
    }

    /**
     * Reopen a saved session onto the desk. The save keeps the desk, not the
     * audio: a career file is not a place for megabytes of samples, so the
     * player imports the beat again and the take is theirs from the bounce.
     */
    function applySession(session) {
      if (!session) return;
      titleInput.value = session.title || '';
      bpmInput.value = String(session.bpm || 92);
      state.tuningId = tuningById(session.tuning).id;
      paintTuning();
      if (session.chain) {
        state.presetId = session.chain.presetId || state.presetId;
        state.chain = clampChain({ ...presetById(state.presetId), ...session.chain });
        applyChain();
        refreshSliders();
        [...presetRow.children].forEach((node) => node.classList.toggle('on', node.dataset.preset === state.presetId));
      }
      status.textContent = `Opened “${session.title}” · ${session.bpm} BPM · ${tuningById(session.tuning).label}. The audio is not in the save — import the beat and re-record the take.`;
    }

    // ------------------------------------------------------------- bounce --
    /**
     * Render the whole session offline through the same chain and hand back a
     * WAV. Offline so the bounce is not coloured by what the tab is doing.
     */
    async function bounce({ quiet = false } = {}) {
      if (!state.beat && !state.vocal) {
        if (!quiet) status.textContent = 'There is nothing to bounce yet — import a beat or record a take.';
        return null;
      }
      const Offline = typeof window !== 'undefined' ? window.OfflineAudioContext || window.webkitOfflineAudioContext : null;
      if (!Offline) {
        if (!quiet) status.textContent = 'Offline rendering is not available in this browser.';
        return null;
      }
      try {
        const sampleRate = ctx?.sampleRate || 44100;
        // A 432 Hz bounce is varispeed: the sources run slower, so the render
        // has to be longer or the tail is cut off.
        const ratio = tuningRatio(state.tuningId);
        const length = Math.max(1, Math.ceil(((duration() || 1) / ratio) * sampleRate));
        const offline = new Offline(2, length, sampleRate);
        const master = offline.createGain();
        master.gain.value = 0.9;
        const limiter = offline.createDynamicsCompressor();
        limiter.threshold.value = -2;
        limiter.ratio.value = 20;
        master.connect(limiter);
        limiter.connect(offline.destination);

        const beatBus = offline.createGain();
        beatBus.gain.value = 0.85;
        beatBus.connect(master);

        const vocal = buildVocalChain(offline, state.chain);
        vocal.dry.connect(master);
        vocal.wet.connect(master);

        if (state.beat) {
          const source = offline.createBufferSource();
          source.buffer = state.beat.buffer;
          source.playbackRate.value = ratio;
          source.connect(beatBus);
          source.start(0);
        }
        if (state.vocal) {
          const source = offline.createBufferSource();
          source.buffer = state.vocal.buffer;
          source.playbackRate.value = ratio;
          source.connect(vocal.bus);
          source.start(0);
        }

        if (!quiet) status.textContent = 'Bouncing the mix offline…';
        const rendered = await offline.startRendering();
        const left = rendered.getChannelData(0);
        const right = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : left;
        const wav = encodeWav({ channels: [left, right], sampleRate: rendered.sampleRate });
        const blob = new Blob([wav], { type: 'audio/wav' });
        const name = `${(titleInput.value || 'studio-808-session').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'session'}.wav`;
        if (state.bounced?.url) URL.revokeObjectURL(state.bounced.url);
        const url = URL.createObjectURL(blob);
        state.bounced = { url, name, bytes: blob.size, durationSeconds: rendered.duration, peaks: decodePeaks(left, 64), channels: rendered.numberOfChannels };
        downloadHost.innerHTML = '';
        downloadHost.appendChild(h('a', { class: 'w-console-download', href: url, download: name, text: `Download ${name}` }));
        if (!quiet) status.textContent = `Bounced ${formatClock(rendered.duration)} · ${(blob.size / 1048576).toFixed(1)} MB WAV. Download it, or save the session.`;
        return state.bounced;
      } catch (error) {
        if (!quiet) status.textContent = `The bounce failed${error?.message ? `: ${error.message}` : ''}. Try again.`;
        return null;
      }
    }

    // ------------------------------------------------------------ self-test --
    /**
     * Exercise the whole record path with the synthetic device: stream,
     * MediaRecorder, the encoded blob, decodeAudioData, the vocal lane, the
     * transport through the live chain, and a bounce that includes the take.
     * It cannot test the machine's microphone, permission prompt or codec.
     */
    async function runSelfTest() {
      keysPreview.stop();
      beatPreview.stop();
      previewSelfTesting = true;
      const lines = [];
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const check = (ok, label, detail = '') => {
        lines.push({ ok: !!ok, label, detail });
        return !!ok;
      };
      try {
        check(!!ensureAudio(), 'audio graph', ctx ? `${ctx.sampleRate} Hz` : 'Web Audio unavailable');
        const synthetic = syntheticMicStream(ctx);
        let take = null;
        try {
          take = await recordTake({ getStream: async () => synthetic, durationMs: 1200 });
        } finally {
          synthetic.getTracks().forEach((track) => track.stop());
        }
        check(!!take, 'stream → MediaRecorder → decode', take ? `${take.buffer.duration.toFixed(2)}s · ${take.codec || 'browser default codec'}` : 'no take');
        if (take) {
          applyTake(take);
          const loud = take.peaks.filter((peak) => peak > 0.01).length;
          check(loud > 0, 'take → vocal lane', `${loud} loud buckets of ${take.peaks.length}`);
          applyChain();
          playTransport();
          await wait(900);
          const advanced = state.playing && state.offset > 0;
          stopTransport();
          check(advanced, 'lane → transport through the chain', `${formatClock(advanced ? 0.9 : 0)} played`);
          const bounced = await bounce({ quiet: true });
          check(!!bounced && bounced.bytes > 1000, 'chain → offline WAV bounce', bounced ? `${(bounced.bytes / 1024).toFixed(0)} kB · ${bounced.channels} ch` : 'no bounce');
        }
      } catch (error) {
        check(false, 'record path', error?.message || error?.name || micErrorText(error));
      }
      previewSelfTesting = false;
      const summary = selfTestSummary(lines);
      status.textContent = summary.text;
      overlay.dataset.selftest = summary.ok ? 'pass' : 'fail';
      state.lastSelfTest = { ...summary, lines };
      return state.lastSelfTest;
    }

    // ------------------------------------------------------------- release --
    // The desk is built further down, next to the sheet it fills; nothing here
    // may touch those bindings before they exist.
    function openRelease() {
      if (releaseState.done || !channels.length) return;
      if (!state.beat && !state.vocal) {
        status.textContent = 'A record needs a beat or a take before it can be released.';
        return;
      }
      releaseSheet.hidden = false;
      if (!releaseTitle.value.trim()) releaseTitle.value = titleInput.value.trim() || 'Untitled bounce';
      const picked = genres.find((genre) => genre.id === releaseState.genre) || genres[0];
      releasedLine(picked);
      paintChips();
      releaseTitle.focus();
      releaseTitle.select();
    }

    function releasedLine(picked) {
      const path = channels.find((channel) => channel.id === releaseState.channel);
      releaseLine.textContent = [picked?.line, path?.line].filter(Boolean).join(' ');
    }

    let uploadTimer = null;
    function confirmRelease() {
      if (releaseState.done || uploadTimer !== null) return;
      if (!state.beat && !state.vocal) {
        releaseLine.textContent = 'Nothing is loaded to release.';
        return;
      }
      const record = studioSessionRecord({
        title: releaseTitle.value || titleInput.value,
        bpm: Number(bpmInput.value) || initial.bpm || 92,
        peaks: state.vocal?.peaks || state.beat?.peaks || [],
        chain: { presetId: state.presetId || 'dry', ...state.chain },
        recorded: !!state.vocal,
        durationSeconds: duration(),
        tuning: state.tuningId,
      });
      const payload = {
        title: record.title,
        bpm: record.bpm,
        signature: record.signature,
        genre: releaseState.genre,
        channel: releaseState.channel,
        recorded: record.recorded,
        durationSeconds: record.durationSeconds,
        chain: record.chain,
        notes: record.notes,
      };
      releaseConfirm.disabled = true;
      releaseConfirm.textContent = 'Uploading…';
      releaseLine.textContent = fiberConnected
        ? 'TGG Spectrum Wi-Fi · uploading 3× faster in game…'
        : 'Uploading to your in-game catalog…';
      uploadTimer = setTimeout(() => {
        uploadTimer = null;
        if (!overlay.isConnected || !root.isConnected) return;
        finishRelease(payload);
      }, studioUploadDelayMs(fiberConnected));
    }

    function finishRelease(payload) {
      const result = onRelease ? onRelease(payload) : null;
      if (!result || result.ok === false) {
        releaseConfirm.disabled = false;
        releaseConfirm.textContent = 'Release it';
        releaseLine.textContent = result?.reason || 'The release could not be written to the save.';
        return;
      }
      releaseState.done = true;
      titleInput.value = payload.title;
      releaseLine.textContent = result.line || `“${payload.title}” is out. It earns from the next night.`;
      releaseConfirm.disabled = true;
      releaseConfirm.textContent = 'Released ✓';
      if (offerVideo && qualifiesForVideo(result.track)) {
        releaseConfirm.after(h('button', {
          class: 'w-btn primary', type:'button', text:'Put on headphones · make a music video',
          'data-studio-video-launch':'',
          onclick: () => close({ videoTrack:result.track }),
        }));
      }
      releaseBtn.textContent = 'Released ✓';
      releaseBtn.disabled = true;
      [...genreRow.children, ...pathRow.children].forEach((node) => {
        node.disabled = true;
      });
      status.textContent = `${releaseLine.textContent} Royalties settle when the city day turns.`;
    }

    // -------------------------------------------------------------- rack ---
    function selectPreset(preset) {
      state.presetId = preset.id;
      state.chain = clampChain(preset);
      applyChain();
      refreshSliders();
      [...presetRow.children].forEach((node) => node.classList.toggle('on', node.dataset.preset === preset.id));
      if (state.vocal) vocalLine.textContent = `Vocal take · ${formatClock(state.vocal.buffer.duration)} · ${preset.id} chain`;
      status.textContent = `${preset.label} — ${preset.line}`;
    }

    function refreshSliders() {
      sliderRow.querySelectorAll('input[type=range]').forEach((input) => {
        input.value = String(state.chain[input.dataset.key]);
        const readout = input.parentElement.querySelector('em');
        if (readout) readout.textContent = `${Number(state.chain[input.dataset.key]).toFixed(input.dataset.key === 'verb' ? 2 : 1)}${input.dataset.unit || ''}`;
      });
    }

    CHAIN_PRESETS.forEach((preset) => {
      presetRow.appendChild(
        h(
          'button',
          {
            class: `w-console-preset ${preset.id === (initial.chain?.presetId || 'dry') ? 'on' : ''}`,
            type: 'button',
            'data-preset': preset.id,
            title: preset.line,
            onclick: () => selectPreset(preset),
          },
          h('strong', { text: preset.label }),
        ),
      );
    });
    state.presetId = initial.chain?.presetId || 'dry';

    SLIDERS.forEach((slider) => {
      const readout = h('em', { text: '' });
      const input = h('input', {
        type: 'range',
        min: String(slider.min),
        max: String(slider.max),
        step: String(slider.step),
        value: String(state.chain[slider.key]),
        'data-key': slider.key,
        'data-unit': slider.unit,
        'aria-label': `${slider.label} ${slider.unit}`.trim(),
        oninput: (event) => {
          state.chain = clampChain({ ...state.chain, [slider.key]: Number(event.target.value) });
          applyChain();
          refreshSliders();
          // Touching a slider means the rack is no longer the stock preset.
          [...presetRow.children].forEach((node) => node.classList.remove('on'));
          state.presetId = 'custom';
        },
      });
      sliderRow.appendChild(h('label', { class: 'w-console-slider' }, h('span', { text: slider.label }), input, readout));
    });

    const downloadHost = h('div', { class: 'w-console-download-host' });

    // ------------------------------------------------------------ release ---
    // A bounce is a record waiting for three decisions: a title, a genre and who
    // holds the master. The console asks for them once, then hands the release to
    // the same portfolio every other record lives in.
    const genres = Array.isArray(release?.genres) ? release.genres : [];
    const channels = Array.isArray(release?.channels) ? release.channels : [];
    const releaseState = { genre: genres[0]?.id || null, channel: channels[0]?.id || 'independent', done: false };
    const releaseTitle = h('input', {
      class: 'w-console-title-input',
      type: 'text',
      maxlength: '48',
      value: '',
      placeholder: 'Name the record',
      'aria-label': 'Release title',
    });
    const genreRow = h('div', { class: 'w-console-chips', role: 'group', 'aria-label': 'Genre' });
    const pathRow = h('div', { class: 'w-console-chips', role: 'group', 'aria-label': 'Royalty path' });
    const releaseLine = h('p', { class: 'w-console-release-line', 'aria-live': 'polite', text: '' });
    const releaseConfirm = h('button', { class: 'w-btn primary', type: 'button', text: 'Release it', onclick: () => confirmRelease() });

    function paintChips() {
      [...genreRow.children].forEach((node) => {
        const on = node.dataset.genre === releaseState.genre;
        node.classList.toggle('on', on);
        node.setAttribute('aria-pressed', String(on));
      });
      [...pathRow.children].forEach((node) => {
        const on = node.dataset.channel === releaseState.channel;
        node.classList.toggle('on', on);
        node.setAttribute('aria-pressed', String(on));
      });
    }

    genres.forEach((genre) => {
      genreRow.appendChild(
        h('button', {
          class: 'w-console-chip',
          type: 'button',
          text: genre.label,
          title: genre.line || '',
          'data-genre': genre.id,
          'aria-pressed': 'false',
          onclick: () => {
            if (releaseState.done) return;
            releaseState.genre = genre.id;
            paintChips();
            if (!releaseState.done) releaseLine.textContent = genre.line || '';
          },
        }),
      );
    });
    channels.forEach((channel) => {
      pathRow.appendChild(
        h('button', {
          class: 'w-console-chip',
          type: 'button',
          'data-channel': channel.id,
          'aria-pressed': 'false',
          text: channel.label,
          title: channel.line || '',
          onclick: () => {
            if (releaseState.done) return;
            releaseState.channel = channel.id;
            paintChips();
            releaseLine.textContent = channel.line || '';
          },
        }),
      );
    });
    const releaseSheet = h(
      'section',
      { class: 'w-console-release', hidden: true, 'aria-label': 'Release this bounce' },
      h('div', { class: 'w-console-rack-head' }, h('strong', { text: 'RELEASE' }), h('span', { class: 'w-kicker', text: 'to the city' })),
      h('label', { class: 'w-console-release-field' }, h('span', { text: 'Title' }), releaseTitle),
      h('div', { class: 'w-console-release-row' }, h('span', { text: 'Genre' }), genreRow),
      h('div', { class: 'w-console-release-row' }, h('span', { text: 'Royalty path' }), pathRow),
      h('div', { class: 'w-console-release-actions' }, releaseLine, releaseConfirm),
    );

    overlay.append(
      h(
        'div',
        { class: 'w-console-modal' },
        h(
          'div',
          { class: 'w-console-head' },
          h(
            'div',
            {},
            h('span', { class: 'w-kicker', text: 'STUDIO 808 · CONTROL ROOM · TGG STUDIO' }),
            h('div', { class: 'w-console-title' }, titleInput, closeBtn),
          ),
          h('div', { class: 'w-console-transport' }, playBtn, clock, loopBtn, h('label', { class: 'w-console-bpm-label' }, h('span', { text: 'BPM' }), bpmInput), tuningRow),
          h('label', { class: 'w-console-timeline-row' }, h('span', { text: 'Timeline' }), timeline),
        ),
        h(
          'div',
          { class: 'w-console-body' },
          h(
            'div',
            { class: 'w-console-lanes' },
            h(
              'section',
              { class: 'w-console-lane' },
              h('div', { class: 'w-console-lane-head' }, h('strong', { text: 'BEAT' }), beatLine, h('span', { class: 'w-console-spacer' }), importBtn),
              beatCanvas,
            ),
            h(
              'section',
              { class: 'w-console-lane' },
              h(
              'div',
              { class: 'w-console-lane-head' },
              h('strong', { text: 'VOCAL' }),
              vocalLine,
              monitorBtn,
              checkBtn,
              recordBtn,
            ),
              vocalCanvas,
              meter,
            ),
          ),
          h(
            'section',
            { class: 'w-console-rack' },
            h('div', { class: 'w-console-rack-head' }, h('strong', { text: 'CHAIN' }), h('span', { class: 'w-kicker', text: 'live on the vocal bus' })),
            presetRow,
            sliderRow,
          ),
        ),
        keysPreview.root,
        beatPreview.root,
        releaseSheet,
        h('div', { class: 'w-console-tuning-row' }, tuningLine, sessionSelect, saveSessionBtn),
        h('div', { class: 'w-console-foot' }, status, downloadHost, h('span', { class: 'w-console-spacer' }), selfTestBtn, bounceBtn, releaseBtn),
        h('p', {
          class: 'w-console-hint',
          text: 'Your files stay in this tab. Import a beat, record a take, shape it, bounce a WAV — nothing leaves your device. Release it in game and it joins your catalog, with royalties settled each night.',
        }),
      ),
    );

    // Space is the transport in here; it must not reach the car's brake.
    function onKey(event) {
      if (event.code === 'Space' && !event.target.closest('input, button, textarea')) {
        event.preventDefault();
        event.stopPropagation();
        toggleTransport();
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        close(null);
      }
    }
    window.addEventListener('keydown', onKey, true);

    function teardown() {
      keysPreview.dispose();
      beatPreview.dispose();
      if (uploadTimer !== null) clearTimeout(uploadTimer);
      uploadTimer = null;
      window.removeEventListener('keydown', onKey, true);
      if (typeof window !== 'undefined' && window.__STUDIO_CONSOLE__ === consoleHandle) delete window.__STUDIO_CONSOLE__;
      stopTransport();
      stopTake();
      closeMic();
      if (state.bounced?.url) URL.revokeObjectURL(state.bounced.url);
      overlay.remove();
    }

    function close(result) {
      teardown();
      resolve(result);
    }

    bounceBtn.disabled = true;
    releaseBtn.disabled = true;
    paintPosition(0);
    paintTuning();
    paintSessionSelect();
    // The console is a modal in its own layer: a cutscene, the Atlas or the
    // timeline editor left open behind it can sit above this panel, so a real
    // pointer would hit the card instead of the fader. Close them on open.
    for (const node of document.querySelectorAll('.tgg-cine, .w-mystic-root, .tgg-timeline')) {
      node.remove();
    }
    root.appendChild(overlay);
    status.textContent = 'Import a beat or a song to start. WAV, MP3, M4A, OGG and FLAC all decode.';
    // Handles for an acceptance run: the self-test can be driven and read from
    // the page without clicking, and the console removes them on close.
    const consoleHandle = {
      runSelfTest,
      openRelease,
      confirmRelease,
      release: () => ({ ...releaseState }),
      get report() {
        return state.lastSelfTest;
      },
      get state() {
        return state;
      },
    };
    if (typeof window !== 'undefined' && window.location?.hash === '#debug') window.__STUDIO_CONSOLE__ = consoleHandle;
    if (selfTest) setTimeout(() => runSelfTest(), 350);
  });
}
