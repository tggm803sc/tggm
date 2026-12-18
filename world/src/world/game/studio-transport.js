/** Source (waveform) seconds, not wall-clock seconds. Web Audio schedules
 * against its own clock so dropped drawing frames cannot drift the playhead. */
export function studioSourcePosition({ now, startAt, offset = 0, rate = 1, length, loop = false }) {
  if (!Number.isFinite(length) || length <= 0) return 0;
  const position = Math.max(0, offset + Math.max(0, now - startAt) * rate);
  return loop ? position % length : Math.min(position, length);
}

/** A short lane is silent after it ends unless its per-source loop is on. */
export function studioTrackOffset(position, length, loop = false) {
  if (!Number.isFinite(position) || !Number.isFinite(length) || length <= 0) return null;
  const cue = Math.max(0, position);
  return loop ? cue % length : cue < length ? cue : null;
}
