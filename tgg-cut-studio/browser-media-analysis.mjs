// Browser media analysis adapter for Quick Edit
export function hasWebCodecs() { return typeof window !== 'undefined' && 'VideoDecoder' in window; }
export function hasRVFC() { return typeof HTMLVideoElement !== 'undefined' && 'requestVideoFrameCallback' in HTMLVideoElement.prototype; }

export async function analyzeVideoElement(video, opts = {}) {
  const result = { duration: video.duration || 0, highlights: [], method: 'metadata' };
  if (!video || !Number.isFinite(video.duration)) return result;
  // Sampling-based scene change detection if canvas available
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 160; canvas.height = 90;
    const samples = Math.min(60, Math.max(5, Math.floor(video.duration)));
    let prev = null;
    for (let i = 0; i < samples; i++) {
      const t = (i / (samples - 1)) * video.duration;
      video.currentTime = t;
      await new Promise((r) => { video.onseeked = r; setTimeout(r, 200); });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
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
  }
  if (result.highlights.length === 0) {
    // fallback evenly spaced
    const n = Math.max(1, Math.floor(result.duration / 5));
    for (let i = 0; i < n; i++) result.highlights.push({ time: (i + 0.5) * (result.duration / n), score: 0.5 });
  }
  return result;
}

export default { hasWebCodecs, hasRVFC, analyzeVideoElement };
