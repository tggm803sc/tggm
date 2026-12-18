/**
 * Storyboard and shot model for the film workspace. Shots reference the live
 * scene: a camera move, a subject, a clip and a creative prompt.
 */
import * as THREE from 'three';
import { app, commit, emit, newId } from '../core/state.js';
import { view, getCameraState } from '../core/scene.js';
import { emptyFilm } from '../core/project.js';
import { anyCharacter } from '../character/humanoid.js';
import { applyTemplateTransitions, cinematicTemplate } from './templates.js';

export function activeFilm() {
  if (!app.project) return null;
  if (!app.project.film) app.project.film = emptyFilm();
  if (!Array.isArray(app.project.film.shots)) app.project.film.shots = [];
  return app.project.film;
}

export function ensureFilm() {
  const film = activeFilm();
  // Panels can mount for a beat before a project exists; never crash a first
  // paint over a missing model.
  if (!film) return emptyFilm();
  if (!film.title) film.title = 'Untitled Film';
  return film;
}

export function subjectCenter(subject) {
  if (!subject) return new THREE.Vector3(0, 1.1, 0);
  const box = new THREE.Box3().setFromObject(subject);
  if (!Number.isFinite(box.min.x)) return subject.position.clone().add(new THREE.Vector3(0, 1, 0));
  return box.getCenter(new THREE.Vector3());
}

export function subjectHeight(subject) {
  if (!subject) return 1.8;
  const box = new THREE.Box3().setFromObject(subject);
  return Number.isFinite(box.min.y) ? Math.max(box.max.y - box.min.y, 0.4) : 1.8;
}

function cameraAt(center, angle, distance, height, targetHeight) {
  return {
    position: [
      center.x + Math.sin(angle) * distance,
      height,
      center.z + Math.cos(angle) * distance,
    ],
    target: [center.x, targetHeight, center.z],
  };
}

export function defaultShotCamera() {
  const camera = getCameraState();
  const pos = new THREE.Vector3().fromArray(camera.position);
  const target = new THREE.Vector3().fromArray(camera.target);
  const dir = pos.clone().sub(target);
  const closer = target.clone().add(dir.multiplyScalar(0.86));
  return {
    from: { position: camera.position, target: camera.target },
    to: { position: closer.toArray(), target: camera.target },
  };
}

export function addShot(patch = {}) {
  const film = ensureFilm();
  const char = anyCharacter();
  const shot = {
    id: newId('shot'),
    name: `Shot ${film.shots.length + 1}`,
    scene: patch.scene || 'INT. TGG STAGE — NIGHT',
    duration: patch.duration || 3.5,
    camera: patch.camera || defaultShotCamera(),
    subjectId: patch.subjectId || char?.id || null,
    clipId: patch.clipId || app.project?.activeClipId || null,
    action: patch.action || 'Idle',
    prompt: patch.prompt || 'A cinematic beat in the TGG universe.',
    transition: patch.transition || 'cut',
    ...patch,
  };
  film.shots.push(shot);
  commit('Add shot');
  emit('film:changed', { film });
  return shot;
}

export function updateShot(id, patch) {
  const film = ensureFilm();
  const shot = film.shots.find((s) => s.id === id);
  if (!shot) return null;
  Object.assign(shot, patch);
  commit('Update shot');
  emit('film:changed', { film });
  return shot;
}

export function deleteShot(id) {
  const film = ensureFilm();
  const i = film.shots.findIndex((s) => s.id === id);
  if (i < 0) return;
  film.shots.splice(i, 1);
  commit('Delete shot');
  emit('film:changed', { film });
}

export function duplicateShot(id) {
  const film = ensureFilm();
  const i = film.shots.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const copy = JSON.parse(JSON.stringify(film.shots[i]));
  copy.id = newId('shot');
  copy.name = `${copy.name} copy`;
  film.shots.splice(i + 1, 0, copy);
  commit('Duplicate shot');
  emit('film:changed', { film });
  return copy;
}

export function moveShot(id, delta) {
  const film = ensureFilm();
  const i = film.shots.findIndex((s) => s.id === id);
  if (i < 0) return;
  const next = THREE.MathUtils.clamp(i + delta, 0, film.shots.length - 1);
  if (next === i) return;
  const [shot] = film.shots.splice(i, 1);
  film.shots.splice(next, 0, shot);
  commit('Reorder shots');
  emit('film:changed', { film });
}

export function captureShotVersion(id, { name } = {}) {
  const film = ensureFilm();
  const shot = film.shots.find((entry) => entry.id === id);
  if (!shot) return { ok: false, message: 'That shot no longer exists.' };
  const versions = Array.isArray(shot.versions) ? shot.versions.slice(-9) : [];
  const version = {
    id: newId('version'),
    name: name || `Version ${versions.length + 1}`,
    at: Date.now(),
    data: JSON.parse(JSON.stringify({
      name: shot.name,
      camera: shot.camera,
      duration: shot.duration,
      action: shot.action,
      clipId: shot.clipId,
      prompt: shot.prompt,
      transition: shot.transition,
    })),
  };
  shot.versions = [...versions, version];
  commit('Save shot version');
  emit('film:changed', { film });
  return { ok: true, version, message: `Saved “${version.name}”.` };
}

export function restoreShotVersion(id, versionId) {
  const film = ensureFilm();
  const shot = film.shots.find((entry) => entry.id === id);
  const version = shot?.versions?.find((entry) => entry.id === versionId);
  if (!shot || !version) return { ok: false, message: 'That shot version was not found.' };
  Object.assign(shot, JSON.parse(JSON.stringify(version.data)));
  commit('Restore shot version');
  emit('film:changed', { film });
  return { ok: true, version, message: `Restored “${version.name}”.` };
}

export function applyCinematicTemplate(templateId) {
  const template = cinematicTemplate(templateId);
  if (!template) return { ok: false, message: 'Choose a cinematic template.' };
  const film = generateStoryboard({
    logline: template.logline,
    title: template.label,
    shotCount: template.shots,
    subject: anyCharacter()?.group,
  });
  const applied = applyTemplateTransitions(film, template.id);
  if (applied.ok) {
    commit(`Cinematic template: ${template.label}`);
    emit('film:changed', { film });
  }
  return { ...applied, film };
}

export function captureCameraInto(id, which = 'from') {
  const camera = getCameraState();
  const film = ensureFilm();
  const shot = film.shots.find((s) => s.id === id);
  if (!shot) return;
  shot.camera = shot.camera || {};
  shot.camera[which] = { position: camera.position, target: camera.target };
  commit('Capture shot camera');
  emit('film:changed', { film });
}

export function previewShotCamera(shot, t = 0) {
  if (!shot?.camera) return;
  const from = shot.camera.from;
  const to = shot.camera.to || from;
  const fromPos = new THREE.Vector3().fromArray(from.position);
  const toPos = new THREE.Vector3().fromArray(to.position);
  const fromTarget = new THREE.Vector3().fromArray(from.target);
  const toTarget = new THREE.Vector3().fromArray(to.target);
  view.camera.position.lerpVectors(fromPos, toPos, t);
  view.controls.target.lerpVectors(fromTarget, toTarget, t);
  view.controls.update();
}

export function filmDuration(film = ensureFilm()) {
  return film.shots.reduce((total, shot) => total + (shot.duration || 3), 0);
}

export function shotActionForMood(mood) {
  if (mood === 'energetic') return ['dance', 'jump', 'cheer', 'run'];
  if (mood === 'calm') return ['idle', 'wave', 'stretch'];
  return ['idle', 'wave', 'dance'];
}

function titleFromLogline(logline = '') {
  const words = logline
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
  if (!words.length) return 'Untitled Film';
  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Local storyboard generator: a director's coverage template that adapts to
 * the subject's scale, the environment and the energy of the logline.
 */
export function generateStoryboard({
  logline = 'A new artist steps into the TGG universe.',
  title,
  scene,
  shotCount = 4,
  subject,
} = {}) {
  const film = ensureFilm();
  const char = subject || anyCharacter();
  const target = char?.group || subject || null;
  const center = subjectCenter(target);
  const height = subjectHeight(target);
  const env = app.project?.env?.preset || 'studio';
  const sceneNames = {
    studio: 'INT. TGG STAGE — NIGHT',
    cityNight: 'EXT. NEON DISTRICT — NIGHT',
    desertDusk: 'EXT. SALT FLATS — DUSK',
    forest: 'EXT. VERDANT GROVE — DAY',
    space: 'INT. ORBITAL DECK — NIGHT',
    ocean: 'EXT. TIDAL SHORE — DAY',
    saltFlats: 'EXT. SALT FLATS — DAY',
    club: 'INT. UNDERGROUND CLUB — NIGHT',
    dojo: 'INT. DOJO — DUSK',
    snow: 'EXT. SNOWFIELD — DAY',
  };
  const lowEnergy = /slow|quiet|calm|grief|memory|silent|lost|alone|dream|portrait/i.test(logline);
  const highEnergy = /fight|chase|dance|party|run|energy|explode|battle|race|wild|celebrat/i.test(logline);
  const mood = highEnergy ? 'energetic' : lowEnergy ? 'calm' : 'balanced';
  const actions = shotActionForMood(mood);
  const clips = app.project?.clips || [];
  const searchClip = (kind) => {
    if (!char) return app.project?.activeClipId || null;
    const found = clips.find((c) => c.characterId === char.id && c.name.toLowerCase().includes(kind));
    return found?.id || app.project?.activeClipId || null;
  };

  const angle = Math.atan2(view.camera.position.x - center.x, view.camera.position.z - center.z);
  const baseTarget = [center.x, center.y, center.z];
  const wide = Math.max(4.2, height * 2.3);
  const medium = Math.max(2.4, height * 1.35);
  const close = Math.max(1.15, height * 0.62);
  const eyeLevel = center.y + height * 0.38;

  const templates = [
    {
      name: 'Establishing',
      duration: 5,
      from: cameraAt(center, angle, wide * 1.2, eyeLevel + height * 0.55, center.y),
      to: cameraAt(center, angle + 0.25, wide, eyeLevel + height * 0.35, center.y),
      action: actions[0],
      prompt: `Establish the world: ${logline}`,
      transition: 'fade',
    },
    {
      name: 'Medium',
      duration: 4,
      from: cameraAt(center, angle - 0.7, medium * 1.35, eyeLevel, center.y + height * 0.05),
      to: cameraAt(center, angle - 0.45, medium, eyeLevel - height * 0.02, center.y + height * 0.06),
      action: actions[1],
      prompt: `Move in on the subject. ${logline}`,
      transition: 'cut',
    },
    {
      name: mood === 'energetic' ? 'Action' : 'Detail',
      duration: 3.6,
      from: cameraAt(center, angle + 1.15, medium * 1.15, eyeLevel + height * 0.12, center.y + height * 0.08),
      to: cameraAt(center, angle + 0.65, medium * 0.86, eyeLevel + height * 0.06, center.y + height * 0.1),
      action: actions[2] || actions[0],
      prompt:
        mood === 'energetic'
          ? 'High-energy movement, camera pushing with the performance.'
          : 'Texture and detail — quiet tension before the turn.',
      transition: 'cut',
    },
    {
      name: 'Hero',
      duration: 4.2,
      from: cameraAt(center, angle - 0.2, close, center.y + height * 0.5, center.y + height * 0.1),
      to: cameraAt(center, angle + 0.08, close * 0.8, center.y + height * 0.46, center.y + height * 0.12),
      action: actions[3] || actions[1],
      prompt: `The hero beat. ${logline}`,
      transition: 'fade',
    },
    {
      name: 'Insert',
      duration: 2.8,
      from: cameraAt(center, angle + 1.8, medium * 0.75, eyeLevel + height * 0.02, center.y + height * 0.04),
      to: cameraAt(center, angle + 1.45, medium * 0.62, eyeLevel - height * 0.02, center.y + height * 0.05),
      action: actions[1],
      prompt: 'An insert beat: hands, texture, a detail that carries the story.',
      transition: 'cut',
    },
    {
      name: 'Finale',
      duration: 5,
      from: cameraAt(center, angle - 0.35, wide, eyeLevel + height * 0.28, center.y + height * 0.05),
      to: cameraAt(center, angle + 0.2, wide * 1.35, eyeLevel + height * 0.5, center.y + height * 0.2),
      action: actions[3] || actions[2] || actions[0],
      prompt: 'Pull back for the final image — the world keeps moving.',
      transition: 'fade',
    },
  ];

  const chosen = templates.slice(0, THREE.MathUtils.clamp(shotCount, 1, 6));
  film.title = title || titleFromLogline(logline);
  film.logline = logline;
  film.scene = scene || sceneNames[env] || 'INT. TGG STAGE — NIGHT';
  film.placements = chosen.map((tpl) => {
    const actionKey = String(tpl.action);
    return {
      id: newId('shot'),
      name: tpl.name,
      scene: film.scene,
      duration: tpl.duration,
      camera: {
        from: { position: tpl.from.position, target: baseTarget.map((v, i) => (i === 1 ? tpl.from.target[1] : v)) },
        to: { position: tpl.to.position, target: baseTarget.map((v, i) => (i === 1 ? tpl.to.target[1] : v)) },
      },
      subjectId: char?.id || null,
      clipId: searchClip(actionKey),
      action: actionKey.charAt(0).toUpperCase() + actionKey.slice(1),
      prompt: tpl.prompt,
      transition: tpl.transition,
    };
  });
  film.shots = film.placements;
  delete film.placements;
  commit('Generate storyboard');
  emit('film:changed', { film });
  return film;
}

export function applyFilmFromData(filmData) {
  if (!filmData) return;
  app.project.film = filmData;
  commit('Load film');
  emit('film:changed', { film: filmData });
}

export function selectShotById(id) {
  const film = ensureFilm();
  return film.shots.find((s) => s.id === id) || null;
}

export function setFilm(title, logline) {
  const film = ensureFilm();
  if (title != null) film.title = title;
  if (logline != null) film.logline = logline;
  commit('Film details');
  emit('film:changed', { film });
}
