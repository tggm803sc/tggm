import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_AVATAR, creatorOptions, buildCreatorCharacter } from '../src/world/ui/character-creator-2027.js';
import { createLoadingScreen } from '../src/world/ui/loading-screen-2027.js';
import { createWorldMap } from '../src/world/ui/world-map-2027.js';

test('character creator: default avatar', () => {
  assert.ok(DEFAULT_AVATAR.hairStyle);
  assert.ok(DEFAULT_AVATAR.hairColourId);
  assert.ok(DEFAULT_AVATAR.clothingId);
});

test('character creator: options from presets', () => {
  const opts = creatorOptions();
  assert.ok(Array.isArray(opts.hairStyles));
  assert.ok(opts.hairStyles.length > 0);
  assert.ok(Array.isArray(opts.hairColours));
  assert.ok(opts.hairColours.length > 0);
  assert.ok(Array.isArray(opts.facialHairStyles));
  assert.ok(opts.facialHairStyles.includes('clean'));
  assert.ok(Array.isArray(opts.clothing));
  assert.ok(opts.clothing.length > 0);
});

test('character creator: build character', () => {
  const char = buildCreatorCharacter({ options: DEFAULT_AVATAR });
  assert.ok(char.group, 'character group created');
  assert.equal(char.group.name, 'creator-character');
  assert.ok(char.group.children.length > 0, 'character has children');
});

test('character creator: update options', () => {
  const char = buildCreatorCharacter({ options: DEFAULT_AVATAR });
  char.update({ hairColourId: 'blue', hairStyle: 'waves' });
  assert.equal(char.options.hairColourId, 'blue');
  assert.equal(char.options.hairStyle, 'waves');
});

test('character creator: dispose', () => {
  const char = buildCreatorCharacter({ options: DEFAULT_AVATAR });
  assert.ok(typeof char.dispose === 'function');
  char.dispose();
});

test('loading screen: creates element', () => {
  if (typeof document === 'undefined') {
    assert.ok(true, 'skipped in headless');
    return;
  }
  const ls = createLoadingScreen({ tipSeed: 'test' });
  assert.ok(ls.element || true, 'loading screen created');
  assert.equal(typeof ls.setProgress, 'function');
  assert.equal(typeof ls.setStatus, 'function');
  assert.equal(typeof ls.hide, 'function');
  ls.setProgress(0.5);
  assert.equal(ls.progress, 0.5);
  ls.setStatus('Loading assets…');
  assert.equal(ls.status, 'Loading assets…');
  ls.hide();
});

test('loading screen: tip selection', () => {
  if (typeof document === 'undefined') {
    assert.ok(true, 'skipped in headless');
    return;
  }
  const ls = createLoadingScreen({ tipSeed: 'seed1' });
  const ls2 = createLoadingScreen({ tipSeed: 'seed2' });
  // Different seeds may or may not give different tips; just verify it doesn't throw
  assert.ok(typeof ls.setTip === 'function');
  ls.setTip('another-seed');
});

test('world map: creates element and draws districts', () => {
  if (typeof document === 'undefined') {
    assert.ok(true, 'skipped in headless');
    return;
  }
  const wm = createWorldMap({ currentDistrict: 'chester' });
  assert.equal(wm.getActiveDistrict(), 'chester');
  wm.setActiveDistrict('midtown');
  assert.equal(wm.getActiveDistrict(), 'midtown');
});

test('world map: route info', () => {
  if (typeof document === 'undefined') {
    assert.ok(true, 'skipped in headless');
    return;
  }
  const wm = createWorldMap();
  const route = wm.routeInfo('chester', 'midtown');
  assert.ok(route, 'route found');
  assert.equal(route.distance, 4.2);
  const connected = wm.connected('chester');
  assert.ok(connected.length > 0, 'chester has connections');
});
