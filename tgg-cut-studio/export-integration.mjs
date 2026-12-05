// Browser-compatible export integration
export function hasMediaRecorder() { return typeof window !== 'undefined' && 'MediaRecorder' in window; }

export async function exportViaMediaRecorder(stream, { mimeType = 'video/webm', onProgress } = {}) {
  if (!hasMediaRecorder()) throw new Error('MediaRecorder not supported');
  return new Promise((resolve, reject) => {
    const chunks = [];
    const rec = new MediaRecorder(stream, { mimeType });
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onerror = (e) => reject(e.error || new Error('recording error'));
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      if (!blob.size) reject(new Error('export produced no output file'));
      else resolve(blob);
    };
    rec.start();
    if (onProgress) onProgress(10);
    // caller stops via returned controller
    resolve.controller = rec;
  });
}

export default { hasMediaRecorder, exportViaMediaRecorder };
