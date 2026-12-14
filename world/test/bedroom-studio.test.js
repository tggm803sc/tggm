import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyBedroomRevision, bedroomRevision } from '../src/world/builder/bedroom-studio.js';
import { buildFamilyBedroomStudioPreview } from '../src/world/game/family-home.js';

test('bedroom study edits actual furnishings without mutating another room', () => {
  const original = buildFamilyBedroomStudioPreview();
  const draft = buildFamilyBedroomStudioPreview();
  const originalShade = original.getObjectByName('studio-bedside-shade');
  const color = originalShade.material.color.getHexString();
  const revision = bedroomRevision({ lampX: 0.04, intensity: 5, color: '#226688' });
  applyBedroomRevision(draft, revision);
  assert.equal(draft.getObjectByName('studio-bedside-shade').material.color.getHexString(), '226688');
  assert.equal(draft.getObjectByName('studio-bedside-stem').position.x, -7.6 + 0.04);
  assert.equal(draft.getObjectByName('studio-bedside-light').intensity, 5);
  assert.equal(originalShade.position.x, -7.6);
  assert.equal(originalShade.material.color.getHexString(), color);
  assert.deepEqual(JSON.parse(JSON.stringify(revision)), revision);
});

test('rejects unsafe or invalid edit values', () => {
  for (const patch of [{ lampX: 0.05 }, { intensity: Infinity }, { color: 'url(https://example.com)' }]) {
    assert.throws(() => bedroomRevision(patch));
  }
});
