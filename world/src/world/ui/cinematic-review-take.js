/** Optional local-only canvas capture. Never attaches a microphone or uploads media. */
export const REVIEW_TAKE_MS = 30_000;
export const REVIEW_TAKE_BYTES = 20 * 1024 * 1024;
const MIME_TYPES = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
/** Sample the already-rendered picture before WebGL may discard its buffer.
 * Use a small 2D canvas with ordinary paint-driven frames for MediaRecorder.
 * No second renderer, no preserveDrawingBuffer on normal game frames.
 */
export function createCinematicReviewSource(engine, doc = globalThis.document) {
  if (!doc?.createElement || typeof engine?.observeRenderedFrames !== 'function') return null;
  const surface = engine.renderer?.domElement;
  if (!surface?.width || !surface?.height) return null;
  const canvas = doc.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') return null;
  const scale = Math.min(1, 854 / surface.width, 480 / surface.height);
  const even = (size) => Math.max(2, Math.floor(size * scale / 2) * 2);
  canvas.width = even(surface.width);
  canvas.height = even(surface.height);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  let last = -Infinity;
  const unsubscribe = engine.observeRenderedFrames((frame, time) => {
    if (time - last < 1000 / 15) return;
    last = time;
    ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
  });
  return { canvas, release: unsubscribe };
}

const unsupported = () => ({ ok: false, reason: 'This browser cannot record a game take. You can still preview your timeline.' });

export function startReviewTake(canvas, {
  Recorder = globalThis.MediaRecorder,
  schedule = globalThis.setTimeout,
  unschedule = globalThis.clearTimeout,
  onRelease = null,
} = {}) {
  if (typeof canvas?.captureStream !== 'function' || typeof Recorder !== 'function') {
    onRelease?.();
    return unsupported();
  }
  let stream = null, recorder = null, timer = null, stopTimer = null, resolve;
  let ended = false, stopping = false, bad = '';
  const done = new Promise((settle) => { resolve = settle; });
  const chunks = [];
  let size = 0;
  function release() {
    if (timer != null) unschedule(timer);
    if (stopTimer != null) unschedule(stopTimer);
    stream?.getTracks().forEach((track) => track.stop());
    onRelease?.();
  }
  function settle() {
    if (ended) return;
    ended = true;
    release();
    const mime = recorder.mimeType || chunks[0]?.type || '';
    if (bad || size < 1 || !/^video\/(webm|mp4)(?:;|$)/i.test(mime)) {
      resolve({ ok: false, reason: bad || 'No playable frames were recorded.' });
      return;
    }
    resolve({ ok: true, blob: new Blob(chunks, { type: mime }) });
  }
  function stop(reason = '') {
    if (ended) return;
    if (reason) bad = reason;
    if (stopping) return;
    stopping = true;
    if (timer != null) unschedule(timer);
    stopTimer = schedule(() => {
      bad ||= 'The browser did not finish saving this take.';
      settle();
    }, 2000);
    try {
      if (recorder.state !== 'inactive') recorder.stop();
      else settle();
    } catch {
      bad ||= 'The browser did not finish saving this take.';
      settle();
    }
  }
  try {
    stream = canvas.captureStream(24);
    // Canvas capture should be video-only, but fail closed if that is not true.
    const tracks = stream.getTracks();
    if (!tracks.some((track) => track.kind === 'video') || tracks.some((track) => track.kind !== 'video')) {
      release();
      return unsupported();
    }
    const mimeType = MIME_TYPES.find((type) => Recorder.isTypeSupported?.(type));
    recorder = new Recorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 2_500_000 });
    recorder.addEventListener('dataavailable', ({ data }) => {
      if (ended || bad || !data?.size) return;
      if (size + data.size > REVIEW_TAKE_BYTES) {
        stop('The take exceeded the local recording limit.');
        return;
      }
      chunks.push(data);
      size += data.size;
    });
    recorder.addEventListener('stop', settle, { once: true });
    recorder.addEventListener('error', () => stop('The browser could not record this take.'), { once: true });
    recorder.start(250);
    timer = schedule(() => stop(), REVIEW_TAKE_MS);
  } catch {
    release();
    return unsupported();
  }
  return { ok: true, done, finish: () => stop(), cancel: (reason = 'Recording cancelled.') => stop(reason) };
}
