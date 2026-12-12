import assert from 'node:assert/strict';
import test from 'node:test';
import { crowdProfileForQuality, createPopulationManager } from '../src/world/game/pedestrian-population.js';

test('a mobile renderer selects the mobile crowd cap even when display preference is Auto', () => {
  const crowd = createPopulationManager({ profile: crowdProfileForQuality('mobile-low') });
  const settings = crowd.settings;
  assert.equal(settings.cap, 8);
  assert.equal(settings.updateHz, 30);
  assert.equal(crowdProfileForQuality('mobile-balanced'), 'mobile');
  assert.equal(crowdProfileForQuality('pc-high'), 'pc');
  assert.equal(crowdProfileForQuality('pc-ultra'), 'ultra');
  assert.equal(crowd.setProfile(crowdProfileForQuality('pc-high')).cap, 24);
});
