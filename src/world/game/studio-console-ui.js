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
import {
  AUDIO_ACCEPT,
  CHAIN_PRESETS,
  MAX_IMPORT_BYTES,
  clampChain,
  dbToGain,
  decodePeaks,
  encodeWav,
  formatClock,
  importLine,
  presetById,
  selfTestSummary,
  studioSessionRecord,
} from '../studio-console.js';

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

export function mountStudioConsole({ root, initial = {}, onSave = null, capture = null, selfTest = false } = {}) {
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
    const saveBtn = h('button', { class: 'w-btn primary', type: 'button', text: 'Save session', onclick: () => saveSession() });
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

    // ------------------------------------------------------------- lanes ---
    const beatCanvas = h('canvas', { class: 'w-console-lane-canvas', 'aria-label': 'Beat waveform' });
    const vocalCanvas = h('canvas', { class: 'w-console-lane-canvas', 'aria-label': 'Vocal waveform' });
    const beatLine = h('span', { class: 'w-console-lane-sub', text: 'No beat loaded' });
    const vocalLine = h('span', { class: 'w-console-lane-sub', text: 'No take recorded' });
    const fileInput = h('input', { class: 'w-console-file', type: 'file', accept: AUDIO_ACCEPT, 'aria-label': 'Import a beat or song', onchange: (event) => importFile(event.target.files?.[0]) });
    const importBtn = h('button', { class: 'w-btn', type: 'button', text: 'Import beat / song', onclick: () => fileInput.click() });
    const recordBtn = h('button', { class: 'w-btn', type: 'button', text: '● Record vocal', 'aria-label': 'Record a vocal take', onclick: () => toggleRecord() });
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

    const state = {
      chain,
      beat: null,
      vocal: null,
      playing: false,
      loop: false,
      recording: false,
      startedAt: 0,
      offset: 0,
      raf: 0,
      meterRaf: 0,
      saving: false,
      bounced: null,
      // The record path's dependencies, injectable so a self-test can run it
      // without a microphone and an acceptance run can drive it headlessly.
      capture: typeof capture === 'function' ? capture : null,
      autoStopMs: 0,
      recordResolve: null,
      codec: null,
      lastSelfTest: null,
    };

    // ------------------------------------------------------------ audio ----
    let ctx = null;
    let graph = null;
    let beatSource = null;
    let vocalSource = null;
    let micStream = null;
    let recorder = null;
    let micAnalyser = null;
    let recordDone = null;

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

        const vocalBus = ctx.createGain();
        const low = ctx.createBiquadFilter();
        low.type = 'lowshelf';
        low.frequency.value = 180;
        const high = ctx.createBiquadFilter();
        high.type = 'highshelf';
        high.frequency.value = 6000;
        const comp = ctx.createDynamicsCompressor();
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.006;
        comp.release.value = 0.18;
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        const convolver = ctx.createConvolver();
        convolver.buffer = roomImpulse(ctx);
        vocalBus.connect(low);
        low.connect(high);
        high.connect(comp);
        comp.connect(dry);
        comp.connect(convolver);
        convolver.connect(wet);
        dry.connect(master);
        wet.connect(master);
        graph = { master, beatBus, vocalBus, low, high, comp, dry, wet };
        applyChain();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    /** Write the rack into the live graph — this is what makes it real time. */
    function applyChain() {
      if (!graph) return;
      const now = ctx.currentTime;
      graph.vocalBus.gain.setTargetAtTime(dbToGain(state.chain.gainDb), now, 0.02);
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
      if (!state.beat && !state.vocal) {
        status.textContent = 'Nothing to play yet — import a beat or record a take.';
        return;
      }
      if (!ensureAudio()) return;
      stopTransport(true);
      const startAt = ctx.currentTime + 0.06;
      const offset = Math.min(state.offset, Math.max(0, duration() - 0.01));
      state.startedAt = startAt - offset;
      if (state.beat) {
        beatSource = ctx.createBufferSource();
        beatSource.buffer = state.beat.buffer;
        beatSource.loop = state.loop;
        beatSource.connect(graph.beatBus);
        beatSource.start(startAt, offset);
      }
      if (state.vocal) {
        vocalSource = ctx.createBufferSource();
        vocalSource.buffer = state.vocal.buffer;
        vocalSource.loop = state.loop;
        vocalSource.connect(graph.vocalBus);
        vocalSource.start(startAt, Math.min(offset, Math.max(0, state.vocal.buffer.duration - 0.01)));
      }
      state.playing = true;
      playBtn.textContent = '■ Stop';
      tick();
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
      if (state.playing) {
        state.offset = keepOffset ? state.offset : 0;
      }
      state.playing = false;
      playBtn.textContent = '▶ Play';
      if (state.raf) cancelAnimationFrame(state.raf);
      state.raf = 0;
      if (!keepOffset) {
        clock.textContent = formatClock(0);
        paintAll(0);
      }
    }

    function tick() {
      if (!state.playing) return;
      const elapsed = Math.max(0, ctx.currentTime - state.startedAt);
      const total = duration() || 1;
      const played = state.loop ? (elapsed % total) / total : Math.min(1, elapsed / total);
      state.offset = state.loop ? elapsed % total : Math.min(elapsed, total);
      clock.textContent = formatClock(state.offset);
      paintAll(played);
      if (!state.loop && elapsed >= total) {
        stopTransport();
        state.offset = 0;
        return;
      }
      state.raf = requestAnimationFrame(tick);
    }

    function toggleLoop() {
      state.loop = !state.loop;
      loopBtn.textContent = state.loop ? 'Loop on' : 'Loop off';
      loopBtn.setAttribute('aria-pressed', String(state.loop));
      if (beatSource) beatSource.loop = state.loop;
      if (vocalSource) vocalSource.loop = state.loop;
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
        paintAll(0);
        status.textContent = 'Beat loaded. Press play, or record over it.';
        recordBtn.disabled = false;
        bounceBtn.disabled = false;
        // A beat-only session is still a session: it can be named and kept.
        saveBtn.disabled = false;
        if (!titleInput.value.trim()) titleInput.value = file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 48);
      } catch (error) {
        status.textContent = `Could not decode ${file.name}. Try a WAV, MP3, M4A or OGG file.`;
        // The console must not die on a bad file.
        void error;
      }
    }

    // ---------------------------------------------------------- recording --
    /**
     * A fake device: the console's own oscillator through a
     * MediaStreamDestination. It is a real MediaStream, so MediaRecorder,
     * the blob, the decode and the lane are the same code a microphone uses —
     * only the source differs.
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

    /** The injected capture, or the machine's microphone; null means neither. */
    async function acquireMic() {
      if (state.capture) return state.capture(ctx);
      const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
      if (!media?.getUserMedia) return null;
      return media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    }

    async function toggleRecord() {
      if (state.recording) {
        stopRecording();
        return;
      }
      await startRecording();
    }

    async function startRecording() {
      if (state.recording || !ensureAudio()) return false;
      const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
      if (!state.capture && !media?.getUserMedia) {
        status.textContent = 'No microphone API here — open the console in a current browser to record.';
        return false;
      }
      try {
        micStream = await acquireMic();
      } catch {
        micStream = null;
      }
      if (!micStream) {
        status.textContent = state.capture
          ? 'The injected capture device produced no stream.'
          : 'Microphone permission was declined, so the take cannot start.';
        return false;
      }
      const source = ctx.createMediaStreamSource(micStream);
      micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 1024;
      source.connect(micAnalyser);
      // Monitoring is deliberately off: the mic is not connected to the master
      // bus, so an open microphone cannot feed back through the speakers.
      const chunks = [];
      try {
        recorder = new MediaRecorder(micStream);
      } catch {
        recorder = null;
      }
      if (!recorder) {
        status.textContent = 'This browser cannot encode a recording (MediaRecorder missing).';
        releaseMic();
        return false;
      }
      recordDone = new Promise((resolve) => {
        state.recordResolve = resolve;
      });
      const codecReady = new Promise((resolve) => {
        // The negotiated codec is only readable once the recorder is running.
        recorder.addEventListener('start', () => {
          state.codec = recorder.mimeType || null;
          resolve();
        }, { once: true });
      });
      recorder.addEventListener('dataavailable', (event) => {
        if (event.data?.size) chunks.push(event.data);
      });
      recorder.addEventListener('stop', async () => {
        releaseMic();
        const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' });
        if (!blob.size) {
          status.textContent = 'The take came back empty — check the microphone and try again.';
          state.recordResolve?.();
          return;
        }
        status.textContent = 'Finishing the take…';
        try {
          const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
          const mono = new Float32Array(buffer.length);
          for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
            const data = buffer.getChannelData(channel);
            for (let index = 0; index < data.length; index += 1) mono[index] += data[index] / buffer.numberOfChannels;
          }
          state.vocal = { buffer, blob, peaks: decodePeaks(mono, LANE_BUCKETS), name: 'Vocal take' };
          vocalLine.textContent = `Vocal take · ${formatClock(buffer.duration)} · ${state.presetId} chain`;
          paintAll(0);
          status.textContent = 'Take recorded. It plays through the rack — try the presets.';
          saveBtn.disabled = false;
        } catch {
          status.textContent = 'The take recorded but could not be decoded back into the session.';
        } finally {
          state.recordResolve?.();
          state.recordResolve = null;
        }
      });
      recorder.start();
      // Wait a beat for the recorder to settle so the take reports the codec it
      // actually negotiated, not the browser's default guess.
      await Promise.race([codecReady, new Promise((resolve) => setTimeout(resolve, 600))]);
      state.recording = true;
      recordBtn.textContent = '■ Stop recording';
      recordBtn.classList.add('recording');
      status.textContent = state.capture ? 'Recording from the injected device.' : 'Recording. The meter shows the room, not the mix.';
      meterLoop();
      // Cutting a first take with no beat loaded has nothing to play along to;
      // starting the transport would only replace the recording status with
      // "nothing to play".
      if (!state.playing && (state.beat || state.vocal)) playTransport();
      if (state.autoStopMs) setTimeout(() => stopRecording(), state.autoStopMs);
      return true;
    }

    function releaseMic() {
      state.recording = false;
      recordBtn.textContent = '● Record vocal';
      recordBtn.classList.remove('recording');
      if (state.meterRaf) cancelAnimationFrame(state.meterRaf);
      state.meterRaf = 0;
      meterFill.style.width = '0%';
      micAnalyser = null;
      if (micStream) {
        micStream.getTracks().forEach((track) => track.stop());
        micStream = null;
      }
    }

    function stopRecording() {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      else releaseMic();
    }

    function meterLoop() {
      if (!micAnalyser) return;
      const data = new Uint8Array(micAnalyser.fftSize);
      const step = () => {
        if (!micAnalyser) return;
        micAnalyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let index = 0; index < data.length; index += 1) {
          peak = Math.max(peak, Math.abs(data[index] - 128) / 128);
        }
        meterFill.style.width = `${Math.round(Math.min(1, peak * 1.6) * 100)}%`;
        state.meterRaf = requestAnimationFrame(step);
      };
      state.meterRaf = requestAnimationFrame(step);
    }

    // ------------------------------------------------------------- bounce --
    async function bounce({ quiet = false } = {}) {
      if (!state.beat && !state.vocal) {
        status.textContent = 'There is nothing to bounce yet.';
        return;
      }
      const Offline = typeof window !== 'undefined' ? window.OfflineAudioContext || window.webkitOfflineAudioContext : null;
      if (!Offline) {
        status.textContent = 'Offline rendering is not available in this browser.';
        return;
      }
      const sampleRate = ctx?.sampleRate || 44100;
      const length = Math.max(1, Math.ceil((duration() || 1) * sampleRate));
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

      const vocalBus = offline.createGain();
      vocalBus.gain.value = dbToGain(state.chain.gainDb);
      const low = offline.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 180;
      low.gain.value = state.chain.lowDb;
      const high = offline.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 6000;
      high.gain.value = state.chain.highDb;
      const comp = offline.createDynamicsCompressor();
      comp.threshold.value = state.chain.comp;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.006;
      comp.release.value = 0.18;
      const dry = offline.createGain();
      dry.gain.value = 1 - state.chain.verb * 0.5;
      const wet = offline.createGain();
      wet.gain.value = state.chain.verb;
      const convolver = offline.createConvolver();
      convolver.buffer = roomImpulse(offline);
      vocalBus.connect(low);
      low.connect(high);
      high.connect(comp);
      comp.connect(dry);
      comp.connect(convolver);
      convolver.connect(wet);
      dry.connect(master);
      wet.connect(master);

      if (state.beat) {
        const source = offline.createBufferSource();
        source.buffer = state.beat.buffer;
        source.connect(beatBus);
        source.start(0);
      }
      if (state.vocal) {
        const source = offline.createBufferSource();
        source.buffer = state.vocal.buffer;
        source.connect(vocalBus);
        source.start(0);
      }

      status.textContent = 'Bouncing the mix offline…';
      try {
        const rendered = await offline.startRendering();
        const left = rendered.getChannelData(0);
        const right = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : left;
        const wav = encodeWav({ channels: [left, right], sampleRate: rendered.sampleRate });
        const blob = new Blob([wav], { type: 'audio/wav' });
        const name = `${(titleInput.value || 'studio-808-session').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'session'}.wav`;
        const url = URL.createObjectURL(blob);
        state.bounced = { url, name, bytes: blob.size, durationSeconds: rendered.duration, peaks: decodePeaks(left, 64), channels: rendered.numberOfChannels };
        const link = h('a', { class: 'w-console-download', href: url, download: name, text: `Download ${name}` });
        downloadHost.innerHTML = '';
        downloadHost.appendChild(link);
        if (!quiet) status.textContent = `Bounced ${formatClock(rendered.duration)} · ${(blob.size / 1048576).toFixed(1)} MB WAV. Download it, or save the session.`;
        return state.bounced;
      } catch {
        status.textContent = 'The bounce failed. Try a shorter beat or reload the console.';
        return null;
      }
    }

    // ------------------------------------------------------------ self-test --
    /**
     * Exercise the whole record path with a synthetic device: capture stream,
     * MediaRecorder, the encoded blob, decodeAudioData, the vocal lane, the
     * transport through the live chain and an offline bounce that includes the
     * take. What it cannot test is the machine's own microphone permission,
     * device and codec — that needs real hardware.
     */
    async function runSelfTest() {
      const lines = [];
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const check = (ok, label, detail = '') => {
        lines.push({ ok: !!ok, label, detail });
        return !!ok;
      };
      const wasCapture = state.capture;
      const wasAuto = state.autoStopMs;
      state.capture = (context) => syntheticMicStream(context);
      state.autoStopMs = 1500;
      try {
        check(!!ensureAudio(), 'audio graph', ctx ? `${ctx.sampleRate} Hz` : 'Web Audio unavailable');
        const started = await startRecording();
        check(started && state.recording, 'capture stream → MediaRecorder', state.codec || recorder?.mimeType || 'browser default codec');
        if (recordDone) await Promise.race([recordDone, wait(15000)]);
        const took = !!state.vocal;
        check(took, 'chunks → decodeAudioData', took ? `${state.vocal.buffer.duration.toFixed(2)}s take` : 'no take decoded');
        const loud = state.vocal ? state.vocal.peaks.filter((peak) => peak > 0.01).length : 0;
        check(loud > 0, 'take → vocal lane', `${loud} loud buckets of ${state.vocal?.peaks.length || 0}`);
        if (took) {
          applyChain();
          playTransport();
          await wait(900);
          const advanced = state.playing && state.offset > 0;
          stopTransport();
          check(advanced, 'lane → transport through the chain', `${formatClock(advanced ? 0.9 : 0)} played`);
          const bounced = await bounce({ quiet: true });
          check(!!bounced && bounced.bytes > 1000, 'chain → offline WAV bounce', bounced ? `${(bounced.bytes / 1024).toFixed(0)} kB · ${bounced.channels} ch` : 'no bounce');
        }
      } finally {
        if (state.recording) stopRecording();
        state.capture = wasCapture;
        state.autoStopMs = wasAuto;
      }
      const summary = selfTestSummary(lines);
      overlay.dataset.selftest = summary.ok ? 'pass' : 'fail';
      overlay.dataset.selftestReport = JSON.stringify(lines);
      status.textContent = summary.text;
      state.lastSelfTest = { ...summary, lines };
      return state.lastSelfTest;
    }

    // --------------------------------------------------------------- save --
    function saveSession() {
      if (state.saving) return;
      if (!state.beat && !state.vocal) {
        status.textContent = 'A session needs a beat or a take before it can be saved.';
        return;
      }
      const record = studioSessionRecord({
        title: titleInput.value,
        bpm: Number(bpmInput.value) || initial.bpm || 92,
        peaks: state.vocal?.peaks || state.beat?.peaks || [],
        chain: { presetId: state.presetId || 'dry', ...state.chain },
        recorded: !!state.vocal,
        durationSeconds: duration(),
      });
      const saved = onSave ? onSave(record) : null;
      status.textContent = saved === false
        ? 'The session could not be written to the save.'
        : `Saved “${record.title}” to your Sessions (${record.notes}).`;
      saveBtn.textContent = 'Saved ✓';
      saveBtn.disabled = true;
      state.saving = true;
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
    const fileHost = h('div', { class: 'w-console-file-host' }, fileInput);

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
          h('div', { class: 'w-console-transport' }, playBtn, clock, loopBtn, h('label', { class: 'w-console-bpm-label' }, h('span', { text: 'BPM' }), bpmInput)),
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
              h('div', { class: 'w-console-lane-head' }, h('strong', { text: 'BEAT' }), beatLine, h('span', { class: 'w-console-spacer' }), importBtn, fileHost),
              beatCanvas,
            ),
            h(
              'section',
              { class: 'w-console-lane' },
              h('div', { class: 'w-console-lane-head' }, h('strong', { text: 'VOCAL' }), vocalLine, h('span', { class: 'w-console-spacer' }), meter, recordBtn),
              vocalCanvas,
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
        h('div', { class: 'w-console-foot' }, status, downloadHost, h('span', { class: 'w-console-spacer' }), selfTestBtn, bounceBtn, saveBtn),
        h('p', {
          class: 'w-console-hint',
          text: 'Your files stay in this tab. Import a beat, record a take, shape it, bounce a WAV — nothing is uploaded.',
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
      window.removeEventListener('keydown', onKey, true);
      if (typeof window !== 'undefined' && window.__STUDIO_CONSOLE__ === consoleHandle) delete window.__STUDIO_CONSOLE__;
      stopTransport();
      if (state.recording) stopRecording();
      releaseMic();
      if (state.bounced?.url) URL.revokeObjectURL(state.bounced.url);
      overlay.remove();
    }

    function close(result) {
      teardown();
      resolve(result);
    }

    recordBtn.disabled = true;
    bounceBtn.disabled = true;
    saveBtn.disabled = true;
    paintAll(0);
    root.appendChild(overlay);
    status.textContent = 'Import a beat or a song to start. WAV, MP3, M4A, OGG and FLAC all decode.';
    // Handles for an acceptance run: the self-test can be driven and read from
    // the page without clicking, and the console removes them on close.
    const consoleHandle = {
      runSelfTest,
      get report() {
        return state.lastSelfTest;
      },
      get state() {
        return state;
      },
    };
    overlay.__selfTest = runSelfTest;
    if (typeof window !== 'undefined') window.__STUDIO_CONSOLE__ = consoleHandle;
    if (selfTest) setTimeout(() => runSelfTest(), 350);
  });
}
