import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildMusicBedroomProps } from '../src/world/game/music-bedroom-props.js';

test('the four amber pads and notebook stay on the existing desk without lights or shadows', () => {
  const props = buildMusicBedroomProps();
  const pads = props.children.filter(mesh => mesh.name === 'bedroom-beat-pad-amber');
  assert.equal(pads.length, 4);
  assert.ok(pads.every(mesh => mesh.material.emissiveIntensity > 0));
  assert.equal(new Set(pads.map(mesh => [mesh.position.x, mesh.position.z].join(','))).size, 4);
  assert.ok(props.getObjectByName('bedroom-digital-mindset-notebook-page'));
  assert.ok(props.children.every(mesh => mesh.isMesh && !mesh.castShadow && !mesh.isLight));
  const bounds = new Box3().setFromObject(props);
  assert.ok(bounds.min.x >= -4.8 && bounds.max.x <= -3);
  assert.ok(bounds.min.z >= -6.25 && bounds.max.z <= -5.55);
  assert.ok(bounds.min.y >= 0.8099 && bounds.max.y <= 0.90);
});
