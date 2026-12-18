/**
 * Wave 32 — W4-23 storage abstraction.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, loadPrefs, saveAiPrefs, savePrefs } from '../src/core/state.js';
import { loadAutosave } from '../src/core/project.js';
import { browserStorage, createStorage, memoryStorage, storage } from '../src/core/storage.js';

const AUTOSAVE_KEY = 'tggcu:autosave:v1';
const SETTINGS_KEY = 'tggcu:settings:v1';
const AI_KEY = 'tggcu:ai:v1';

test('the memory backend behaves like localStorage', () => {
  const store = memoryStorage();
  assert.equal(store.getItem('missing'), null);
  store.setItem('a', 1);
  assert.equal(store.getItem('a'), '1', 'values are stored as strings');
  store.setItem('b', 'two');
  assert.equal(store.length, 2);
  assert.deepEqual([store.key(0), store.key(1)], ['a', 'b']);
  store.removeItem('a');
  assert.equal(store.getItem('a'), null);
  assert.equal(store.length, 1);
});

test('the wrapper reads and writes JSON with a fallback instead of throwing', () => {
  const local = createStorage(memoryStorage());
  assert.equal(local.persistent, true);
  assert.equal(local.readJSON('missing', { fallback: true }).fallback, true);
  assert.equal(local.writeJSON('doc', { objects: [1, 2] }), true);
  assert.deepEqual(local.readJSON('doc'), { objects: [1, 2] });
  assert.equal(local.set('text', 'raw'), true);
  assert.equal(local.get('text'), 'raw');
  assert.equal(local.remove('doc'), true);
  assert.equal(local.readJSON('doc', null), null);

  local.set('broken', '{not json');
  assert.deepEqual(local.readJSON('broken', { recovered: true }), { recovered: true });
  local.set('nullish', 'null');
  assert.equal(local.readJSON('nullish', 'fallback'), 'fallback');
});

test('a failing or full backend returns false and never throws', () => {
  const backend = memoryStorage();
  const local = createStorage({
    getItem: (key) => backend.getItem(key),
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: () => { throw new Error('nope'); },
  });
  assert.equal(local.persistent, true);
  assert.equal(local.set('a', 'b'), false);
  assert.equal(local.writeJSON('a', { b: 1 }), false);
  assert.equal(local.remove('a'), false);
  assert.equal(local.readJSON('a', 'safe'), 'safe');
});

test('without localStorage the app falls back to memory', () => {
  assert.equal(typeof localStorage, 'undefined', 'node has no localStorage');
  assert.equal(browserStorage(), null);
  const fallback = createStorage();
  assert.equal(fallback.persistent, false);
  assert.equal(fallback.writeJSON('k', { v: 1 }), true);
  assert.deepEqual(fallback.readJSON('k'), { v: 1 });
  assert.equal(storage.persistent, false, 'the app-wide store is the memory fallback here');
});

test('preferences round-trip through the shared store', () => {
  const settings = JSON.stringify(app.settings);
  const ai = JSON.stringify(app.ai);
  const previousSettings = app.settings;
  app.settings = { ...app.settings, autosave: !app.settings.autosave };
  savePrefs();
  const saved = storage.readJSON(SETTINGS_KEY);
  assert.equal(saved.autosave, app.settings.autosave);

  app.settings.autosave = !app.settings.autosave;
  loadPrefs();
  assert.equal(app.settings.autosave, saved.autosave, 'loadPrefs restores the saved value');

  saveAiPrefs();
  assert.equal(storage.readJSON(AI_KEY).provider, app.ai.provider);
  app.settings = previousSettings;
  JSON.parse(settings);
  JSON.parse(ai);
});

test('project autosave reads through the shared store', () => {
  storage.remove(AUTOSAVE_KEY);
  assert.equal(loadAutosave(), null);

  const world = { name: 'Autosaved', objects: [{ id: 'one' }] };
  assert.equal(storage.writeJSON(AUTOSAVE_KEY, world), true);
  assert.deepEqual(loadAutosave(), world);

  storage.set(AUTOSAVE_KEY, '{broken');
  assert.equal(loadAutosave(), null, 'a corrupt autosave reads as none');
  storage.remove(AUTOSAVE_KEY);
});
