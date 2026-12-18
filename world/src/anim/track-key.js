/**
 * Shared insertion/removal for scalar or array timeline tracks. VFX, shader and
 * camera channels only differ in their path, validation and labels, so the
 * key replacement rules live here once.
 */
export function upsertTrackKey(
  tracks,
  {
    targetId,
    path,
    time,
    value,
    remove = false,
    normalize = (entry) => entry,
    label = path,
    noun = 'key',
    invalidMessage = 'Enter a valid value.',
  } = {},
) {
  if (!targetId) return { ok: false, message: 'Choose a target first.' };
  if (typeof path !== 'string' || !path) return { ok: false, message: 'Choose a track channel first.' };
  if (!Array.isArray(tracks)) return { ok: false, message: 'The clip has no track list.' };
  const t = Math.max(0, Math.round((Number(time) || 0) * 1000) / 1000);
  const index = tracks.findIndex((track) => track.targetId === targetId && track.path === path);
  if (remove) {
    if (index < 0) return { ok: true, removed: 0, track: null, message: `No ${noun} at the playhead.` };
    const track = tracks[index];
    const before = track.keys.length;
    track.keys = track.keys.filter((key) => Math.abs(key.t - t) > 0.02);
    if (!track.keys.length) tracks.splice(index, 1);
    return { ok: true, removed: before - (track.keys?.length || 0), track: track.keys?.length ? track : null };
  }
  const normalized = normalize(value);
  if (normalized == null) return { ok: false, message: invalidMessage };
  if (index >= 0) {
    const track = tracks[index];
    const existing = track.keys.find((key) => Math.abs(key.t - t) <= 0.02);
    if (existing) {
      existing.t = t;
      existing.v = normalized;
    } else track.keys.push({ t, v: normalized });
    track.keys.sort((a, b) => a.t - b.t);
    return {
      ok: true,
      track,
      value: normalized,
      replaced: Boolean(existing),
      message: `${existing ? 'Updated' : 'Added'} ${label} at ${t.toFixed(2)}s.`,
    };
  }
  const track = { targetId, path, keys: [{ t, v: normalized }] };
  tracks.push(track);
  return { ok: true, track, value: normalized, created: true, message: `Created ${label} track at ${t.toFixed(2)}s.` };
}
