import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hudIsFreeRoam, promptKind, tutorialForControls, xboxInteractionCopy } from '../src/world/ui/hud-context.js';

test('route and onboarding cues do not display a false interaction affordance', () => {
  for (const cue of ['I-77 South / Chester · 32 m · straight ahead', 'WASD to walk · E to interact · P for the phone', 'Find Zara under the marquee']) {
    assert.equal(promptKind(cue), 'guide');
  }
});
test('stop-to-exit and hold progress still display their input affordance', () => {
  assert.equal(promptKind('I-77 South / Chester · 32 m · E to get out'), 'action');
  assert.equal(promptKind('Press E for Build / Buy'), 'action');
  assert.equal(promptKind('Hold E to load crate 808'), 'hold');
  assert.equal(promptKind('Loading crate 808', 0), 'hold');
});

test('free-roam sentinel suppresses an inactive timer, while story timers stay', () => {
  assert.equal(hudIsFreeRoam({ id: 'free-roam' }), true);
  assert.equal(hudIsFreeRoam(null), true);
  assert.equal(hudIsFreeRoam({ id: 'moving-day' }), false);
});
test('touch tutorial names its actual controls without changing desktop wording', () => {
  const tip = 'Moving Day · WASD to walk · E to interact · P for the phone';
  assert.equal(tutorialForControls(tip, true), 'Moving Day · Use the stick to walk · Tap ACT to interact · Tap the phone button');
  assert.equal(tutorialForControls(tip, false), tip);
});

test('Xbox hints translate press, hold and inline E without changing route text', () => {
  assert.equal(xboxInteractionCopy('Press E to talk to Mom'), 'Press X to talk to Mom');
  assert.equal(xboxInteractionCopy('hold e to load crate 808'), 'hold X to load crate 808');
  assert.equal(xboxInteractionCopy('I-77 South · 32 m · E to get out'), 'I-77 South · 32 m · X to get out');
  assert.equal(xboxInteractionCopy('[E] Open Door · P for missions'), '[X] Open Door · P for missions');
  assert.equal(xboxInteractionCopy('Press E · Enter Studio 808'), 'Press X · Enter Studio 808');
  assert.equal(xboxInteractionCopy('SC-9 EAST · Lane E · Keep right'), 'SC-9 EAST · Lane E · Keep right');
});
