export function hasWebCodecs() { return typeof window !== 'undefined' && 'VideoDecoder' in window; }
export function hasRVFC() { return typeof HTMLVideoElement !== 'undefined' && 'requestVideoFrameCallback' in HTMLVideoElement.prototype; }

export async function analyzeVideoElement(video, opts = {}) {
  const result = { duration: 0, highlights: [], method: 'none' };
  if (!video || typeof video !== 'object' || !Number.isFinite(video.duration) || video.duration <= 0) {
    result.error = 'invalid video element';
    return result;
  }
  const originalTime = video.currentTime;
  result.duration = video.duration;
  try {
    const canvas = (typeof document !== 'undefined') ? document.createElement('canvas') : null;
    if (!canvas) throw new Error('no canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 160; canvas.height = 90;
    const samples = Math.min(60, Math.max(5, Math.floor(video.duration)));
    let prev = null;
    for (let i = 0; i < samples; i++) {
      const t = samples === 1 ? 0 : (i / (samples - 1)) * video.duration;
      video.currentTime = t;
      await new Promise((resolve) => {
        let done = false;
        let handler = null;
        const finish = () => {
          if (done) return;
          done = true;
          if (handler) video.removeEventListener('seeked', handler);
          clearTimeout(to);
          resolve();
        };
        const to = setTimeout(finish, 200);
        handler = () => finish();
        video.addEventListener('seeked', handler);
      });
      try { ctx.drawImage(video, 0, 0, canvas.width, canvas.height); } catch (e) { throw e; }
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let brightness = 0;
      for (let j = 0; j < data.length; j += 4) brightness += (data[j] + data[j + 1] + data[j + 2]) / 3;
      brightness /= (data.length / 4);
      if (prev !== null && Math.abs(brightness - prev) > 25) result.highlights.push({ time: t, score: Math.abs(brightness - prev) / 255 });
      prev = brightness;
    }
    result.method = 'canvas-sampling';
  } catch (e) {
    result.error = e && e.message ? e.message : String(e);
  } finally {
    try { video.currentTime = originalTime; } catch (e) {}
  }
  if (result.highlights.length === 0) {
    const n = Math.max(1, Math.floor(result.duration / 5));
    for (let i = 0; i < n; i++) result.highlights.push({ time: (i + 0.5) * (result.duration / n), score: 0.5 });
  }
  return result;
}

export default { hasWebCodecs, hasRVFC, analyzeVideoElement };
