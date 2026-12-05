/**
 * Video export. The WebGL canvas is captured in real time while the Director
 * plays, so a finished film can be downloaded as WebM without a render farm.
 */
import { view } from '../core/scene.js';
import { emit } from '../core/state.js';
import { playShot, startFilm } from './director.js';
import { activeFilm, ensureFilm } from './storyboard.js';

export const RECORDING_MIME_CANDIDATES = Object.freeze([
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
]);

/**
 * What the current browser can record. `renderer` and the MediaRecorder class
 * are injectable so this report is testable without a canvas or a real driver.
 */
export function recordingCapabilityReport({
  window: win = globalThis.window,
  renderer = view?.renderer,
  MediaRecorderClass = win?.MediaRecorder,
} = {}) {
  const mediaRecorder = Boolean(MediaRecorderClass);
  const canvasCapture = Boolean(renderer?.domElement?.captureStream);
  const codecs = RECORDING_MIME_CANDIDATES.map((type) => ({
    type,
    supported: Boolean(MediaRecorderClass?.isTypeSupported?.(type)),
  }));
  const mimeType = codecs.find((codec) => codec.supported)?.type || '';
  let reason = '';
  if (!mediaRecorder) reason = 'MediaRecorder is unavailable in this browser.';
  else if (!canvasCapture) reason = 'The viewport canvas cannot be captured as a stream.';
  return {
    supported: mediaRecorder && canvasCapture,
    mediaRecorder,
    canvasCapture,
    mimeType,
    codecs,
    reason,
  };
}

export function formatRecordingCapabilities(report = recordingCapabilityReport()) {
  if (!report.supported) return `Recording unavailable: ${report.reason || 'required browser APIs are missing'}`;
  return `Recording ready: ${report.mimeType || 'browser default'} · canvas capture available`;
}

export function recorderSupported() {
  return recordingCapabilityReport().supported;
}

function pickMime(MediaRecorderClass = globalThis.MediaRecorder) {
  return RECORDING_MIME_CANDIDATES.find((type) => MediaRecorderClass?.isTypeSupported?.(type)) || '';
}

export function startCanvasCapture({ fps = 30 } = {}) {
  if (!recorderSupported()) {
    throw new Error('Video recording is not supported in this browser.');
  }
  const stream = view.renderer.domElement.captureStream(fps);
  const mimeType = pickMime();
  const recorder = new MediaRecorder(stream, {
    mimeType: mimeType || undefined,
    videoBitsPerSecond: 12_000_000,
  });
  const chunks = [];
  recorder.ondataavailable = (event) => {
    if (event.data?.size) chunks.push(event.data);
  };
  let stopResolve;
  const stopped = new Promise((resolve) => {
    stopResolve = resolve;
  });
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
    stream.getTracks().forEach((track) => track.stop());
    stopResolve(blob);
  };
  recorder.start(250);
  emit('recording:start', { mimeType });
  return {
    mimeType,
    stop() {
      return new Promise((resolve) => {
        if (recorder.state === 'inactive') {
          resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
          return;
        }
        recorder.requestData?.();
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
          stream.getTracks().forEach((track) => track.stop());
          emit('recording:stop', { size: blob.size });
          resolve(blob);
        };
        recorder.stop();
      });
    },
  };
}

export function saveRecording(blob, filename = 'tgg-film.webm') {
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6000);
}

export async function recordFilm({ onProgress, onShot } = {}) {
  const film = ensureFilm();
  if (!film.shots.length) return { ok: false, message: 'Add shots before recording.' };
  const capture = startCanvasCapture({ fps: film.fps || 30 });
  const result = await startFilm(film, {
    onShot,
    onProgress: (info) => {
      emit('recording:progress', info);
      onProgress?.(info);
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 220));
  const blob = await capture.stop();
  const safeTitle = (film.title || 'tgg-film').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const filename = `${safeTitle || 'tgg-film'}.webm`;
  return {
    ok: !!result.ok,
    blob,
    filename,
    duration: result.duration,
    shots: result.shots,
  };
}

export async function recordShot(shot) {
  if (!shot) return { ok: false, message: 'Select a shot first.' };
  const capture = startCanvasCapture({ fps: 30 });
  const result = await playShot(shot, {});
  await new Promise((resolve) => setTimeout(resolve, 200));
  const blob = await capture.stop();
  const safe = (shot.name || 'shot').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return { ok: !!result.ok, blob, filename: `tgg-${safe || 'shot'}.webm`, duration: shot.duration };
}

export async function captureViewportClip({ seconds = 5 } = {}) {
  const capture = startCanvasCapture({ fps: 30 });
  await new Promise((resolve) => setTimeout(resolve, Math.max(1, seconds) * 1000));
  const blob = await capture.stop();
  return { blob, filename: 'tgg-viewport.webm' };
}

export function filmSummary(film = activeFilm()) {
  if (!film) return 'No film';
  const shots = film.shots?.length || 0;
  const total = (film.shots || []).reduce((sum, s) => sum + (s.duration || 0), 0);
  return `${film.title} · ${shots} shots · ${total.toFixed(1)}s`;
}
