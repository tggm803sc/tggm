/**
 * TGG Studio — the console's arithmetic.
 *
 * Everything here is pure so the parts of a DAW that are easy to get wrong —
 * waveform buckets, gain staging, the WAV header, what a saved session says —
 * are testable without an AudioContext, a microphone or a browser.
 *
 * The console itself (`game/studio-console-ui.js`) owns the Web Audio graph and
 * the canvas; this module owns the numbers it draws and the file it bounces.
 */

/** A session import is a song, not a sample pack. */
export const MAX_IMPORT_BYTES = 40 * 1024 * 1024;

export const AUDIO_ACCEPT = 'audio/*,.wav,.mp3,.m4a,.aac,.ogg,.flac,.webm';

/**
 * The two tunings the room runs at. 440 is concert pitch and changes nothing;
 * 432 runs the whole desk slightly slower and lower. It is a real varispeed, so
 * the session gets softer in pitch and a little longer in time — the line says
 * so rather than pretending a sample can be retuned for free.
 */
export const TUNINGS = [
  { id: '440', hz: 440, label: '440 Hz', line: 'Concert pitch. The desk plays at the tempo it was cut at.' },
  { id: '432', hz: 432, label: '432 Hz', line: 'A softer A: 1.8% slower and lower across the whole desk.' },
];

export function tuningById(id) {
  return TUNINGS.find((tuning) => tuning.id === String(id)) || TUNINGS[0];
}

/** The varispeed ratio for a tuning: 1 at 440 Hz, below 1 at 432 Hz. */
export function tuningRatio(id) {
  return Math.round((tuningById(id).hz / 440) * 10000) / 10000;
}

/**
 * Vocal chains, in the order a producer reaches for them.
 * `gainDb` is input trim, `lowDb`/`highDb` are shelves at 180 Hz / 6 kHz,
 * `comp` is the compressor's threshold in dB, `verb` is the wet mix.
 */
export const CHAIN_PRESETS = [
  // `comp` is the compressor threshold in dB: the lower it sits, the harder the
  // voice is squeezed, which is why every working preset is negative.
  { id: 'dry', label: 'Dry', line: 'Straight off the mic. Nothing to hide behind.', gainDb: 0, lowDb: 0, highDb: 0, comp: 0, verb: 0 },
  { id: 'air', label: 'Air', line: 'Top shelf up. Good for a hook, thin on a verse.', gainDb: 1, lowDb: -1, highDb: 4, comp: -12, verb: 0.12 },
  { id: 'warm', label: 'Warm', line: 'Weight under the voice. Otis would ask what you took out.', gainDb: 0, lowDb: 3, highDb: -1, comp: -18, verb: 0.18 },
  { id: 'glue', label: 'Glue', line: 'Compressed until it sits in the beat. Watch the sibilance.', gainDb: 2, lowDb: 1, highDb: 0, comp: -28, verb: 0.1 },
  { id: 'room', label: 'Room', line: 'Studio 808’s own tail. It is a small room and it knows it.', gainDb: 0, lowDb: 0, highDb: 1, comp: -14, verb: 0.34 },
];

const CHAIN_LIMITS = {
  gainDb: [-24, 24],
  lowDb: [-18, 18],
  highDb: [-18, 18],
  comp: [-60, 0],
  verb: [0, 1],
};

export function dbToGain(db) {
  const value = Number(db);
  if (!Number.isFinite(value)) return 1;
  return 10 ** (value / 20);
}

export function gainToDb(gain) {
  const value = Number(gain);
  if (!Number.isFinite(value) || value <= 0) return -60;
  return 20 * Math.log10(value);
}

/** Keep one chain inside the sliders' own range, whatever the caller sent. */
export function clampChain(chain = {}) {
  const out = {};
  for (const [key, [min, max]] of Object.entries(CHAIN_LIMITS)) {
    const value = Number(chain?.[key]);
    out[key] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;
  }
  return out;
}

export function presetById(id) {
  return CHAIN_PRESETS.find((preset) => preset.id === id) || CHAIN_PRESETS[0];
}

/**
 * Peak envelope for a canvas. Empty input is an empty envelope, never NaN:
 * a silent or undecodable file must draw a flat line, not a broken one.
 */
export function decodePeaks(samples, buckets = 320) {
  const count = Math.max(1, Math.floor(Number(buckets) || 1));
  const peaks = new Array(count).fill(0);
  const length = samples?.length || 0;
  if (!length) return peaks;
  const stride = length / count;
  for (let bucket = 0; bucket < count; bucket += 1) {
    const start = Math.floor(bucket * stride);
    const end = Math.min(length, Math.floor((bucket + 1) * stride));
    let peak = 0;
    for (let index = start; index < end; index += 1) {
      const value = Math.abs(samples[index] || 0);
      if (value > peak) peak = value;
    }
    peaks[bucket] = Math.min(1, peak);
  }
  return peaks;
}

/** A short, stable fingerprint of an envelope; used to name and compare takes. */
export function peakSignature(peaks = []) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < peaks.length; index += 1) {
    hash ^= Math.round((peaks[index] || 0) * 255);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).slice(0, 8).padStart(8, '0');
}

/** Seconds as a studio clock: m:ss.d, the way a transport shows it. */
export function formatClock(seconds) {
  // Count in tenths so 61.9 does not become 1:01.8 through float subtraction.
  const tenths = Math.round(Math.max(0, Number(seconds) || 0) * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = tenths - minutes * 600;
  return `${minutes}:${String(Math.floor(rest / 10)).padStart(2, '0')}.${rest % 10}`;
}

/** A title that is never blank and never longer than the release field. */
export function sessionTitle(input, fallback = 'Studio 808 — Session') {
  const clean = String(input ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  return clean.slice(0, 48);
}

/** The line the Records tab shows for a bounced session. */
export function sessionNotes({ chain, recorded = false, durationSeconds = 0 } = {}) {
  const preset = presetById(chain?.presetId) || CHAIN_PRESETS[0];
  const parts = [`${preset.label} chain`];
  if (recorded) parts.push('vocal take recorded');
  else parts.push('beat only');
  parts.push(`${Math.round(Number(durationSeconds) || 0)}s`);
  return parts.join(' · ');
}

/**
 * 16-bit PCM WAV. Interleaved, little-endian, one header — the format every
 * player and every DAW accepts, so a bounce is not trapped in the browser.
 */
export function encodeWav({ channels = [], sampleRate = 44100 } = {}) {
  const rate = Math.max(8000, Math.floor(Number(sampleRate) || 44100));
  const list = (Array.isArray(channels) ? channels : [channels]).filter(Boolean);
  const frames = list.reduce((longest, channel) => Math.max(longest, channel.length || 0), 0);
  const channelCount = Math.max(1, list.length);
  const dataBytes = frames * channelCount * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeText = (offset, text) => {
    for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index));
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channelCount * 2, true);
  view.setUint16(32, channelCount * 2, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataBytes, true);
  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      const sample = list[channel]?.[frame] || 0;
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }
  return buffer;
}

/** How the console reads an imported file back to the player. */
export function importLine({ name, durationSeconds, sampleRate, channels } = {}) {
  return `${name || 'Import'} · ${formatClock(durationSeconds)} · ${Math.round((Number(sampleRate) || 0) / 100) / 10} kHz · ${channels === 1 ? 'mono' : 'stereo'}`;
}

/**
 * One line per stage of the record path, and the verdict the console shows.
 * Pure so the self-test's own reporting can be tested without a browser.
 */
export function selfTestSummary(lines = []) {
  const passed = lines.filter((line) => line.ok).length;
  const total = lines.length;
  const failed = lines.filter((line) => !line.ok);
  return {
    ok: total > 0 && failed.length === 0,
    passed,
    total,
    text: failed.length
      ? `Self-test failed at ${failed.map((line) => line.label).join(', ')}`
      : `Self-test passed · ${passed}/${total} stages · synthetic mic, real MediaRecorder`,
  };
}

/** The session record a bounce saves: no payout, so it cannot be farmed. */
export function studioSessionRecord({
  title,
  bpm = 92,
  peaks = [],
  chain = {},
  recorded = false,
  durationSeconds = 0,
  tuning = '440',
  at = Date.now(),
} = {}) {
  const preset = presetById(chain?.presetId);
  const pitch = tuningById(tuning);
  return {
    id: `session-${at.toString(36)}`,
    title: sessionTitle(title),
    bpm: Math.max(40, Math.min(220, Math.round(Number(bpm) || 92))),
    pattern: null,
    status: 'session',
    notes: sessionNotes({ chain, recorded, durationSeconds }),
    chain: { presetId: preset.id, ...clampChain({ ...preset, ...chain }) },
    recorded: !!recorded,
    tuning: pitch.id,
    durationSeconds: Math.max(0, Math.round((Number(durationSeconds) || 0) * 10) / 10),
    signature: peakSignature(peaks),
    createdAt: at,
  };
}
