import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIAL_PRESETS,
  MATERIAL_PRESET_IDS,
  applyMaterialToRecord,
  describeMaterial,
  materialFromPreset,
  normaliseMaterial,
  validateMaterial,
} from '../src/world/builder/materials.js';

test('every Material Lab preset is valid and round-trips through normalise', () => {
  assert.ok(MATERIAL_PRESETS.length >= 9, `expected at least 9 presets, got ${MATERIAL_PRESETS.length}`);
  assert.deepEqual(MATERIAL_PRESET_IDS, MATERIAL_PRESETS.map((entry) => entry.id));
  MATERIAL_PRESETS.forEach((preset) => {
    const check = validateMaterial(preset);
    assert.equal(check.ok, true, `${preset.id} invalid: ${check.errors.join(', ')}`);
    // `note` is preset documentation, not a material slot, so normalise drops it.
    const { note, ...slots } = preset;
    assert.ok(note, `${preset.id} has no note for the Lab`);
    assert.deepEqual(normaliseMaterial(preset), slots, `${preset.id} was rewritten by normalise`);
  });
});

test('numbers are clamped into their physical range, numerals as strings included', () => {
  const material = normaliseMaterial({ roughness: 4, metalness: -2, opacity: 3, emissiveIntensity: 99 });
  assert.equal(material.roughness, 1);
  assert.equal(material.metalness, 0);
  assert.equal(material.opacity, 1);
  assert.equal(material.emissiveIntensity, 10);

  const fromStrings = normaliseMaterial({ roughness: '0.4', metalness: '0.25' });
  assert.equal(fromStrings.roughness, 0.4);
  assert.equal(fromStrings.metalness, 0.25);

  const junk = normaliseMaterial({ roughness: 'shiny', metalness: null });
  assert.equal(Number.isFinite(junk.roughness), true);
  assert.equal(Number.isFinite(junk.metalness), true);
});

test('a colour that is not #rrggbb falls back to the material\'s own preset colour', () => {
  const metal = normaliseMaterial({ id: 'metal-polished', baseColor: 'red' });
  const preset = MATERIAL_PRESETS.find((entry) => entry.id === 'metal-polished');
  assert.equal(metal.baseColor, preset.baseColor);
  // 3-digit hex is not accepted; the fallback is used rather than a broken value.
  assert.equal(normaliseMaterial({ id: 'skin', baseColor: '#abc' }).baseColor, '#a9714b');
  // A valid colour survives, lowercased.
  assert.equal(normaliseMaterial({ baseColor: '#AABBCC' }).baseColor, '#aabbcc');
});

test('unknown keys are dropped rather than carried into a save or an export', () => {
  const material = normaliseMaterial({ label: 'Test', cash: 900, progression: { xp: 3 }, metalness: 0.5 });
  assert.equal('cash' in material, false);
  assert.equal('progression' in material, false);
  assert.deepEqual(Object.keys(material).sort(), [
    'baseColor',
    'emissive',
    'emissiveIntensity',
    'id',
    'label',
    'metalness',
    'opacity',
    'roughness',
  ]);
});

test('materialFromPreset falls back to the first preset for an unknown id', () => {
  assert.equal(materialFromPreset('neon').emissive, '#7cf6c9');
  const fallback = materialFromPreset('not-a-material');
  assert.equal(fallback.id, MATERIAL_PRESETS[0].id);
});

test('applyMaterialToRecord returns a new record and never mutates the input', () => {
  const record = { id: 'asset-1', version: 3, name: 'Crate', materials: ['a'], provenance: { license: 'CC0-1.0' } };
  const before = JSON.stringify(record);
  const next = applyMaterialToRecord(record, { id: 'concrete', roughness: 0.5 });
  assert.equal(JSON.stringify(record), before, 'the input record was mutated');
  assert.notEqual(next, record);
  assert.equal(next.version, 3);
  assert.equal(next.provenance.license, 'CC0-1.0');
  assert.equal(next.material.id, 'concrete');
  assert.equal(next.material.roughness, 0.5);
  // Junk in, a valid material out.
  assert.equal(applyMaterialToRecord(null, null).material.id, MATERIAL_PRESETS[0].id);
});

test('validateMaterial reports the failing field, and never throws', () => {
  const bad = validateMaterial({ baseColor: 'blue', emissive: '#000000', roughness: 2, metalness: 0, opacity: 1, emissiveIntensity: 0 });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((error) => error.startsWith('baseColor')));
  assert.ok(bad.errors.some((error) => error.startsWith('roughness')));
  assert.deepEqual(validateMaterial(undefined).errors.length > 0, true);
});

test('describeMaterial states the finish, the surface type and any glow', () => {
  const polished = describeMaterial(materialFromPreset('metal-polished'));
  assert.match(polished, /Polished Metal/);
  assert.match(polished, /polished metal/);
  const neon = describeMaterial(materialFromPreset('neon'));
  assert.match(neon, /emissive/);
  const glass = describeMaterial(materialFromPreset('glass'));
  assert.match(glass, /% opaque/);
});
