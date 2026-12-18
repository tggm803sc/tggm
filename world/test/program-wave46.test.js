/**
 * Wave 46 — W3-32…W3-36 lighting preset library.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LIGHTING_PRESETS,
  LIGHTING_PRESET_FORMAT,
  LIGHTING_PRESET_MAX_LIGHTS,
  LIGHTING_PRESET_VERSION,
  buildLightingPresetLights,
  lightingPreset,
  lightingPresetDocument,
  listLightingPresets,
  saveLightingPreset,
  validateLightingPreset,
} from '../src/create/lighting-presets.js';

function fakeLight(overrides = {}) {
  return {
    isLight: true,
    name: 'Key Light',
    intensity: 2.6,
    position: { x: 1, y: 2, z: 3 },
    color: { getHexString: () => 'fff1d6' },
    userData: { light: { type: 'directional' } },
    ...overrides,
  };
}

test('three built-in rigs list their light counts', () => {
  const list = listLightingPresets();
  assert.deepEqual(list.map((entry) => entry.id), ['threePoint', 'neon', 'outdoor']);
  assert.deepEqual(list.map((entry) => entry.lights), [3, 3, 3]);
  assert.ok(list.every((entry) => entry.description));
});

test('each preset produces a valid versioned document', () => {
  ['threePoint', 'neon', 'outdoor'].forEach((id) => {
    const document = lightingPresetDocument(id);
    assert.equal(document.format, LIGHTING_PRESET_FORMAT);
    assert.equal(document.version, LIGHTING_PRESET_VERSION);
    assert.equal(document.preset, id);
    assert.equal(validateLightingPreset(document).ok, true);
    assert.equal(document.lights.every((entry) => Boolean(entry.type && entry.name)), true);
  });
  assert.equal(lightingPresetDocument('nope'), null);
  assert.equal(lightingPreset('nope'), null);
});

test('validation names unknown types, bad colours and newer versions', () => {
  const base = lightingPresetDocument('threePoint');
  assert.equal(validateLightingPreset({ ...base, format: 'other' }).ok, false);
  assert.equal(validateLightingPreset({ ...base, version: 99 }).ok, false);
  assert.equal(validateLightingPreset({ ...base, lights: [] }).ok, false);
  const badType = { ...base, lights: [{ type: 'laser', name: 'Laser' }] };
  assert.match(validateLightingPreset(badType).errors[0], /unknown light type/);
  const badColor = { ...base, lights: [{ type: 'point', name: 'Point', color: 'red' }] };
  assert.match(validateLightingPreset(badColor).errors[0], /#rrggbb/);
  const tooMany = { ...base, lights: Array.from({ length: LIGHTING_PRESET_MAX_LIGHTS + 1 }, () => ({ type: 'point', name: 'P' })) };
  assert.equal(validateLightingPreset(tooMany).ok, false);
});

test('applying a preset builds lights through the injected factory', () => {
  const created = [];
  const result = buildLightingPresetLights('neon', {
    create: (type, options) => {
      const light = { type, options };
      created.push(light);
      return light;
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 3);
  assert.deepEqual(created.map((entry) => entry.type), ['point', 'point', 'hemisphere']);
  assert.equal(created[2].options.groundColor, '#12061a');

  const invalid = buildLightingPresetLights({ format: 'nope' });
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.lights, []);
});

test('live lights save into a loadable document', () => {
  const hemisphere = fakeLight({
    name: 'Sky Fill',
    intensity: 1.05,
    isHemisphereLight: true,
    groundColor: { getHexString: () => '3a3324' },
    userData: { light: { type: 'hemisphere' } },
  });
  const saved = saveLightingPreset('My rig', [fakeLight(), hemisphere, { isLight: false }]);
  assert.equal(saved.ok, true);
  assert.equal(saved.count, 2, 'non-lights are ignored');
  assert.equal(saved.document.label, 'My rig');
  assert.equal(saved.document.lights[1].groundColor, '#3a3324');
  assert.equal(validateLightingPreset(saved.document).ok, true);

  const rebuilt = buildLightingPresetLights(saved.document, {
    create: (type, options) => ({ type, name: options.name }),
  });
  assert.equal(rebuilt.ok, true);
  assert.equal(rebuilt.count, 2);

  assert.equal(saveLightingPreset('Empty', []).ok, false);
  assert.equal(LIGHTING_PRESETS.threePoint.lights.length, 3);
});
