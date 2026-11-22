/**
 * Wave 49 — W1-02…W1-06: template options, recent index, name rules, backup.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectTemplateOptions } from '../src/core/project-templates.js';
import {
  RECENT_PROJECTS_KEY,
  RECENT_PROJECTS_LIMIT,
  clearRecentProjects,
  loadRecentProjects,
  recordRecentProject,
} from '../src/core/recent-projects.js';
import { PROJECT_NAME_MAX, validateProjectName } from '../src/core/project-name.js';
import { AUTOSAVE_BACKUP_KEY, readWithBackup, writeWithBackup } from '../src/core/autosave-backup.js';

function memoryStore() {
  const data = new Map();
  return {
    data,
    readJSON: (key, fallback = null) => (data.has(key) ? JSON.parse(data.get(key)) : fallback),
    writeJSON: (key, value) => {
      data.set(key, JSON.stringify(value));
      return true;
    },
  };
}

test('W1-02 template options describe a real environment and demo choice', () => {
  assert.deepEqual(projectTemplateOptions('stage'), {
    name: 'Night Stage',
    environment: 'cityNight',
    demo: true,
  });
  assert.equal(projectTemplateOptions('blank').demo, false);
});

test('W1-03 recent projects dedupe by name and stay bounded', () => {
  const store = memoryStore();
  for (let i = 0; i < RECENT_PROJECTS_LIMIT + 3; i += 1) {
    assert.equal(recordRecentProject({ name: `Project ${i}`, objects: i }, store).ok, true);
  }
  const list = loadRecentProjects(store);
  assert.equal(list.length, RECENT_PROJECTS_LIMIT);
  assert.equal(list[0].name, `Project ${RECENT_PROJECTS_LIMIT + 2}`);

  recordRecentProject({ name: '  project 0  ', mode: 'import' }, store);
  const reread = loadRecentProjects(store);
  assert.equal(reread[0].name, 'project 0');
  assert.equal(reread[0].mode, 'import');
  assert.equal(reread.filter((entry) => entry.name === 'project 0').length, 1);
  assert.equal(loadRecentProjects(store).length, RECENT_PROJECTS_LIMIT);
});

test('W1-03 the index survives junk and rejects nameless entries', () => {
  const store = memoryStore();
  store.writeJSON(RECENT_PROJECTS_KEY, [{ name: '' }, { name: 'Good', at: 'soon', objects: -4 }, null]);
  const list = loadRecentProjects(store);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Good');
  assert.equal(list[0].mode, 'save');
  assert.equal(list[0].objects, 0);
  assert.ok(Number.isFinite(list[0].at), 'a junk timestamp becomes a real number');
  assert.equal(recordRecentProject({ name: '   ' }, store).ok, false);
  assert.equal(clearRecentProjects(store), true);
  assert.deepEqual(loadRecentProjects(store), []);
});

test('W1-04 names are trimmed, capped and duplicate-warned', () => {
  assert.deepEqual(validateProjectName('  Night   Stage '), { ok: true, name: 'Night Stage', error: null, duplicate: false });
  assert.equal(validateProjectName('').ok, false);
  assert.equal(validateProjectName('   ').ok, false);
  assert.equal(validateProjectName('x'.repeat(PROJECT_NAME_MAX + 1)).ok, false);
  assert.equal(validateProjectName('bad\u0007name').ok, false);
  assert.equal(validateProjectName('night stage', { existingNames: ['Night Stage'] }).duplicate, true);
  assert.equal(validateProjectName('Night Stage 2', { existingNames: ['Night Stage'] }).duplicate, false);
});

test('W1-06 each save keeps the previous document as one backup', () => {
  const store = memoryStore();
  const key = 'tggcu:autosave:v1';
  assert.equal(writeWithBackup(store, key, { name: 'first' }), true);
  assert.equal(store.readJSON(AUTOSAVE_BACKUP_KEY, null), null);
  assert.equal(writeWithBackup(store, key, { name: 'second' }), true);
  assert.deepEqual(store.readJSON(AUTOSAVE_BACKUP_KEY), { name: 'first' });
  assert.deepEqual(readWithBackup(store, key), { data: { name: 'second' }, source: 'main' });
  store.data.delete(key);
  assert.deepEqual(readWithBackup(store, key), { data: { name: 'first' }, source: 'backup' });
  store.data.delete(AUTOSAVE_BACKUP_KEY);
  assert.deepEqual(readWithBackup(store, key), { data: null, source: null });
});
