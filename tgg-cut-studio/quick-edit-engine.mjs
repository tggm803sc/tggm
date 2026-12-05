// TGG CUT STUDIO — Quick Edit Engine
// Analyzes imported clips (metadata-driven) and assembles montages.
export const MONTAGE_LENGTHS = Object.freeze(['short', 'medium', 'long']);
export const ASPECT_RATIOS = Object.freeze(['16:9', '9:16', '1:1', '4:5']);

export function analyzeClip(clip) {
  if (!clip || !clip.id) throw new Error('clip.id required');
  const duration = Number(clip.duration) || 0;
  const highlights = [];
  // Use metadata hints: sceneChanges, motionPeaks, audioPeaks
  const hints = [
    ...(clip.sceneChanges || []),
    ...(clip.motionPeaks || []),
    ...(clip.audioPeaks || []),
  ];
  for (const t of hints) {
    const time = Number(t);
    if (Number.isFinite(time) && time >= 0 && time <= duration) {
      highlights.push({ time, score: 1 });
    }
  }
  // fallback: evenly spaced segments
  if (highlights.length === 0 && duration > 0) {
    const n = Math.max(1, Math.floor(duration / 5));
    for (let i = 0; i < n; i++) highlights.push({ time: (i + 0.5) * (duration / n), score: 0.5 });
  }
  highlights.sort((a, b) => a.time - b.time);
  return { clipId: clip.id, duration, highlights, aspect: clip.aspect || '16:9' };
}

export function segmentClip(analysis, segmentDuration = 2) {
  const segs = [];
  for (const h of analysis.highlights) {
    const start = Math.max(0, h.time - segmentDuration / 2);
    const end = Math.min(analysis.duration, start + segmentDuration);
    if (end - start >= 0.5) segs.push({ clipId: analysis.clipId, start, end, score: h.score });
  }
  return segs;
}

export function assembleMontage(clips, opts = {}) {
  const length = MONTAGE_LENGTHS.includes(opts.length) ? opts.length : 'medium';
  const aspect = ASPECT_RATIOS.includes(opts.aspect) ? opts.aspect : '16:9';
  const target = { short: 15, medium: 30, long: 60 }[length];
  const analyses = clips.map(analyzeClip);
  let segments = analyses.flatMap((a) => segmentClip(a, opts.segmentDuration || 2));
  segments.sort((a, b) => b.score - a.score);
  const chosen = [];
  let total = 0;
  for (const s of segments) {
    if (total + (s.end - s.start) <= target) {
      chosen.push(s);
      total += s.end - s.start;
    }
  }
  // restore chronological-ish by clip order
  chosen.sort((a, b) => a.clipId.localeCompare(b.clipId) || a.start - b.start);
  return { length, aspect, targetDuration: target, actualDuration: total, segments: chosen };
}

export default { analyzeClip, segmentClip, assembleMontage, MONTAGE_LENGTHS, ASPECT_RATIOS };
