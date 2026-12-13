/** Local game-picture recorder: explicit rendered frames, VP8, and WebM; no microphone or uploads. */
export const REVIEW_TAKE_MS = 30_000;
export const REVIEW_TAKE_BYTES = 20 * 1024 * 1024;
const FRAME_RATE = 15;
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
  const scale = Math.min(1, 854 / surface.width, 480 / surface.height);
  const even = (size) => Math.max(2, Math.floor(size * scale / 2) * 2);
  canvas.width = even(surface.width);
  canvas.height = even(surface.height);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  return {
    canvas,
    subscribe(consume) {
      let last = -Infinity;
      return engine.observeRenderedFrames((frame, time) => {
        if (time - last < 1000 / FRAME_RATE) return;
        last = time;
        ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
        consume(time);
      });
    },
  };
}

export async function startReviewTake(source, {
  Encoder = globalThis.VideoEncoder,
  Frame = globalThis.VideoFrame,
  schedule = globalThis.setTimeout,
  unschedule = globalThis.clearTimeout,
} = {}) {
  const canvas = source?.canvas;
  if (!canvas || typeof source?.subscribe !== 'function' || typeof Encoder?.isConfigSupported !== 'function' || typeof Frame !== 'function') {
    return { ok: false, reason: 'This browser does not support local VP8 recording. You can still preview the timeline.' };
  }
  const config = { codec: 'vp8', width: canvas.width, height: canvas.height, bitrate: 2_000_000, framerate: FRAME_RATE };
  try {
    if (!(await Encoder.isConfigSupported(config)).supported) return { ok: false, reason: 'This browser cannot encode VP8 game video.' };
  } catch {
    return { ok: false, reason: 'The browser could not check the VP8 video encoder.' };
  }
  const samples = [];
  let encoder, unsubscribe, timer, flushTimer, first = null, last = -1, frames = 0, size = 0, resolve;
  let ended = false, flushing = false;
  const done = new Promise((settle) => { resolve = settle; });
  const stopReading = () => {
    unsubscribe?.();
    unsubscribe = null;
    if (timer != null) unschedule(timer);
  };
  const result = (reason = '') => {
    if (ended) return;
    ended = true;
    stopReading();
    if (flushTimer != null) unschedule(flushTimer);
    if (encoder?.state !== 'closed') encoder?.close();
    const counts = `${frames} rendered frames submitted, ${samples.length} encoded`;
    if (reason || samples.length < 2) {
      resolve({ ok: false, reason: (reason || 'Not enough rendered video to save.') + ' (' + counts + ')' });
      return;
    }
    try {
      resolve({ ok: true, blob: muxReviewWebM({ width: canvas.width, height: canvas.height, samples }), frames: samples.length });
    } catch {
      resolve({ ok: false, reason: 'Could not package the rendered video. (' + counts + ')' });
    }
  };
  const finish = () => {
    if (ended || flushing) return;
    flushing = true;
    stopReading();
    flushTimer = schedule(() => result('The video encoder did not finish.'), 5000);
    void encoder.flush().then(() => result(), () => result('The video encoder could not finish.'));
  };
  try {
    encoder = new Encoder({
      output(chunk) {
        if (ended) return;
        if (!chunk.byteLength || size + chunk.byteLength > REVIEW_TAKE_BYTES) {
          result('The take exceeded the local video limit.');
          return;
        }
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        samples.push({ data, ms: Math.round(chunk.timestamp / 1000), key: chunk.type === 'key' });
        size += data.length;
      },
      error: () => result('The VP8 video encoder stopped.'),
    });
    encoder.configure(config);
    unsubscribe = source.subscribe((now) => {
      if (ended || flushing || !Number.isFinite(now) || encoder.encodeQueueSize > 3) return;
      first ??= now;
      const ms = Math.round(now - first);
      if (ms > REVIEW_TAKE_MS) { finish(); return; }
      if (ms <= last) return;
      let frame;
      try {
        frame = new Frame(canvas, { timestamp: ms * 1000 });
        encoder.encode(frame, { keyFrame: frames % FRAME_RATE === 0 });
        last = ms;
        frames++;
      } catch {
        result('The browser could not encode a rendered game frame.');
      } finally { frame?.close(); }
    });
    timer = schedule(finish, REVIEW_TAKE_MS);
  } catch {
    result('The browser could not start the VP8 video encoder.');
    return await done;
  }
  return { ok: true, done, finish, cancel: (reason = 'Recording cancelled.') => result(reason) };
}
