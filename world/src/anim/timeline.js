/**
 * Keyframe timeline and player. Clips hold tracks that target scene objects,
 * character bones, morph influences or the character expression layer. The
 * player is driven by the shared render loop.
 */
import * as THREE from 'three';
import { app, commit, emit, lookup, newId, on } from '../core/state.js';
import { view } from '../core/scene.js';
import { applyVfxTrackValue, upsertVfxTrackKey, VFX_UNIFORMS } from './vfx-track.js';
import { SHADER_TRACK_UNIFORMS, applyShaderTrackValue, upsertShaderTrackKey } from './shader-track.js';
import { applyCameraTrackValue, isCameraTrackPath, upsertCameraTrackKey } from './camera-track.js';
import { applyCameraShake, normalizeCameraShake, resetCameraShake, restoreCameraShakeBase } from './camera-shake.js';

export const CLIP_FORMAT = 'tgg-clip';
export const CLIP_VERSION = 1;

export const player = {
  time: 0,
  playing: false,
  speed: 1,
  loop: true,
  snap: 'off',
  clip: null,
  duration: 0,
  frame: 0,
};

/** Timeline quantum choices; `frame` follows the active clip's fps. */
export const TIMELINE_SNAP_OPTIONS = Object.freeze([
  { id: 'off', label: 'Off', seconds: 0 },
  { id: 'frame', label: 'Frame', seconds: 0 },
  { id: '0.1', label: '0.1 s', seconds: 0.1 },
  { id: '0.25', label: '0.25 s', seconds: 0.25 },
  { id: '0.5', label: '0.5 s', seconds: 0.5 },
]);

export const KEY_EASINGS = Object.freeze(['smooth', 'linear', 'easeIn', 'easeOut', 'easeInOut', 'step']);

/** Shape the segment fraction; the outgoing key owns the curve. */
function easeFraction(fraction, ease) {
  switch (ease) {
    case 'linear': return fraction;
    case 'easeIn': return fraction * fraction;
    case 'easeOut': return 1 - (1 - fraction) * (1 - fraction);
    case 'easeInOut': return fraction < 0.5 ? 2 * fraction * fraction : 1 - 2 * (1 - fraction) * (1 - fraction);
    case 'step': return 0;
    default: return THREE.MathUtils.smoothstep(fraction, 0, 1);
  }
}

export function setTimelineSnap(mode) {
  const option = TIMELINE_SNAP_OPTIONS.find((entry) => entry.id === mode) || TIMELINE_SNAP_OPTIONS[0];
  player.snap = option.id;
  emit('timeline:changed');
  return option;
}

export function snapTime(time, mode = player.snap) {
  const value = Number(time);
  if (!Number.isFinite(value)) return 0;
  const option = TIMELINE_SNAP_OPTIONS.find((entry) => entry.id === mode);
  if (!option || option.id === 'off') return value;
  const step = option.id === 'frame' ? 1 / (Number(player.clip?.fps) || 30) : option.seconds;
  if (!(step > 0)) return value;
  return Math.round(value / step) * step;
}

/* ------------------------------------------------------------------ *
 * Key selection and clipboard
 * ------------------------------------------------------------------ */

/** Copied keys, grouped by the track they came from and relative to the earliest. */
export const keyClipboard = { tracks: [], count: 0 };

const keySelection = new Set();
let keySelectionClipId = null;

function selectionToken(trackIndex, t) {
  return `${trackIndex}:${Number(t).toFixed(4)}`;
}

/** Selection belongs to one clip; switching clips starts a fresh selection. */
function pruneKeySelection() {
  const clipId = player.clip?.id || null;
  if (clipId === keySelectionClipId) return;
  keySelection.clear();
  keySelectionClipId = clipId;
}

export function selectedKeyCount() {
  pruneKeySelection();
  return keySelection.size;
}

export function isKeySelected(trackIndex, t) {
  pruneKeySelection();
  return keySelection.has(selectionToken(trackIndex, t));
}

export function selectTimelineKey(trackIndex, t, { additive = false } = {}) {
  pruneKeySelection();
  const token = selectionToken(trackIndex, t);
  if (!additive) keySelection.clear();
  if (additive && keySelection.has(token)) keySelection.delete(token);
  else keySelection.add(token);
  return { ok: true, count: keySelection.size };
}

export function clearKeySelection() {
  keySelection.clear();
  return { ok: true, count: 0 };
}

export function selectedKeyEntries() {
  pruneKeySelection();
  const tracks = player.clip?.tracks || [];
  const entries = [];
  keySelection.forEach((token) => {
    const [indexText, timeText] = token.split(':');
    const trackIndex = Number(indexText);
    const track = tracks[trackIndex];
    if (!track) return;
    const time = Number(timeText);
    const key = (track.keys || []).find((entry) => Math.abs(entry.t - time) <= 0.02);
    if (key) entries.push({ trackIndex, track, key });
  });
  return entries;
}

/** Set the outgoing curve on every selected key. */
export function setSelectedKeyEasing(ease) {
  const mode = KEY_EASINGS.includes(ease) ? ease : 'smooth';
  const entries = selectedKeyEntries();
  if (!entries.length) return { ok: false, count: 0, message: 'Select timeline keys first.' };
  entries.forEach(({ key }) => {
    if (mode === 'smooth') delete key.ease;
    else key.ease = mode;
  });
  commit('Key easing');
  emit('timeline:changed');
  return { ok: true, count: entries.length, ease: mode, message: `${entries.length} key${entries.length === 1 ? '' : 's'} eased as ${mode}.` };
}

export function deleteSelectedKeys() {
  const entries = selectedKeyEntries();
  if (!entries.length) return { ok: false, count: 0, message: 'Select timeline keys first.' };
  const targets = new Set(entries.map(({ trackIndex, key }) => `${trackIndex}:${key.t}`));
  let count = 0;
  player.clip.tracks.forEach((track, trackIndex) => {
    const before = track.keys.length;
    track.keys = track.keys.filter((key) => !targets.has(`${trackIndex}:${key.t}`));
    count += before - track.keys.length;
  });
  player.clip.tracks = player.clip.tracks.filter((track) => track.keys.length > 0);
  clearKeySelection();
  commit('Delete selected keyframes');
  emit('timeline:changed');
  return { ok: true, count, message: `Removed ${count} selected key${count === 1 ? '' : 's'}.` };
}

function copyValue(value) {
  return Array.isArray(value) ? [...value] : value;
}

export function copySelectedKeys() {
  const entries = selectedKeyEntries();
  if (!entries.length) return { ok: false, count: 0, message: 'Select timeline keys to copy.' };
  const base = Math.min(...entries.map(({ key }) => key.t));
  const tracks = new Map();
  entries.forEach(({ track, key }) => {
    const identity = `${track.targetId}|${track.bone || ''}|${track.path}`;
    if (!tracks.has(identity)) {
      tracks.set(identity, {
        targetId: track.targetId,
        ...(track.bone ? { bone: track.bone } : {}),
        path: track.path,
        ...(track.group ? { group: track.group } : {}),
        keys: [],
      });
    }
    tracks.get(identity).keys.push({ dt: key.t - base, v: copyValue(key.v), ...(key.ease ? { ease: key.ease } : {}) });
  });
  keyClipboard.tracks = [...tracks.values()];
  keyClipboard.count = entries.length;
  return { ok: true, count: entries.length, tracks: keyClipboard.tracks.length, base };
}

export function pasteKeys({ at = player.time } = {}) {
  if (!player.clip) return { ok: false, count: 0, message: 'No clip is loaded.' };
  if (!keyClipboard.tracks.length) return { ok: false, count: 0, message: 'Copy timeline keys first.' };
  const base = snapTime(Math.max(0, Number(at) || 0));
  let count = 0;
  let latest = base;
  keyClipboard.tracks.forEach((copy) => {
    let track = player.clip.tracks.find(
      (entry) => entry.targetId === copy.targetId && entry.path === copy.path && (entry.bone || null) === (copy.bone || null),
    );
    if (!track) {
      track = {
        targetId: copy.targetId,
        ...(copy.bone ? { bone: copy.bone } : {}),
        path: copy.path,
        ...(copy.group ? { group: copy.group } : {}),
        keys: [],
      };
      player.clip.tracks.push(track);
    }
    copy.keys.forEach(({ dt, v, ease }) => {
      const time = Math.max(0, base + dt);
      insertKey(track, time, copyValue(v), ease);
      latest = Math.max(latest, time);
      count += 1;
    });
  });
  player.clip.duration = Math.max(player.clip.duration || 0, latest);
  clearKeySelection();
  commit('Paste keyframes');
  emit('timeline:changed');
  return { ok: true, count, at: base, message: `Pasted ${count} key${count === 1 ? '' : 's'} at ${base.toFixed(2)}s.` };
}

let attached = false;

export function initTimeline() {
  if (attached) return;
  attached = true;
  view.frameCallbacks.add((delta) => {
    tick(delta);
  });
  on('selection:changed', () => {
    emit('timeline:selection');
  });
  syncClip();
}

export function ensureProjectClips() {
  if (!app.project) return;
  if (!Array.isArray(app.project.clips)) app.project.clips = [];
  app.clips = app.project.clips;
  if (!app.project.activeClipId && app.clips.length) app.project.activeClipId = app.clips[0].id;
}

export function syncClip() {
  ensureProjectClips();
  const clip = app.clips.find((c) => c.id === app.project?.activeClipId) || app.clips[0] || null;
  player.clip = clip;
  app.activeClipId = clip?.id || null;
  if (app.project) app.project.activeClipId = app.activeClipId;
  player.duration = clip?.duration || 0;
  if (player.time > player.duration) player.time = 0;
  emit('timeline:clip', { clip });
}

export function setActiveClip(clipId) {
  if (app.project) app.project.activeClipId = clipId;
  app.activeClipId = clipId;
  player.time = 0;
  syncClip();
  applyAt(0);
  emit('timeline:changed');
}

export function addClip(clip) {
  ensureProjectClips();
  clip.id = clip.id || newId('clip');
  clip.format = clip.format || CLIP_FORMAT;
  clip.version = clip.version ?? CLIP_VERSION;
  app.clips.push(clip);
  if (app.project) app.project.activeClipId = clip.id;
  app.activeClipId = clip.id;
  syncClip();
  emit('timeline:changed');
  return clip;
}

export function removeClip(clipId) {
  ensureProjectClips();
  const i = app.clips.findIndex((c) => c.id === clipId);
  if (i < 0) return;
  app.clips.splice(i, 1);
  if (app.project?.activeClipId === clipId) {
    app.project.activeClipId = app.clips[0]?.id || null;
  }
  syncClip();
  commit('Remove clip');
  emit('timeline:changed');
}


export function tick(delta) {
  if (!player.playing || !player.clip) return;
  const duration = Math.max(player.clip.duration || 0.1, 0.1);
  const region = loopRegion();
  const start = region.active ? region.start : 0;
  const end = region.active ? region.end : duration;
  if (player.time < start || player.time > end) player.time = start;
  player.time += delta * player.speed;
  if (player.time > end) {
    if (player.clip.loop !== false) {
      player.time = start + ((player.time - start) % (end - start));
    } else {
      player.time = end;
      player.playing = false;
      emit('timeline:ended');
    }
  }
  applyAt(player.time);
  emit('timeline:tick', { time: player.time });
}

/* ------------------------------------------------------------------ *
 * Loop region and markers
 * ------------------------------------------------------------------ */

/** The active loop region; `active` is false for a full-length or absent region. */
export function loopRegion(clip = player.clip) {
  if (!clip) return { start: 0, end: 0, active: false };
  const duration = Math.max(Number(clip.duration) || 0, 0.1);
  const start = THREE.MathUtils.clamp(Number(clip.loopStart) || 0, 0, duration);
  const end = THREE.MathUtils.clamp(Number(clip.loopEnd) || duration, start, duration);
  return { start, end, active: end > start && (start > 0.0005 || end < duration - 0.0005) };
}

export function setLoopRegion(start, end) {
  if (!player.clip) return { ok: false, message: 'Create a clip first.' };
  const duration = Math.max(player.clip.duration || 0.1, 0.1);
  const from = THREE.MathUtils.clamp(Number(start) || 0, 0, duration);
  const to = THREE.MathUtils.clamp(Number(end) || 0, 0, duration);
  if (!(to > from)) return { ok: false, message: 'The loop end must be after its start.' };
  player.clip.loopStart = Math.round(from * 1000) / 1000;
  player.clip.loopEnd = Math.round(to * 1000) / 1000;
  commit('Loop region');
  emit('timeline:changed');
  return { ok: true, start: player.clip.loopStart, end: player.clip.loopEnd, message: `Loop region ${from.toFixed(2)}–${to.toFixed(2)}s.` };
}

export function clearLoopRegion() {
  if (!player.clip) return { ok: false, message: 'Create a clip first.' };
  delete player.clip.loopStart;
  delete player.clip.loopEnd;
  commit('Clear loop region');
  emit('timeline:changed');
  return { ok: true, message: 'Loop region cleared.' };
}

export function clipMarkers(clip = player.clip) {
  return Array.isArray(clip?.markers) ? clip.markers : [];
}

export function addMarker(time = player.time, label = '') {
  if (!player.clip) return { ok: false, message: 'Create a clip first.' };
  const duration = Math.max(player.clip.duration || 0.1, 0.1);
  const t = Math.round(THREE.MathUtils.clamp(Number(time) || 0, 0, duration) * 1000) / 1000;
  const markers = clipMarkers();
  const marker = { id: newId('marker'), t, label: String(label || '').trim() || `Marker ${markers.length + 1}` };
  player.clip.markers = [...markers, marker].sort((a, b) => a.t - b.t);
  commit('Add marker');
  emit('timeline:changed');
  return { ok: true, marker, message: `Marker “${marker.label}” at ${t.toFixed(2)}s.` };
}

export function removeMarker(id) {
  if (!player.clip) return { ok: false, message: 'Create a clip first.' };
  const markers = clipMarkers();
  const next = markers.filter((marker) => marker.id !== id);
  if (next.length === markers.length) return { ok: false, message: 'That marker is gone.' };
  player.clip.markers = next;
  commit('Remove marker');
  emit('timeline:changed');
  return { ok: true, message: 'Marker removed.' };
}

export function play() {
  if (!player.clip) return;
  player.playing = true;
  emit('timeline:transport', { playing: true });
}

export function pause() {
  player.playing = false;
  emit('timeline:transport', { playing: false });
}

export function togglePlay() {
  if (player.playing) pause();
  else play();
}

export function stop() {
  pause();
  player.time = 0;
  applyAt(0);
  emit('timeline:tick', { time: 0 });
}

export function seek(time, { snap = true } = {}) {
  if (!player.clip) {
    player.time = 0;
    return;
  }
  const duration = Math.max(player.clip.duration || 0.1, 0.1);
  const target = snap ? snapTime(time) : Number(time) || 0;
  player.time = THREE.MathUtils.clamp(target, 0, duration);
  applyAt(player.time);
  emit('timeline:tick', { time: player.time });
}

export function setLoop(loop) {
  player.loop = loop;
  if (player.clip) player.clip.loop = loop;
  emit('timeline:changed');
}

export function applyAt(time) {
  const clip = player.clip;
  if (!clip) {
    resetCameraShake();
    return;
  }
  restoreCameraShakeBase();
  const base = new Map();
  clip.tracks?.forEach((track) => {
    const value = sampleTrack(track, time, clip);
    if (value == null) return;
    base.set(trackKey(track), value);
    applyValue(track, value);
  });
  applyBlendLayers(clip, time, base);
  applyCameraShake({ time, shake: clip.cameraShake });
  emit('timeline:applied', { time });
}

/** Identity of the property a track drives, independent of the clip it came from. */
function trackKey(track) {
  return `${track.targetId}|${track.bone || ''}|${track.path || ''}`;
}

/* ------------------------------------------------------------------ *
 * Clip blend layers
 * ------------------------------------------------------------------ */

/**
 * Blend layers stack another clip over the active one. Each layer samples its
 * source clip at the active time and eases that result over the pose the base
 * clip produced: weight 0 keeps the base, weight 1 takes the layer. Layers are
 * flattened in order and never recurse into the source clip's own layers.
 */
export const CLIP_LAYER_MODES = Object.freeze(['blend', 'additive']);

export function clipLayers(clip = player.clip) {
  return Array.isArray(clip?.layers) ? clip.layers : [];
}

export function addClipLayer(clip = player.clip, { clipId, name, weight = 0.5, mode = 'blend' } = {}) {
  if (!clip || !Array.isArray(clip.tracks)) return { ok: false, message: 'Create a clip first.' };
  const source = app.clips.find((entry) => entry.id === clipId);
  if (!source) return { ok: false, message: 'Choose another clip to blend in.' };
  if (source.id === clip.id) return { ok: false, message: 'A clip cannot blend with itself.' };
  const layers = clipLayers(clip);
  if (layers.some((layer) => layer.clipId === source.id)) {
    return { ok: false, message: `“${source.name}” is already blended into this clip.` };
  }
  if (!CLIP_LAYER_MODES.includes(mode)) return { ok: false, message: `Unknown layer mode “${mode}”.` };
  const requested = Number(weight);
  const layer = {
    id: newId('layer'),
    name: String(name || source.name || `Layer ${layers.length + 1}`),
    clipId: source.id,
    weight: Number.isFinite(requested) ? THREE.MathUtils.clamp(requested, 0, 1) : 0.5,
  };
  if (mode === 'additive') layer.mode = 'additive';
  clip.layers = [...layers, layer];
  commit('Add blend layer');
  emit('timeline:changed');
  return { ok: true, layer, message: `Blending “${source.name}” at ${Math.round(layer.weight * 100)}%.` };
}

export function setClipLayerWeight(clip = player.clip, id, weight, { commitChange = true } = {}) {
  const layer = clipLayers(clip).find((entry) => entry.id === id);
  if (!layer) return { ok: false, message: 'That blend layer is gone.' };
  const value = Number(weight);
  if (!Number.isFinite(value)) return { ok: false, message: 'Blend weight must be a number.' };
  layer.weight = Math.round(THREE.MathUtils.clamp(value, 0, 1) * 100) / 100;
  if (commitChange) {
    commit('Blend layer weight');
    emit('timeline:changed');
  }
  return { ok: true, layer, weight: layer.weight, message: `${layer.name} at ${Math.round(layer.weight * 100)}%.` };
}

export function setClipLayerMuted(clip = player.clip, id, muted = true, { commitChange = true } = {}) {
  const layer = clipLayers(clip).find((entry) => entry.id === id);
  if (!layer) return { ok: false, message: 'That blend layer is gone.' };
  if (muted) layer.muted = true;
  else delete layer.muted;
  if (commitChange) {
    commit(muted ? 'Mute blend layer' : 'Unmute blend layer');
    emit('timeline:changed');
  }
  return { ok: true, layer, muted: !!layer.muted, message: `${layer.name} ${layer.muted ? 'muted' : 'active'}.` };
}

export function setClipLayerMode(clip = player.clip, id, mode = 'blend', { commitChange = true } = {}) {
  const layer = clipLayers(clip).find((entry) => entry.id === id);
  if (!layer) return { ok: false, message: 'That blend layer is gone.' };
  if (!CLIP_LAYER_MODES.includes(mode)) return { ok: false, message: `Unknown layer mode “${mode}”.` };
  if (mode === 'additive') layer.mode = 'additive';
  else delete layer.mode;
  if (commitChange) {
    commit(mode === 'additive' ? 'Additive layer' : 'Blend layer');
    emit('timeline:changed');
  }
  return {
    ok: true,
    layer,
    mode: layer.mode || 'blend',
    message: `${layer.name} now ${mode === 'additive' ? 'adds its motion' : 'blends its clip'}.`,
  };
}

export function removeClipLayer(clip = player.clip, id) {
  const layers = clipLayers(clip);
  const next = layers.filter((layer) => layer.id !== id);
  if (next.length === layers.length) return { ok: false, message: 'That blend layer is gone.' };
  clip.layers = next;
  commit('Remove blend layer');
  emit('timeline:changed');
  return { ok: true, message: 'Blend layer removed.' };
}

/**
 * Blend two sampled values; quaternions slerp, everything else lerps. An
 * additive layer adds `next - reference` to `base` instead of mixing toward
 * `next`, so its motion stacks on top of the base pose.
 */
export function blendValues(base, next, weight, { quaternion = false, additive = false, reference = null } = {}) {
  if (base == null) return next;
  if (next == null) return base;
  const w = THREE.MathUtils.clamp(Number(weight) || 0, 0, 1);
  if (additive) {
    if (reference == null || w <= 0) return base;
    const isQuaternion = quaternion && Array.isArray(base) && Array.isArray(next) && Array.isArray(reference);
    if (isQuaternion) {
      const delta = new THREE.Quaternion().fromArray(next).multiply(new THREE.Quaternion().fromArray(reference).invert());
      const scaled = new THREE.Quaternion().slerp(delta, w);
      return new THREE.Quaternion().fromArray(base).multiply(scaled).toArray();
    }
    if (Array.isArray(base) && Array.isArray(next) && Array.isArray(reference)) {
      return base.map((value, index) => value + ((next[index] ?? value) - (reference[index] ?? 0)) * w);
    }
    if (typeof base === 'number' && typeof next === 'number' && typeof reference === 'number') {
      return base + (next - reference) * w;
    }
    return base;
  }
  if (w <= 0) return base;
  if (w >= 1) return next;
  if (Array.isArray(base) && Array.isArray(next)) {
    if (quaternion && base.length === 4 && next.length === 4) {
      const from = new THREE.Quaternion().fromArray(base);
      const to = new THREE.Quaternion().fromArray(next);
      from.slerp(to, w);
      return from.toArray();
    }
    return base.map((value, index) => THREE.MathUtils.lerp(value, next[index] ?? value, w));
  }
  if (typeof base === 'number' && typeof next === 'number') return THREE.MathUtils.lerp(base, next, w);
  return next;
}

/**
 * Layers stack over the base clip's sampled values, in order. A layer only
 * touches properties the base clip already animates, and each layer blends
 * against the previous layer's result, so repeating the same time always
 * produces the same pose.
 */
function applyBlendLayers(clip, time, base) {
  clipLayers(clip).forEach((layer) => {
    if (layer.muted) return;
    const weight = THREE.MathUtils.clamp(Number(layer.weight) || 0, 0, 1);
    if (weight <= 0) return;
    const source = app.clips.find((entry) => entry.id === layer.clipId);
    if (!source || !Array.isArray(source.tracks)) return;
    const additive = layer.mode === 'additive';
    source.tracks.forEach((track) => {
      const key = trackKey(track);
      const current = base.get(key);
      if (current == null) return;
      const next = sampleTrack(track, time, source);
      if (next == null) return;
      const blended = blendValues(current, next, weight, {
        quaternion: track.path === 'quaternion',
        additive,
        reference: additive ? track.keys?.[0]?.v ?? null : null,
      });
      if (blended == null) return;
      base.set(key, blended);
      applyValue(track, blended);
    });
  });
}

/* ------------------------------------------------------------------ *
 * Bone track mirroring
 * ------------------------------------------------------------------ */

/** `UpperArmL` → `UpperArmR`, `arm.l` → `arm.r`; null when the bone has no side. */
export function mirrorBoneName(bone) {
  const match = /^(.*?)([._-]?)([LR])$/i.exec(String(bone || ''));
  if (!match || !match[1]) return null;
  const [, base, separator, side] = match;
  const other = side.toUpperCase() === 'L' ? 'R' : 'L';
  return `${base}${separator}${side === side.toUpperCase() ? other : other.toLowerCase()}`;
}

/**
 * Mirror a key value across the character's YZ plane: positions flip X, and a
 * rotation quaternion (x, y, z, w) becomes (x, -y, -z, w). Paths that cannot
 * be mirrored unambiguously (Euler rotation, morphs, expression) return null.
 */
export function mirrorKeyValue(value, path = 'quaternion') {
  if (!Array.isArray(value)) return null;
  if (path === 'quaternion') return value.length === 4 ? [value[0], -value[1], -value[2], value[3]] : null;
  if (path === 'position') return value.length === 3 ? [-value[0], value[1], value[2]] : null;
  return null;
}

/**
 * Copy the selected left/right bone tracks onto their opposite bones. The new
 * tracks carry the same timing and easing with mirrored values, so a walk made
 * on one side can drive the other. Existing tracks are overwritten by default.
 */
export function mirrorBoneTracks(clip = player.clip, { bones = null, commitChange = true } = {}) {
  if (!clip || !Array.isArray(clip.tracks)) return { ok: false, message: 'Create a clip first.', bones: [] };
  const wanted = bones?.length ? new Set(bones) : null;
  const mirrored = [];
  clip.tracks.slice().forEach((track) => {
    if (!track.bone) return;
    if (wanted && !wanted.has(track.bone)) return;
    const mirror = mirrorBoneName(track.bone);
    if (!mirror) return;
    const char = app.characters.get(track.targetId);
    if (char && !char.bones[mirror]) return;
    const keys = [];
    for (const key of track.keys || []) {
      const value = mirrorKeyValue(key.v, track.path);
      if (value == null) return;
      keys.push({ ...key, v: value });
    }
    if (!keys.length) return;
    const existing = clip.tracks.find(
      (entry) => entry.targetId === track.targetId && entry.path === track.path && entry.bone === mirror,
    );
    if (existing) existing.keys = keys;
    else {
      clip.tracks.push({
        targetId: track.targetId,
        bone: mirror,
        path: track.path,
        ...(track.group ? { group: track.group } : {}),
        keys,
      });
    }
    mirrored.push(mirror);
  });
  if (!mirrored.length) return { ok: false, message: 'No left/right bone tracks to mirror.', bones: [] };
  if (commitChange) {
    commit('Mirror bone tracks');
    emit('timeline:changed');
  }
  const names = [...new Set(mirrored)];
  return {
    ok: true,
    bones: names,
    message: `Mirrored ${mirrored.length} bone track${mirrored.length === 1 ? '' : 's'} onto ${names.join(', ')}.`,
  };
}

export function sampleTrack(track, time, clip = player.clip) {
  const keys = track.keys;
  if (!keys?.length) return null;
  if (keys.length === 1) return keys[0].v;
  const duration = clip?.duration || keys[keys.length - 1].t;
  let t = time;
  if (clip?.loop !== false && duration > 0) t = ((t % duration) + duration) % duration;
  if (t <= keys[0].t) return keys[0].v;
  if (t >= keys[keys.length - 1].t) return keys[keys.length - 1].v;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = Math.max(b.t - a.t, 1e-6);
      const f = easeFraction((t - a.t) / span, a.ease);
      if (Array.isArray(a.v)) {
        if (a.v.length === 4 && b.v.length === 4) {
          const qa = new THREE.Quaternion().fromArray(a.v);
          const qb = new THREE.Quaternion().fromArray(b.v);
          qa.slerp(qb, f);
          return qa.toArray();
        }
        return a.v.map((v, idx) => THREE.MathUtils.lerp(v, b.v[idx] ?? v, f));
      }
      return THREE.MathUtils.lerp(a.v, b.v, f);
    }
  }
  return keys[keys.length - 1].v;
}

function resolveTrackTarget(track) {
  if (track.bone) {
    const char = app.characters.get(track.targetId);
    if (char) return char.bones[track.bone] || null;
    const group = lookup(track.targetId);
    if (group?.userData?.characterInstance) return group.userData.characterInstance.bones[track.bone];
  }
  return lookup(track.targetId);
}

function applyValue(track, value) {
  if (isCameraTrackPath(track.path)) {
    applyCameraTrackValue(track.path, value);
    return;
  }
  if (track.path?.startsWith('vfx:')) {
    applyVfxTrackValue(resolveTrackTarget(track), track.path, value);
    return;
  }
  if (track.path?.startsWith('shader:')) {
    applyShaderTrackValue(resolveTrackTarget(track), track.path, value);
    return;
  }
  if (track.path?.startsWith('expr:')) {
    const char = app.characters.get(track.targetId);
    if (!char) return;
    const key = track.path.slice(5);
    char.setExpression({ [key]: value });
    return;
  }
  const target = resolveTrackTarget(track);
  if (!target) return;
  if (track.path === 'position' && target.position) target.position.fromArray(value);
  else if (track.path === 'scale' && target.scale) {
    if (Array.isArray(value)) target.scale.fromArray(value);
    else target.scale.setScalar(value);
  } else if (track.path === 'quaternion' && target.quaternion) target.quaternion.fromArray(value);
  else if (track.path === 'rotation' && target.rotation) {
    if (Array.isArray(value) && value.length === 3) target.rotation.fromArray(value);
  } else if (track.path?.startsWith('morph:') && target.morphTargetInfluences) {
    target.morphTargetInfluences[Number(track.path.slice(6))] = value;
  }
}

export function trackLabel(track) {
  const obj = lookup(track.targetId);
  const targetName = obj?.userData?.character?.params?.name || obj?.name || app.characters.get(track.targetId)?.params?.name || 'Target';
  if (track.path?.startsWith('expr:')) return `${targetName} · expression ${track.path.slice(5)}`;
  if (track.bone) return `${targetName} · ${track.bone}`;
  return `${targetName} · ${track.path}`;
}

/**
 * Track groups. A track's own `group` wins; otherwise it is grouped by the
 * target it animates, so a character's bones and face stay together.
 */
export function trackGroupId(track) {
  return track?.group || track?.targetId || 'ungrouped';
}

function trackTargetLabel(track) {
  const char = app.characters.get(track.targetId);
  return char?.params?.name || lookup(track.targetId)?.name || track.targetId || 'Ungrouped';
}

/** Groups in first-appearance order, each with its tracks and indexes. */
export function clipTrackGroups(clip) {
  const groups = new Map();
  (clip?.tracks || []).forEach((track, index) => {
    const id = trackGroupId(track);
    if (!groups.has(id)) {
      groups.set(id, { id, label: track.group || trackTargetLabel(track), tracks: [], indexes: [] });
    }
    const group = groups.get(id);
    group.tracks.push(track);
    group.indexes.push(index);
  });
  return [...groups.values()];
}

export function setTrackGroup(clip, indexes, group) {
  const name = typeof group === 'string' ? group.trim() : '';
  if (!clip || !Array.isArray(clip.tracks)) return { ok: false, message: 'No clip is loaded.' };
  if (!name) return { ok: false, message: 'Track group needs a name.' };
  if (!Array.isArray(indexes) || !indexes.length) return { ok: false, message: 'Choose at least one track.' };
  let changed = 0;
  indexes.forEach((index) => {
    const track = clip.tracks[index];
    if (!track) return;
    track.group = name;
    changed += 1;
  });
  if (!changed) return { ok: false, message: 'No matching tracks.' };
  commit(`Group tracks: ${name}`);
  emit('timeline:changed');
  return { ok: true, message: `Moved ${changed} track${changed === 1 ? '' : 's'} into “${name}”.`, changed, group: name };
}

export function renameTrackGroup(clip, from, to) {
  const name = typeof to === 'string' ? to.trim() : '';
  if (!clip || !Array.isArray(clip.tracks) || !from) return { ok: false, message: 'Choose a track group first.' };
  if (!name) return { ok: false, message: 'Track group needs a name.' };
  let changed = 0;
  clip.tracks.forEach((track) => {
    if (trackGroupId(track) !== from) return;
    track.group = name;
    changed += 1;
  });
  if (!changed) return { ok: false, message: 'No tracks in that group.' };
  commit(`Rename track group: ${name}`);
  emit('timeline:changed');
  return { ok: true, message: `Renamed ${changed} track${changed === 1 ? '' : 's'} to “${name}”.`, changed, group: name };
}

export const TRANSFORM_PATHS = ['position', 'quaternion', 'scale'];

function finishTrackKey(result, { remove, addCommit, removeCommit }) {
  if (!result.ok) return result;
  if (!remove) player.clip.duration = Math.max(player.clip.duration || 0, snapTime(player.time));
  applyAt(player.time);
  commit(remove ? removeCommit : addCommit);
  emit('timeline:changed');
  return result;
}

/** Key or remove one particle parameter on the active clip at the playhead. */
export function keyVfxTrack({ target, param, value, remove = false } = {}) {
  if (!player.clip) return { ok: false, message: 'Create a clip first.' };
  if (!target?.isPoints || !target.userData?.id) return { ok: false, message: 'Select a particle system first.' };
  const t = snapTime(player.time);
  const result = upsertVfxTrackKey(player.clip.tracks, {
    targetId: target.userData.id,
    param,
    value,
    time: t,
    remove,
  });
  return finishTrackKey(result, { remove, addCommit: 'Key VFX parameter', removeCommit: 'Remove VFX key' });
}

/** Current particle uniform for a VFX parameter, used to seed the control. */
export function vfxParamValue(target, param) {
  const uniform = target?.material?.uniforms?.[VFX_UNIFORMS[param]];
  return Number.isFinite(Number(uniform?.value)) ? Number(uniform.value) : Number(target?.userData?.vfx?.params?.[param] ?? 0);
}

export function cameraShakeState(clip = player.clip) {
  return normalizeCameraShake(clip?.cameraShake);
}

/** Toggle or adjust the clip-level handheld camera shake. */
export function setCameraShake(patch = {}) {
  if (!player.clip) return { ok: false, message: 'Create a clip first.' };
  const shake = normalizeCameraShake({ ...cameraShakeState(), ...patch });
  player.clip.cameraShake = shake;
  applyAt(player.time);
  commit('Camera shake');
  emit('timeline:changed');
  return { ok: true, shake, message: `Camera shake ${shake.enabled ? 'on' : 'off'} · ${Math.round(shake.intensity * 100)}%` };
}

export function toggleCameraShake() {
  return setCameraShake({ enabled: !cameraShakeState().enabled });
}

export function keyCameraTrack({ which, value, remove = false } = {}) {
  if (!player.clip) return { ok: false, message: 'Create a clip first.' };
  const t = snapTime(player.time);
  const result = upsertCameraTrackKey(player.clip.tracks, { which, value, time: t, remove });
  return finishTrackKey(result, { remove, addCommit: 'Key camera', removeCommit: 'Remove camera key' });
}

export function keyShaderTrack({ target, param, value, remove = false } = {}) {
  if (!player.clip) return { ok: false, message: 'Create a clip first.' };
  if (!target?.material?.userData?.shaderGraph || !target.userData?.id) {
    return { ok: false, message: 'Select a shader graph mesh first.' };
  }
  const t = snapTime(player.time);
  const result = upsertShaderTrackKey(player.clip.tracks, {
    targetId: target.userData.id,
    param,
    value,
    time: t,
    remove,
  });
  return finishTrackKey(result, { remove, addCommit: 'Key shader parameter', removeCommit: 'Remove shader key' });
}

/** Current shader-graph uniform for a parameter, used to seed the key control. */
export function shaderParamValue(target, param) {
  const uniform = target?.material?.uniforms?.[SHADER_TRACK_UNIFORMS[param]];
  return Number.isFinite(Number(uniform?.value)) ? Number(uniform.value) : 0;
}

export function addTransformKeys({ remove = false, paths = TRANSFORM_PATHS } = {}) {
  ensureProjectClips();
  const wanted = TRANSFORM_PATHS.filter((path) => paths.includes(path));
  if (!wanted.length) return { ok: false, message: 'Choose at least one transform channel.' };
  const char = app.characters.get(app.selection[0]?.userData?.id) || app.characters.get(app.selection[0]?.parent?.userData?.id);
  const targets = char ? [char.group] : [...app.selection];
  if (!player.clip) {
    return { ok: false, message: 'Create a clip first.' };
  }
  if (!targets.length) return { ok: false, message: 'Select an object or character first.' };
  const t = snapTime(player.time);
  targets.forEach((target) => {
    const id = target.userData?.id;
    if (!id) return;
    wanted.forEach((path) => {
      const value = path === 'position' ? target.position.toArray() : path === 'quaternion' ? target.quaternion.toArray() : target.scale.toArray();
      const existing = player.clip.tracks.find((tr) => tr.targetId === id && tr.path === path && !tr.bone);
      if (remove && existing) {
        existing.keys = existing.keys.filter((k) => Math.abs(k.t - t) > 0.02);
      } else if (existing) {
        insertKey(existing, t, value);
      } else {
        player.clip.tracks.push({ targetId: id, path, keys: [{ t, v: value }] });
      }
    });
  });
  player.clip.tracks = player.clip.tracks.filter((track) => track.keys?.length);
  player.clip.duration = Math.max(player.clip.duration || 0, t);
  const label = remove ? 'Remove keyframe' : 'Keyframe';
  commit(label);
  emit('timeline:changed');
  return { ok: true, message: `${remove ? 'Removed' : 'Keyed'} ${wanted.join(', ')} at ${t.toFixed(2)}s` };
}

export function validateClip(clip) {
  const errors = [];
  const warnings = [];
  if (!clip || typeof clip !== 'object') {
    return { ok: false, errors: ['The clip payload is missing.'], warnings };
  }
  if (clip.format != null && clip.format !== CLIP_FORMAT) errors.push(`Unsupported clip format “${clip.format}”.`);
  const version = Number(clip.version ?? CLIP_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    errors.push(`Unsupported clip version “${clip.version}”.`);
  } else if (version > CLIP_VERSION) {
    errors.push(`This clip uses version ${version}; this studio supports version ${CLIP_VERSION}.`);
  }
  if (!Number.isFinite(clip.duration) || clip.duration <= 0) errors.push('Clips need a positive duration.');
  if (!Array.isArray(clip.tracks)) errors.push('Clips need a tracks array.');
  const tracks = Array.isArray(clip.tracks) ? clip.tracks : [];
  validateTrackList(tracks, errors);
  if (clip.loopStart != null || clip.loopEnd != null) {
    const start = Number(clip.loopStart ?? 0);
    const end = Number(clip.loopEnd ?? clip.duration);
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      errors.push('The loop region must be two finite times.');
    } else if (!(end > start) || start < 0 || end > Number(clip.duration) + 1e-6) {
      errors.push('The loop region must sit inside the clip with the end after the start.');
    }
  }
  if (clip.markers != null && !Array.isArray(clip.markers)) {
    errors.push('Clip markers must be an array.');
  }
  const markerIds = new Set();
  (Array.isArray(clip.markers) ? clip.markers : []).forEach((marker, index) => {
    if (typeof marker?.id !== 'string' || !marker.id) errors.push(`Marker ${index} needs an id.`);
    else if (markerIds.has(marker.id)) errors.push(`Marker id “${marker.id}” is repeated.`);
    else markerIds.add(marker.id);
    if (!Number.isFinite(marker?.t) || marker.t < 0 || marker.t > Number(clip.duration) + 1e-6) {
      errors.push(`Marker ${index} sits outside the clip.`);
    }
    if (typeof marker?.label !== 'string' || !marker.label.trim()) errors.push(`Marker ${index} needs a label.`);
  });
  if (clip.layers != null) {
    if (!Array.isArray(clip.layers)) errors.push('Clip blend layers must be an array.');
    else {
      const layerIds = new Set();
      clip.layers.forEach((layer, index) => {
        if (!layer || typeof layer !== 'object' || Array.isArray(layer)) {
          errors.push(`Blend layer ${index} is malformed.`);
          return;
        }
        if (typeof layer.id !== 'string' || !layer.id) errors.push(`Blend layer ${index} needs an id.`);
        else if (layerIds.has(layer.id)) errors.push(`Blend layer id “${layer.id}” is repeated.`);
        else layerIds.add(layer.id);
        if (typeof layer.name !== 'string' || !layer.name.trim()) errors.push(`Blend layer ${index} needs a name.`);
        if (typeof layer.clipId !== 'string' || !layer.clipId) errors.push(`Blend layer ${index} needs a source clip.`);
        else if (layer.clipId === clip.id) errors.push(`Blend layer ${index} cannot blend the clip with itself.`);
        const weight = Number(layer.weight);
        if (!Number.isFinite(weight) || weight < 0 || weight > 1) {
          errors.push(`Blend layer ${index} weight must be between 0 and 1.`);
        }
        if (layer.muted != null && typeof layer.muted !== 'boolean') {
          errors.push(`Blend layer ${index} mute flag must be true or false.`);
        }
        if (layer.mode != null && !CLIP_LAYER_MODES.includes(layer.mode)) {
          errors.push(`Blend layer ${index} mode must be “blend” or “additive”.`);
        }
      });
    }
  }
  if (!tracks.length) warnings.push('The clip has no tracks; it is valid but contains no animation.');
  return { ok: errors.length === 0, errors, warnings, stats: { tracks: tracks.length, duration: clip.duration } };
}

/** Shared key/track validation for the clip and any future layered tracks. */
function validateTrackList(tracks, errors, prefix = 'Track') {
  tracks.forEach((track, index) => {
    if (!track?.targetId) errors.push(`${prefix} ${index} has no target.`);
    if (!track?.path) errors.push(`${prefix} ${index} has no path.`);
    if (track?.group != null && (typeof track.group !== 'string' || !track.group.trim())) {
      errors.push(`${prefix} ${index} group must be a non-empty string.`);
    }
    if (!Array.isArray(track?.keys) || !track.keys.length) errors.push(`${prefix} ${index} has no keys.`);
    (track?.keys || []).forEach((key, keyIndex) => {
      if (!Number.isFinite(key?.t) || key.t < 0) errors.push(`${prefix} ${index} key ${keyIndex} has an invalid time.`);
      if (key?.v == null) errors.push(`${prefix} ${index} key ${keyIndex} has no value.`);
      if (track.path === 'quaternion' && Array.isArray(key?.v) && key.v.length !== 4) {
        errors.push(`${prefix} ${index} key ${keyIndex} has a non-quaternion value.`);
      }
      if (key?.ease != null && !KEY_EASINGS.includes(key.ease)) {
        errors.push(`${prefix} ${index} key ${keyIndex} has an unknown easing “${key.ease}”.`);
      }
    });
  });
}

/**
 * Clip migrations, keyed by the version they upgrade from. Version 0 is a
 * legacy clip with no format/version fields; version 1 is current.
 */
const CLIP_MIGRATIONS = new Map([
  [
    0,
    (clip) => ({
      ...clip,
      format: CLIP_FORMAT,
      version: 1,
      fps: Number.isFinite(clip.fps) ? clip.fps : 30,
      loop: clip.loop !== false,
    }),
  ],
]);

export function migrateClip(input) {
  if (!input || typeof input !== 'object') return { ok: false, message: 'The clip payload is missing.', applied: [] };
  const clip = JSON.parse(JSON.stringify(input));
  const from = Number.isInteger(clip.version) ? clip.version : 0;
  const applied = [];
  let version = from;
  while (version < CLIP_VERSION) {
    const migrate = CLIP_MIGRATIONS.get(version);
    if (!migrate) return { ok: false, message: `No clip migration from version ${version}.`, from, applied };
    Object.assign(clip, migrate(clip));
    applied.push(version);
    const next = Number(clip.version);
    if (!Number.isInteger(next) || next <= version) {
      return { ok: false, message: `Clip migration from version ${version} did not advance the version.`, from, applied };
    }
    version = next;
  }
  clip.format = clip.format || CLIP_FORMAT;
  clip.version = CLIP_VERSION;
  const check = validateClip(clip);
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors, from, applied };
  return { ok: true, clip, from, to: CLIP_VERSION, applied };
}

export function duplicateClip(clipId = player.clip?.id, { name } = {}) {
  ensureProjectClips();
  const source = app.clips.find((clip) => clip.id === clipId);
  if (!source) return null;
  const copy = JSON.parse(JSON.stringify(source));
  copy.id = newId('clip');
  copy.name = name || `${source.name} Copy`;
  copy.createdAt = Date.now();
  app.clips.push(copy);
  app.project.activeClipId = copy.id;
  app.activeClipId = copy.id;
  player.time = 0;
  syncClip();
  commit('Duplicate clip');
  emit('timeline:changed');
  return copy;
}

export function addPoseKeys() {
  ensureProjectClips();
  const char = [...app.characters.values()].find((c) => app.selection.includes(c.group)) || [...app.characters.values()][0];
  if (!char || !player.clip) return { ok: false, message: 'Select a character with a clip loaded.' };
  const t = snapTime(player.time);
  char.boneList.forEach((bone) => {
    const existing = player.clip.tracks.find((tr) => tr.targetId === char.id && tr.path === 'quaternion' && tr.bone === bone.name);
    const value = bone.quaternion.toArray();
    if (existing) insertKey(existing, t, value);
    else player.clip.tracks.push({ targetId: char.id, bone: bone.name, path: 'quaternion', keys: [{ t, v: value }] });
  });
  const hips = char.bones.Hips;
  const hipsTrack = player.clip.tracks.find((tr) => tr.targetId === char.id && tr.path === 'position' && tr.bone === 'Hips');
  if (hipsTrack) insertKey(hipsTrack, t, hips.position.toArray());
  else player.clip.tracks.push({ targetId: char.id, bone: 'Hips', path: 'position', keys: [{ t, v: hips.position.toArray() }] });
  Object.entries(char.expression).forEach(([key, value]) => {
    const existing = player.clip.tracks.find((tr) => tr.targetId === char.id && tr.path === `expr:${key}`);
    if (existing) insertKey(existing, t, value);
    else player.clip.tracks.push({ targetId: char.id, path: `expr:${key}`, keys: [{ t, v: value }] });
  });
  player.clip.duration = Math.max(player.clip.duration || 0, t);
  commit('Pose keyframe');
  emit('timeline:changed');
  return { ok: true, message: `Pose captured at ${t.toFixed(2)}s` };
}

function insertKey(track, t, value, ease) {
  const existing = track.keys.find((k) => Math.abs(k.t - t) < 0.02);
  if (existing) {
    existing.v = value;
    if (ease) existing.ease = ease;
    return;
  }
  track.keys.push({ t, v: value, ...(ease ? { ease } : {}) });
  track.keys.sort((a, b) => a.t - b.t);
}

export function deleteKeyAt(time) {
  if (!player.clip) return 0;
  const tolerance = 0.04;
  let count = 0;
  player.clip.tracks.forEach((track) => {
    const before = track.keys.length;
    track.keys = track.keys.filter((k) => Math.abs(k.t - time) > tolerance);
    count += before - track.keys.length;
  });
  player.clip.tracks = player.clip.tracks.filter((tr) => tr.keys.length > 0);
  commit('Delete keyframes');
  emit('timeline:changed');
  return count;
}

export function removeTrack(targetId, path, bone) {
  if (!player.clip) return;
  player.clip.tracks = player.clip.tracks.filter(
    (tr) => !(tr.targetId === targetId && tr.path === path && (bone ? tr.bone === bone : true)),
  );
  commit('Remove track');
  emit('timeline:changed');
}

export function setClipDuration(duration) {
  if (!player.clip) return;
  player.clip.duration = Math.max(0.2, duration);
  commit('Clip duration');
  emit('timeline:changed');
}

export function createEmptyClip(name = 'New Clip', duration = 3) {
  ensureProjectClips();
  const clip = {
    id: newId('clip'),
    name,
    duration,
    fps: 30,
    loop: true,
    tracks: [],
    source: 'manual',
  };
  app.clips.push(clip);
  app.project.activeClipId = clip.id;
  app.activeClipId = clip.id;
  syncClip();
  commit('Create clip');
  emit('timeline:changed');
  return clip;
}

export function bakeCharacterPoseClip(char, name, frames) {
  if (!char) return null;
  const tracks = [];
  char.boneList.forEach((bone) => {
    const keys = frames.map((f) => ({ t: f.t, v: f.quat[bone.name] })).filter((k) => k.v);
    if (keys.length) tracks.push({ targetId: char.id, bone: bone.name, path: 'quaternion', keys });
  });
  const duration = frames.length ? frames[frames.length - 1].t : 1;
  return addClip({ id: newId('clip'), name, duration, fps: 30, loop: true, tracks, source: 'bake' });
}

export { insertKey };
