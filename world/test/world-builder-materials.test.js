import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHITECTURAL_MATERIAL_PRESET_IDS,
  MAX_ARCHITECTURAL_MATERIAL_SEED,
  materialVariantFromPreset,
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

test('eight distinct Chester presets extend rather than replace the existing palette', () => {
  assert.deepEqual(MATERIAL_PRESET_IDS.slice(0, 9), [
    'skin','fabric','denim','leather','metal-polished','metal-brushed','concrete','glass','neon',
  ]);
  assert.equal(ARCHITECTURAL_MATERIAL_PRESET_IDS.length, 8);
  assert.equal(new Set(MATERIAL_PRESET_IDS).size, MATERIAL_PRESET_IDS.length);
  assert.ok(ARCHITECTURAL_MATERIAL_PRESET_IDS.every(id => MATERIAL_PRESET_IDS.includes(id)));
  assert.equal(materialFromPreset('chester-rail-steel').metalness, 1);
  assert.equal(materialFromPreset('chester-wet-asphalt').metalness, 0);
  assert.ok(materialFromPreset('chester-wet-asphalt').roughness < materialFromPreset('chester-dry-asphalt').roughness);
  assert.ok(materialFromPreset('chester-storefront-glass').opacity < 1);
});

test('seeded finishes are repeatable, not random or cumulative, and bounded', () => {
  for (const id of ARCHITECTURAL_MATERIAL_PRESET_IDS) {
    const base = materialFromPreset(id);
    const variants = [];
    for (const seed of [1, 2, 3, 12, 123, 9998, MAX_ARCHITECTURAL_MATERIAL_SEED]) {
      const first = materialVariantFromPreset(id, seed);
      variants.push(first);
      assert.deepEqual(first, materialVariantFromPreset(id, seed));
      assert.equal(validateMaterial(first).ok, true);
      assert.deepEqual(first, normaliseMaterial(first));
      assert.equal(first.id, base.id);
      assert.equal(first.metalness, base.metalness);
      assert.equal(first.opacity, base.opacity);
      assert.equal(first.emissive, base.emissive);
      assert.equal(first.emissiveIntensity, base.emissiveIntensity);
      assert.ok(Math.abs(first.roughness - base.roughness) <= 0.056);
      for (const i of [1, 3, 5]) {
        assert.ok(Math.abs(parseInt(first.baseColor.slice(i, i+2), 16) - parseInt(base.baseColor.slice(i, i+2), 16)) <= 14);
      }
      assert.deepEqual(base, materialFromPreset(id));
      assert.equal(Object.keys(first).length, 8);
    }
    assert.ok(new Set(variants.map(v => JSON.stringify([v.baseColor, v.roughness]))).size > 1);
  }
});

test('variant authoring rejects unsupported IDs and invalid seeds without introducing a fallback surface', () => {
  for (const id of ['skin','custom','unknown','__proto__', 'constructor', null, {}]) {
    assert.equal(materialVariantFromPreset(id, 1), null);
  }
  for (const seed of [0,-1,1.5,10000,Infinity,NaN,'1',null,undefined]) {
    assert.equal(materialVariantFromPreset('chester-red-brick', seed), null);
  }
});

test('material variation saves only the unchanged PBR slot contract and preserves the record metadata', () => {
  const record = { id: 'wall-1', version: 4, provenance: { creator: 'Tester' }, materials: ['wall'] };
  const copy = JSON.stringify(record);
  const variant = materialVariantFromPreset('chester-red-brick', 215);
  const updated = applyMaterialToRecord(record, variant);
  assert.equal(JSON.stringify(record), copy);
  assert.equal(updated.version, record.version);
  assert.equal(updated.provenance, record.provenance);
  assert.deepEqual(JSON.parse(JSON.stringify(updated.material)), variant);
  assert.equal('seed' in updated.material, false);
  assert.equal('textures' in updated.material, false);
});
