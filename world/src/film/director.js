/**
 * The Director plays a shot or an entire film: animated camera, referenced
 * character clip, per-shot progress. The recorder listens to the same run so
 * what you see is exactly what is captured.
 */
import * as THREE from 'three';
import { app, emit, newId } from '../core/state.js';
import { view, getCameraState, setCameraState, setOrbitLock } from '../core/scene.js';
import { applyAt, player, syncClip } from '../anim/timeline.js';
import { buildClip } from '../anim/clips.js';
import { anyCharacter } from '../character/humanoid.js';
import { activeFilm, ensureFilm, filmDuration, previewShotCamera, subjectCenter } from './storyboard.js';
import { filmAtTime } from './timeline.js';
import { transitionState } from './transitions.js';

export const director = {
  active: false,
  playing: false,
  film: null,
  shotIndex: 0,
  shot: null,
  time: 0,
  elapsed: 0,
  total: 0,
  saved: null,
  resolve: null,
  callbacks: {},
  ephemeralClip: null,
};

let initialized = false;

export function initDirector() {
  if (initialized) return;
  initialized = true;
  view.frameCallbacks.add((delta) => tick(delta));
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function cameraLerp(from, to, t) {
  const p = new THREE.Vector3().fromArray(from.position);
  const q = new THREE.Vector3().fromArray(to.position);
  const tp = new THREE.Vector3().fromArray(from.target);
  const tq = new THREE.Vector3().fromArray(to.target);
  view.camera.position.lerpVectors(p, q, easeInOut(t));
  view.controls.target.lerpVectors(tp, tq, easeInOut(t));
  view.camera.lookAt(view.controls.target);
}

function prepareClip(shot) {
  const char =
    (shot.subjectId && app.characters.get(shot.subjectId)) ||
    (shot.subjectId && [...app.characters.values()].find((c) => c.id === shot.subjectId)) ||
    anyCharacter();
  if (!char) return null;
  let clip = app.clips.find((c) => c.id === shot.clipId);
  if (!clip) {
    const action = (shot.action || 'idle').toLowerCase();
    const kind = ['idle', 'walk', 'run', 'wave', 'dance', 'cheer', 'jump', 'stretch'].includes(action)
      ? action
      : 'idle';
    clip = buildClip(char, kind);
    if (clip) {
      clip.id = newId('preview');
      clip.name = `${clip.name} (preview)`;
      director.ephemeralClip = clip;
    }
  }
  return { char, clip };
}

function beginShot(index) {
  const film = director.film;
  if (!film || index >= film.shots.length) {
    finish();
    return;
  }
  director.shotIndex = index;
  director.shot = film.shots[index];
  director.time = 0;
  const { clip } = prepareClip(director.shot) || {};
  if (clip) {
    player.clip = clip;
    player.time = 0;
    player.duration = clip.duration;
    player.playing = false;
    applyAt(0);
    emit('timeline:clip', { clip });
  }
  emit('director:shot', { shot: director.shot, index, total: film.shots.length });
  director.callbacks.onShot?.(director.shot, index);
}

export function startFilm(film = ensureFilm(), { onShot, onProgress, onEnd } = {}) {
  if (!film?.shots?.length) {
    return Promise.resolve({ ok: false, message: 'This film has no shots yet.' });
  }
  if (director.active) stopFilm();
  director.film = film;
  director.total = filmDuration(film);
  director.elapsed = 0;
  director.playing = true;
  director.active = true;
  director.callbacks = { onShot, onProgress, onEnd };
  director.saved = {
    camera: getCameraState(),
    clipId: app.project?.activeClipId,
    clip: player.clip,
    time: player.time,
    playing: player.playing,
  };
  setOrbitLock('film', true);
  view.enabled = false;
  if (view.transform) view.transform.visible = false;
  player.playing = false;
  beginShot(0);
  emit('director:start', { film });
  return new Promise((resolve) => {
    director.resolve = resolve;
  });
}

export function playShot(shot, options = {}) {
  const film = activeFilm();
  const tempFilm = { ...film, shots: [shot] };
  return startFilm(tempFilm, options);
}

export function tick(delta) {
  if (!director.active || !director.playing || !director.shot) return;
  const shot = director.shot;
  const duration = Math.max(shot.duration || 3, 0.25);
  director.time += delta;
  director.elapsed += delta;
  const t = Math.min(1, director.time / duration);
  const camera = shot.camera || {};
  const from = camera.from || camera.to;
  const to = camera.to || camera.from;
  if (from && to) cameraLerp(from, to, t);

  if (player.clip) {
    player.time = Math.min(director.time, player.clip.duration || duration);
    applyAt(player.time);
    emit('timeline:tick', { time: player.time });
  }
  emit('director:tick', {
    time: director.time,
    elapsed: director.elapsed,
    progress: director.total ? director.elapsed / director.total : 0,
    shotProgress: t,
  });
  director.callbacks.onProgress?.({
    elapsed: director.elapsed,
    total: director.total,
    shotProgress: t,
    shot,
  });

  if (director.time >= duration) {
    if (director.shotIndex + 1 >= director.film.shots.length) {
      finish();
    } else {
      beginShot(director.shotIndex + 1);
    }
  }
}

function finish() {
  const film = director.film;
  const result = {
    ok: true,
    shots: film?.shots?.length || 0,
    duration: director.elapsed,
    film,
  };
  director.playing = false;
  director.active = false;
  const resolve = director.resolve;
  director.resolve = null;
  director.callbacks.onEnd?.(result);
  emit('director:end', result);
  restoreAfter();
  resolve?.(result);
}

export function stopFilm({ restore = true } = {}) {
  if (!director.active) return;
  director.playing = false;
  director.active = false;
  const resolve = director.resolve;
  director.resolve = null;
  emit('director:end', { ok: false, cancelled: true });
  // Restore hands the viewport back; a cancelled playback that skips restore
  // must release both the orbit lock and pointer input or the viewport stays
  // frozen.
  if (restore) restoreAfter();
  else {
    view.enabled = true;
    setOrbitLock('film', false);
  }
  resolve?.({ ok: false, cancelled: true });
}

function restoreAfter() {
  const saved = director.saved;
  director.saved = null;
  view.enabled = true;
  setOrbitLock('film', false);
  if (saved?.clipId) {
    app.project.activeClipId = saved.clipId;
    syncClip();
    if (player.clip) applyAt(saved.time || 0);
  } else {
    player.clip = saved?.clip || player.clip;
    player.time = saved?.time || 0;
  }
  if (view.transform) view.transform.visible = app.selection.length > 0;
  if (saved?.camera) setCameraState(saved.camera, true);
  director.ephemeralClip = null;
}

export function previewShot(shot) {
  if (!shot?.camera?.from) return;
  const from = shot.camera.from;
  view.camera.position.fromArray(from.position);
  view.controls.target.fromArray(from.target);
  view.controls.update();
}

export function currentShotInfo() {
  return {
    active: director.active,
    playing: director.playing,
    shotIndex: director.shotIndex,
    time: director.time,
    elapsed: director.elapsed,
    total: director.total,
    shot: director.shot,
  };
}

export function scrubFilm(time) {
  const film = director.film || activeFilm();
  const info = filmAtTime(film, time);
  if (!info.ok) return info;
  previewShotCamera(info.shot, info.progress);
  const nextShot = film.shots[info.index + 1] || null;
  emit('director:scrub', { ...info, time, transition: transitionState(info.shot, nextShot, info.progress) });
  return { ...info, transition: transitionState(info.shot, nextShot, info.progress) };
}

export function previewShotTransition(shotId, { progress = 0.5 } = {}) {
  const film = ensureFilm();
  const index = film.shots.findIndex((shot) => shot.id === shotId);
  if (index < 0) return { ok: false, message: 'That shot no longer exists.' };
  const state = transitionState(film.shots[index], film.shots[index + 1] || null, progress);
  return { ok: true, ...state, shot: film.shots[index], nextShot: film.shots[index + 1] || null };
}

export function frameSubjectForShot(shot) {
  const subject = shot?.subjectId ? app.characters.get(shot.subjectId) : null;
  const center = subjectCenter(subject?.group);
  return center;
}
