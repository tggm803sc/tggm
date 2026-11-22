/**
 * Audio cue markers (W3-12).
 *
 * Audio cues live in the clip's marker list with `kind: 'audio'`, so they share
 * the timeline ruler and seeking. A cue source must be a relative path, HTTPS
 * URL or data:audio URI; javascript: and other schemes are refused.
 */
import { commit, newId } from '../core/state.js';
import { clipMarkers, player } from './timeline.js';

export const AUDIO_CUE_KIND = 'audio';
export const AUDIO_CUE_SOURCE_MAX = 2048;

export function validateAudioCueSource(source) {
  const value = String(source || '').trim();
  if (!value) return { ok: false, message: 'An audio cue needs a source.' };
  if (value.length > AUDIO_CUE_SOURCE_MAX) return { ok: false, message: 'The audio cue source is too long.' };
  if (/^data:audio\//i.test(value) || /^https:\/\//i.test(value) || /^\/(?!\/)/.test(value) || /^[\w.-]+\//.test(value)) {
    return { ok: true, source: value };
  }
  return { ok: false, message: 'Use a relative path, an HTTPS URL or a data:audio source.' };
}

export function clipAudioCues(clip = player.clip) {
  return clipMarkers(clip).filter((marker) => marker.kind === AUDIO_CUE_KIND);
}

export function addAudioCue({ time = player.time, label = '', source = '', duration = null, clip = player.clip } = {}) {
  if (!clip) return { ok: false, message: 'Create a clip first.' };
  const checked = validateAudioCueSource(source);
  if (!checked.ok) return checked;
  const durationSeconds = Number(duration);
  const t = Math.max(0, Math.min(Number(time) || 0, Number(clip.duration) || 0));
  const cues = clipAudioCues(clip);
  const marker = {
    id: newId('cue'),
    t: Math.round(t * 1000) / 1000,
    label: String(label || '').trim().slice(0, 64) || `Audio ${cues.length + 1}`,
    kind: AUDIO_CUE_KIND,
    cue: {
      source: checked.source,
      ...(Number.isFinite(durationSeconds) && durationSeconds > 0 ? { duration: Math.round(durationSeconds * 1000) / 1000 } : {}),
    },
  };
  clip.markers = [...clipMarkers(clip), marker].sort((a, b) => a.t - b.t);
  commit('Add audio cue');
  return { ok: true, marker, message: `Audio cue “${marker.label}” at ${marker.t.toFixed(2)}s.` };
}

/** Nearest audio cue to a time, within tolerance seconds. */
export function audioCueAt(time, tolerance = 0.05, clip = player.clip) {
  const value = Number(time);
  if (!Number.isFinite(value)) return null;
  let best = null;
  clipAudioCues(clip).forEach((cue) => {
    const distance = Math.abs(cue.t - value);
    if (distance <= tolerance && (!best || distance < best.distance)) best = { cue, distance };
  });
  return best?.cue || null;
}
