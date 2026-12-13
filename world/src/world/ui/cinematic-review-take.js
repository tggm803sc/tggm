/** Optional local-only canvas capture. Never attaches a microphone or uploads media. */
export const REVIEW_TAKE_MS = 30_000;
export const REVIEW_TAKE_BYTES = 20 * 1024 * 1024;
const MIME_TYPES = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
const unsupported = () => ({ ok: false, reason: 'This browser cannot record a game take. You can still preview your timeline.' });

export function startReviewTake(canvas, {
  Recorder = globalThis.MediaRecorder,
  schedule = globalThis.setTimeout,
  unschedule = globalThis.clearTimeout,
} = {}) {
  if (typeof canvas?.captureStream !== 'function' || typeof Recorder !== 'function') return unsupported();
  let stream = null, recorder = null, timer = null, stopTimer = null, resolve;
  let ended = false, stopping = false, bad = '';
  const done = new Promise((settle) => { resolve = settle; });
  const chunks = [];
  let size = 0;
  function release() {
    if (timer != null) unschedule(timer);
    if (stopTimer != null) unschedule(stopTimer);
    stream?.getTracks().forEach((track) => track.stop());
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
