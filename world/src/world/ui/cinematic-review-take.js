/** Local game-picture recorder: actual rendered frames, CPU WebP/VP8, and WebM; no microphone or uploads. */
export const REVIEW_TAKE_MS = 30_000;
export const REVIEW_TAKE_BYTES = 20 * 1024 * 1024;
export const REVIEW_TAKE_FPS = 10;
export const REVIEW_TAKE_DEADLINE_MS = 90_000;
const FRAME_RATE = REVIEW_TAKE_FPS;
const NOMINAL_FRAME_MS = Math.round(1000 / FRAME_RATE);
const bytes = (...values) => Uint8Array.of(...values);
const join = (parts) => {
  const output = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
  let at = 0;
  for (const part of parts) { output.set(part, at); at += part.byteLength; }
  return output;
};
function varSize(value) {
  let width = 1;
  while (value >= (2 ** (7 * width)) - 1) width++;
  const output = new Uint8Array(width);
  for (let at = width - 1; at >= 0; at--) { output[at] = value % 256; value = Math.floor(value / 256); }
  output[0] |= 1 << (8 - width);
  return output;
}
function unsigned(value) {
  const data = [];
  do { data.unshift(value % 256); value = Math.floor(value / 256); } while (value);
  return bytes(...data);
}
function element(id, ...payload) {
  const length = payload.reduce((total, part) => total + part.byteLength, 0);
  return join([id, varSize(length), ...payload]);
}
const uint = (id, value) => element(id, unsigned(value));
const str = (id, value) => element(id, new TextEncoder().encode(value));

/** One bounded VP8 video track. Times are milliseconds, with no audio or metadata. */
export function muxReviewWebM({ width, height, samples }) {
  if (!samples.length || !samples[0].key) throw Error('No initial video keyframe.');
  const sorted = [...samples].sort((a, b) => a.ms - b.ms);
  const blocks = sorted.map(({ ms, key, data }) => {
    if (!Number.isSafeInteger(ms) || ms < 0 || ms > REVIEW_TAKE_MS || !(data instanceof Uint8Array) || !data.length) {
      throw Error('Invalid video sample.');
    }
    return element(bytes(0xa3), bytes(0x81, ms >> 8, ms & 255, key ? 0x80 : 0), data);
  });
  const duration = new Uint8Array(8);
  new DataView(duration.buffer).setFloat64(0, sorted.at(-1).ms + NOMINAL_FRAME_MS);
  const header = element(bytes(0x1a, 0x45, 0xdf, 0xa3),
    uint(bytes(0x42, 0x86), 1), uint(bytes(0x42, 0xf7), 1), uint(bytes(0x42, 0xf2), 4), uint(bytes(0x42, 0xf3), 8),
    str(bytes(0x42, 0x82), 'webm'), uint(bytes(0x42, 0x87), 2), uint(bytes(0x42, 0x85), 2));
  const info = element(bytes(0x15, 0x49, 0xa9, 0x66),
    uint(bytes(0x2a, 0xd7, 0xb1), 1_000_000), str(bytes(0x4d, 0x80), 'TGG'), str(bytes(0x57, 0x41), 'TGG'),
    element(bytes(0x44, 0x89), duration));
  const tracks = element(bytes(0x16, 0x54, 0xae, 0x6b), element(bytes(0xae),
    uint(bytes(0xd7), 1), uint(bytes(0x73, 0xc5), 1), uint(bytes(0x83), 1), str(bytes(0x86), 'V_VP8'),
    uint(bytes(0x23, 0xe3, 0x83), Math.floor(1e9 / FRAME_RATE)),
    element(bytes(0xe0), uint(bytes(0xb0), width), uint(bytes(0xba), height))));
  const cluster = element(bytes(0x1f, 0x43, 0xb6, 0x75), uint(bytes(0xe7), 0), ...blocks);
  return new Blob([header, element(bytes(0x18, 0x53, 0x80, 0x67), info, tracks, cluster)], { type: 'video/webm' });
}

/** Sample pixels synchronously after the existing renderer draws its canvas. */
export function createCinematicReviewSource(engine, doc = globalThis.document) {
  if (!doc?.createElement || typeof engine?.observeRenderedFrames !== 'function') return null;
  const surface = engine.renderer?.domElement;
  if (!surface?.width || !surface?.height) return null;
  const canvas = doc.createElement('canvas');
  const scale = Math.min(1, 640 / surface.width, 360 / surface.height);
  const even = (size) => Math.max(2, Math.floor(size * scale / 2) * 2);
  canvas.width = even(surface.width);
  canvas.height = even(surface.height);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  return {
    canvas,
    subscribe(consume, reject) {
      return engine.observeRenderedFrames((frame) => {
        try {
          ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
          consume();
        } catch {
          reject('The rendered game frame could not be read.');
        }
      });
    },
  };
}

/** Unwrap a browser-encoded lossy WebP frame as a VP8 keyframe.
 * Do not accept PNG fallback, VP8L, invalid sizes, or an invented image.
 */
export function webpVideoFrame(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tag = (at) => String.fromCharCode(...data.subarray(at, at + 4));
  if (data.length < 20 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP' || view.getUint32(4, true) + 8 > data.length) return null;
  const end = view.getUint32(4, true) + 8;
  for (let at = 12; at + 8 <= end;) {
    const size = view.getUint32(at + 4, true);
    if (at + 8 + size > end) return null;
    if (tag(at) === 'VP8 ') {
      const frame = data.subarray(at + 8, at + 8 + size);
      return frame.length > 10 && !(frame[0] & 1) && frame[3] === 0x9d && frame[4] === 0x01 && frame[5] === 0x2a ? frame : null;
    }
    at += 8 + size + (size & 1);
  }
  return null;
}

export function startReviewTake(source, {
  schedule = globalThis.setTimeout,
  unschedule = globalThis.clearTimeout,
} = {}) {
  const canvas = source?.canvas;
  if (typeof canvas?.toDataURL !== 'function' || typeof source?.subscribe !== 'function') {
    return { ok: false, reason: 'This browser cannot capture rendered game frames.' };
  }
  const samples = [];
  let unsubscribe, timer, size = 0, resolve, ended = false;
  const done = new Promise((settle) => { resolve = settle; });
  function result(reason = '') {
    if (ended) return;
    ended = true;
    unsubscribe?.();
    if (timer != null) unschedule(timer);
    if (reason || samples.length < 2) {
      resolve({ ok: false, reason: (reason || 'Not enough rendered video to save.') + ` (${samples.length} real frames encoded)` });
      return;
    }
    try {
      resolve({ ok: true, blob: muxReviewWebM({ width: canvas.width, height: canvas.height, samples }), frames: samples.length });
    } catch {
      resolve({ ok: false, reason: 'Could not package the rendered video.' });
    }
  }
  try {
    unsubscribe = source.subscribe(() => {
      if (ended || samples.length >= REVIEW_TAKE_MS / NOMINAL_FRAME_MS) return;
      try {
        const still = canvas.toDataURL('image/webp', 0.80);
        if (!still.startsWith('data:image/webp;base64,')) {
          result('This browser cannot encode game images as lossy WebP. You can still preview the timeline.');
          return;
        }
        const bin = atob(still.slice('data:image/webp;base64,'.length));
        const frame = webpVideoFrame(Uint8Array.from(bin, (char) => char.charCodeAt(0)));
        if (!frame) { result('The browser did not return a valid VP8 picture.'); return; }
        if (size + frame.byteLength > REVIEW_TAKE_BYTES) { result('The take exceeded the local video limit.'); return; }
        samples.push({ data: frame, ms: samples.length * NOMINAL_FRAME_MS, key: true });
        size += frame.byteLength;
      } catch {
        result('The rendered game picture could not be encoded.');
      }
    }, result);
    timer = schedule(() => result('The renderer did not finish the take in time. Try a shorter sequence.'), REVIEW_TAKE_DEADLINE_MS);
  } catch {
    result('The game could not start frame capture.');
  }
  return { ok: true, done, finish: () => result(), cancel: (reason = 'Recording cancelled.') => result(reason) };
}
