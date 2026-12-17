import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameMakerTarget, gameMakerHandoff } from '../src/builder/android-game-maker.js';

test('Android targets touch and mobile quality; PC keeps the desktop quality choice', () => {
  const phone = gameMakerTarget('android');
  const computer = gameMakerTarget('desktop');
  assert.deepEqual([phone.projectTypeId, phone.dimension, phone.deviceId, phone.qualityId],
    ['game-3d', '3d', 'android', 'mobile']);
  assert.equal(computer.deviceId, 'desktop');
  assert.notEqual(computer.qualityId, phone.qualityId);
  assert.match(phone.input, /Touch/);
  assert.match(computer.input, /Keyboard/);
});
test('Handoff is bounded local data, and never reports a build or publication', () => {
  const draft = gameMakerHandoff('android','  One playable recording room  ');
  assert.equal(draft.brief,'One playable recording room');
  assert.equal(draft.publish,false);
  assert.deepEqual(draft.verification,{build:'not-run',browser:'not-run',physicalDevice:'not-run'});
  for (const x of ['auto','ios','__proto__','constructor','https://example.com']) assert.equal(gameMakerTarget(x),null);
  assert.equal(gameMakerHandoff('desktop','  '),null);
  assert.equal(gameMakerHandoff('android','a'.repeat(1601)),null);
});
