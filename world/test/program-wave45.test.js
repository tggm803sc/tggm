/**
 * Wave 45 — W1-01 project template registry.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROJECT_TEMPLATES,
  getProjectTemplate,
  listProjectTemplates,
  projectTemplateOptions,
} from '../src/core/project-templates.js';
import { ENV_PRESETS } from '../src/vfx/environment.js';

test('the registry exposes unique, complete built-in presets', () => {
  const ids = PROJECT_TEMPLATES.map((template) => template.id);
  assert.equal(ids.length, 4);
  assert.equal(new Set(ids).size, ids.length);
  listProjectTemplates().forEach((template) => {
    assert.ok(template.label && template.description);
    assert.ok(Array.isArray(template.tags) && template.tags.length > 0);
    assert.ok(template.environment in ENV_PRESETS, `${template.id} names a real environment preset`);
  });
});

test('lookups return copies so callers cannot edit the registry', () => {
  const template = getProjectTemplate('game');
  assert.equal(template.label, 'Game World');
  template.tags.push('mutated');
  assert.equal(PROJECT_TEMPLATES.find((entry) => entry.id === 'game').tags.includes('mutated'), false);
  assert.equal(getProjectTemplate('nope'), null);
});

test('new-project options come from the template', () => {
  assert.deepEqual(projectTemplateOptions('film'), {
    name: 'Film Scene',
    environment: 'desertDusk',
    demo: false,
  });
  assert.equal(projectTemplateOptions('stage').demo, true);
  assert.equal(projectTemplateOptions('missing'), null);
});
