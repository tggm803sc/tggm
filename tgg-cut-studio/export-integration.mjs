export function hasMediaRecorder() { return typeof window !== 'undefined' && 'MediaRecorder' in window; }

export function exportViaMediaRecorder(stream, { mimeType = 'video/webm', onProgress } = {}) {
  if (!hasMediaRecorder()) throw new Error('MediaRecorder not supported');
  const chunks = [];
  let settled = false;
  const rec = new MediaRecorder(stream, { mimeType });
  let resolveFn, rejectFn;
  const finished = new Promise((res, rej) => { resolveFn = res; rejectFn = rej; });
  const controller = {
    get state() { return rec.state; },
    stop() { try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { if (!settled) { settled = true; rejectFn(e); } } },
    finished,
  };
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onerror = (e) => { if (!settled) { settled = true; rejectFn(e && e.error ? e.error : new Error('recording error')); } };
  rec.onstop = () => {
    if (settled) return;
    settled = true;
    const blob = new Blob(chunks, { type: mimeType });
    if (!blob.size) rejectFn(new Error('export produced no output file'));
    else resolveFn(blob);
  };
  try { rec.start(); } catch (e) { if (!settled) { settled = true; rejectFn(e); } return controller; }
  try { if (onProgress) onProgress(10); } catch (e) {
    if (!settled) { settled = true; rejectFn(e); }
    try { controller.stop(); } catch (_) {}
  }
  return controller;
}

export default { hasMediaRecorder, exportViaMediaRecorder };
