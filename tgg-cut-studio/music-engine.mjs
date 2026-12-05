// TGG CUT STUDIO — Music Engine
export function importAudio(meta) {
  if (!meta || !meta.id) throw new Error('audio.id required');
  return { id: meta.id, duration: Number(meta.duration) || 0, sampleRate: meta.sampleRate || 44100, channels: meta.channels || 2, url: meta.url || null };
}

// Simple beat detection from amplitude envelope (array of samples 0..1)
export function detectBeats(envelope, opts = {}) {
  const threshold = opts.threshold ?? 0.6;
  const minGap = opts.minGap ?? 0.25; // seconds
  const fps = opts.fps ?? 60;
  const beats = [];
  let last = -Infinity;
  for (let i = 1; i < envelope.length; i++) {
    const prev = envelope[i - 1];
    const cur = envelope[i];
    if (cur >= threshold && cur > prev) {
      const t = i / fps;
      if (t - last >= minGap) { beats.push(t); last = t; }
    }
  }
  return beats;
}

export function suggestCuts(beats, montageDuration) {
  const cuts = beats.filter((b) => b <= montageDuration);
  return cuts.length ? cuts : [montageDuration];
}

export function syncMontageToMusic(montage, beats) {
  // snap segment boundaries to nearest beat
  const snapped = montage.segments.map((s) => {
    const nearest = beats.reduce((best, b) => (Math.abs(b - s.start) < Math.abs(best - s.start) ? b : best), s.start);
    const dur = s.end - s.start;
    return { ...s, start: nearest, end: nearest + dur };
  });
  return { ...montage, segments: snapped, synced: true };
}

export default { importAudio, detectBeats, suggestCuts, syncMontageToMusic };
