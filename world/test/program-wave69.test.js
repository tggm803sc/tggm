/** Wave 64 — W3-45/46/47/48/50 film workflow. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import {
  addShot,
  applyCinematicTemplate,
  captureShotVersion,
  ensureFilm,
  restoreShotVersion,
  updateShot,
} from '../src/film/storyboard.js';
import { filmAtTime, filmTimeline, totalFilmDuration } from '../src/film/timeline.js';
import { transitionState } from '../src/film/transitions.js';
import { buildFilmManifest, validateFilmManifest } from '../src/film/manifest.js';
import { CINEMATIC_TEMPLATES } from '../src/film/templates.js';
import { setupStudio } from '../test-support/studio-harness.js';

test('W3-47 film timeline maps global time to shots and restores totals', () => {
  setupStudio();
  const film = ensureFilm();
  const first = addShot({ name: 'One', duration: 2 });
  addShot({ name: 'Two', duration: 3 });
  const rows = filmTimeline(film);
  assert.equal(rows.length, 3);
  assert.equal(rows[1].start, 2.5);
  assert.equal(totalFilmDuration(film), 7.5);
  const at = filmAtTime(film, 4.8);
  assert.equal(at.index, 2);
  assert.ok(Math.abs(at.local - 0.3) < 1e-9);
  assert.equal(at.shot.name, 'Two');
  assert.equal(film.shots[1].id, first.id, 'added shots keep their generated IDs');
});

test('W3-46 transitions preview fade, whip and cut deterministically', () => {
  const fade = transitionState({ transition: 'fade' }, { name: 'Next' }, 0.5);
  assert.equal(fade.opacity, 1);
  assert.match(fade.label, /Next/);
  const whip = transitionState({ transition: 'whip' }, null, 0.8);
  assert.ok(whip.offsetX > 0);
  assert.equal(transitionState({ transition: 'cut' }, null, 0.5).opacity, 0);
});

test('W3-45 shot versions capture and restore the edit', () => {
  setupStudio();
  const shot = addShot({ name: 'Versioned', duration: 4, transition: 'cut' });
  updateShot(shot.id, { prompt: 'take one' });
  const saved = captureShotVersion(shot.id, { name: 'Take one' });
  assert.equal(saved.ok, true);
  updateShot(shot.id, { prompt: 'take two', duration: 9 });
  const restored = restoreShotVersion(shot.id, saved.version.id);
  assert.equal(restored.ok, true);
  assert.equal(ensureFilm().shots.find((entry) => entry.id === shot.id).prompt, 'take one');
  assert.equal(ensureFilm().shots.find((entry) => entry.id === shot.id).duration, 4);
});

test('W3-48 film manifest validates times, clips and camera metadata', () => {
  setupStudio();
  const film = ensureFilm();
  const manifest = buildFilmManifest(film, { projectName: app.project.name, clips: app.project.clips, cameras: [{ id: 'cam1', name: 'Main', type: 'perspective' }] });
  assert.equal(manifest.format, 'tgg-film-manifest');
  assert.equal(manifest.shotCount, film.shots.length);
  assert.equal(manifest.shots[0].clipName, 'Base Clip');
  assert.equal(validateFilmManifest(manifest).ok, true);
  assert.equal(validateFilmManifest({ format: 'tgg-film-manifest', version: 1, shots: [{ id: 'x', start: 'bad' }] }).ok, false);
});

test('W3-50 cinematic templates apply pacing and transitions without new IDs', () => {
  setupStudio();
  const template = CINEMATIC_TEMPLATES.find((entry) => entry.id === 'chase');
  const result = applyCinematicTemplate(template.id);
  assert.equal(result.ok, true);
  const film = ensureFilm();
  assert.equal(film.shots.length, template.shots);
  assert.equal(film.template, 'chase');
  assert.equal(film.shots[1].transition, 'whip');
  const ids = new Set(film.shots.map((shot) => shot.id));
  assert.equal(ids.size, film.shots.length);
});
