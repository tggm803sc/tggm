import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promptKind } from '../src/world/ui/hud-context.js';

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
