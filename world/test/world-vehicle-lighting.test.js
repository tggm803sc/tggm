import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CONTACT_SHADOW_OPACITY,
  HEADLIGHT_CANDELA,
  brakeGlowStep,
  contactShadowOpacity,
  headlightIntensity,
} from '../src/world/game/vehicle-lighting.js';

test('a profile with no dynamic lights never pays for the headlight spot', () => {
  assert.equal(headlightIntensity({ shadows: false, dynamicLights: 0 }, { engineOn: true }), 0);
  assert.equal(
    headlightIntensity({ shadows: true, dynamicLights: 0 }, { engineOn: true }),
    0,
    'mobile-low keeps the geometry beam and drops the per-fragment light',
  );
});

test('the headlight follows the ignition and the brake state', () => {
  assert.equal(headlightIntensity({ shadows: true, dynamicLights: 5 }, { engineOn: false }), 0);
  assert.equal(headlightIntensity({ shadows: true, dynamicLights: 5 }), HEADLIGHT_CANDELA.shadowed);
  assert.equal(
    headlightIntensity({ shadows: true, dynamicLights: 5 }, { braking: true }),
    HEADLIGHT_CANDELA.braking,
  );
  assert.equal(
    headlightIntensity({ shadows: false, dynamicLights: 2 }),
    HEADLIGHT_CANDELA.unshadowed,
    'a profile without shadows uses the softer lamp',
  );
  assert.ok(HEADLIGHT_CANDELA.braking > HEADLIGHT_CANDELA.shadowed);
});

test('the brake ramp rises faster than it falls, and clamps', () => {
  const rising = brakeGlowStep(0, 1, 0.05);
  const falling = brakeGlowStep(1, 0, 0.05);
  assert.ok(rising > 0 && rising < 1, 'a single frame does not snap to full');
  assert.ok(rising - 0.5 > 0.5 - (1 - falling), 'application is quicker than release');
  assert.equal(brakeGlowStep(0, 1, 10), 1, 'clamped at the top');
  assert.equal(brakeGlowStep(1, 0, 10), 0, 'clamped at the bottom');
  assert.equal(brakeGlowStep(0.4, 0.4, 0.016), 0.4, 'a held pedal holds the lamp');
  assert.equal(brakeGlowStep(0, 1, 0), 1, 'a direct call with no delta answers immediately');
  assert.equal(brakeGlowStep(0.4, NaN, 0.016), 0.4, 'a missing sample is not a brake tap');
});

test('every shipped profile has a contact shadow and the cheapest one is lightest', () => {
  for (const detail of ['low', 'medium', 'high', 'ultra']) {
    assert.ok(contactShadowOpacity({ detail }) > 0, `${detail} keeps the decal`);
  }
  assert.ok(contactShadowOpacity({ detail: 'low' }) < contactShadowOpacity({ detail: 'ultra' }));
  assert.equal(contactShadowOpacity({ detail: 'nope' }), CONTACT_SHADOW_OPACITY.high);
});
