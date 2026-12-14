import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hudIsFreeRoam, nearbyFamilyDoorCue, promptForControls, promptKind, tutorialForControls } from '../src/world/ui/hud-context.js';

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

test('touch vehicle exit names the visible ACT control and keyboard still names E', () => {
  assert.equal(promptForControls('Press E to get out', true), 'Tap ACT to get out');
  assert.equal(promptForControls('Press E to get out', false), 'Press E to get out');
  assert.equal(promptForControls('I-77 South / Chester · 32 m · E to get out', true),
    'I-77 South / Chester · 32 m · Tap ACT to get out');
  for (const cue of ['Press E to get out of bed', 'Hold E to load crate 808', 'Park at Chester · 32 m'])
    assert.equal(promptForControls(cue, true), cue);
});

test('touch car entry and re-entry name ACT without changing other prompts', () => {
  const plain = 'Press E to get in your car';
  const extra = 'Press E to get in your car · pull out onto Main Street';
  assert.equal(promptForControls(plain, true), 'Tap ACT to get in your car');
  assert.equal(promptForControls(extra, true), 'Tap ACT to get in your car · pull out onto Main Street');
  assert.equal(promptForControls(plain, false), plain);
  assert.equal(promptForControls('Find the parking bay · E to get back in your car', true),
    'Find the parking bay · Tap ACT to get back in your car');
  assert.equal(promptForControls('Press E to get in the elevator', true), 'Press E to get in the elevator');
});

test('Chester family door uses a direction outside its real interaction radius and ACT at the door', () => {
  const marker = { id:'home-door', x:0, z:7.4, radius:1.7 };
  const cue = nearbyFamilyDoorCue({x:4.7,z:7.8},marker);
  assert.equal(cue,'Walk to the Stackhouse family front door · 5 m · north side of Main Street');
  assert.equal(promptKind(cue),'guide');
  assert.equal(nearbyFamilyDoorCue({x:0,z:7.8},marker),null);
  assert.equal(nearbyFamilyDoorCue({x:50,z:12},marker),null);
  assert.equal(promptForControls('Press E to go back into the house',true),'Tap ACT to go back into the house');
  assert.equal(promptForControls('Press E to open the front door',true),'Tap ACT to open the front door');
  assert.equal(promptForControls('Press E to open the front door',false),'Press E to open the front door');
});

test('the continuous doorway ACT offers directions, not a claim that ACT enters', () => {
  const prompt = 'Press E for family door directions';
  assert.equal(promptForControls(prompt,true),'Tap ACT for family door directions');
  assert.equal(promptForControls(prompt,false),prompt);
  assert.equal(promptKind(prompt),'action');
  assert.equal(promptKind('Walk through the front door and across the porch.'),'guide');
});
