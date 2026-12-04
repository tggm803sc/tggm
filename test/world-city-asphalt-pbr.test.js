import test from 'node:test';
import assert from 'node:assert/strict';

import { districtAsphaltMaterial } from '../src/world/game/city.js';

test('Midtown road material uses the shared asphalt PBR texture set', () => {
  const material = districtAsphaltMaterial(460, 460, '#313844');
  assert.equal(material.userData.pbr, 'asphalt');
  assert.equal(material.color.getHexString(), '313844');
  assert.equal(material.roughness, 0.88);
  assert.equal(material.metalness, 0.04);
  material.dispose();
});

test('road PBR material accepts narrow street segments without invalid settings', () => {
  const material = districtAsphaltMaterial(12, 8, '#3d4551');
  assert.equal(material.userData.pbr, 'asphalt');
  assert.ok(Number.isFinite(material.roughness));
  assert.ok(Number.isFinite(material.metalness));
  material.dispose();
});
