import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assistantHint } from '../src/world/game/assistant-hint.js';

function career({ done = [], apartment, mode = 'new-life' } = {}) {
  return { profile: { cash: 500 }, world: { entry: { mode, stage: 'family-home', movingDay: { done } }, life: { apartment } } };
}
const asking = (save, sceneId, state = {}) => assistantHint({ save, sceneId, ...state });

test('guide reads the existing family-house objective, then follows progress', () => {
  const wake = career();
  const dressed = career({ done: ['wake', 'dress', 'phone'] });
  assert.equal(asking(wake, 'scene-family-home').title, 'Wake up');
  assert.equal(asking(dressed, 'scene-family-home').title, 'Pack your belongings');
  assert.equal(asking(dressed, 'scene-district').source, 'Free roam');
});

test('721 East guidance follows actual lease, keys, boxes and studio state', () => {
  const hintAtHome = (apartment) => asking(career({ apartment }), 'scene-apartments');
  const lease = { number: '2B' };
  assert.equal(hintAtHome().title, 'Sign your 2B lease');
  assert.equal(hintAtHome({ lease }).title, 'Collect your apartment keys');
  assert.equal(hintAtHome({ lease, keys: true }).title, 'Carry the boxes up');
  assert.equal(hintAtHome({ lease, keys: true, movedIn: ['boxes'] }).title, 'Set up the recording corner');
  assert.equal(hintAtHome({ lease, keys: true, movedIn: ['boxes'], studio: true }).source, 'Free roam');
});

test('current mission wins and the assistant never edits career state', () => {
  const save = career();
  const before = structuredClone(save);
  const actual = asking(save, 'scene-family-home', {
    active: { title: 'Current story', steps: [{ label: 'Head to the loading dock' }], stepIndex: 0 },
    map: { nav: { label: 'Family home' } },
  });
  assert.deepEqual(actual, {
    title: 'Head to the loading dock', detail: 'Current story', source: 'Active mission', app: 'missions',
  });
  assert.deepEqual(save, before);
});

test('route and story recommendations use only current known state', () => {
  const save = career({ mode: 'free-roam' });
  const state = { map: { journey: { label: 'Charlotte', instruction: 'Take the next exit', remaining: '3 mi' } } };
  assert.equal(asking(save, 'scene-corridor', state).detail, 'Take the next exit · 3 mi');
  assert.equal(asking(save, 'scene-corridor', { map: { nav: { label: '721 East' } } }).app, 'map');
  assert.equal(asking(save, 'scene-city', { nextStory: { title: 'The Room' } }).title, 'The Room');
  assert.equal(asking(save, 'scene-city', { map: { journey: { ...state.map.journey, arrived: true } } }).app, 'jobs');
  assert.equal(assistantHint().app, null);
});
