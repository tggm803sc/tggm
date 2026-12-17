import test from 'node:test';
import assert from 'node:assert/strict';
import { APPEARANCE, defaultAvatarConfig, validateAvatarConfig } from '../src/world/avatar-config.js';
import { CREATION_STYLE_PRESETS, creationStyleFor, withCreationColourway, withCreationStyle } from '../src/world/ui/creation-style.js';

test('quick styles resolve to distinct, complete playable colourways without swapping identity', () => {
  const original = defaultAvatarConfig({name: 'Jordan QA', skin: 'umber', heightScale: 1.1});
  const channels = new Set();
  for (const {id, outfit} of CREATION_STYLE_PRESETS) {
    const look = withCreationStyle(original, id);
    const palette = APPEARANCE.outfits.find(p => p.id === outfit);
    assert.equal(look.outfit, outfit);
    assert.equal(look.accent, palette.accent);
    assert.deepEqual({...look, outfit: original.outfit, accent: original.accent}, original);
    assert.equal(validateAvatarConfig(look).ok, true);
    assert.equal(creationStyleFor(outfit), id);
    channels.add([palette.top, palette.bottom, palette.shoes, palette.accent].join(':'));
  }
  assert.equal(channels.size, 3);
});

test('manual colourways override presets without changing name or body', () => {
  const initial = defaultAvatarConfig({name: 'Jordan QA'});
  const edited = withCreationColourway(withCreationStyle(initial, 'executive'), 'workwear');
  assert.equal(creationStyleFor(edited.outfit), 'custom');
  assert.equal(edited.name, initial.name);
  assert.equal(edited.identityId, initial.identityId);
  assert.equal(withCreationStyle(edited, 'unknown'), edited);
  assert.equal(withCreationColourway(edited, 'unknown'), edited);
});
