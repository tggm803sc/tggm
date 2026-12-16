import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildMusicBedroomProps } from '../src/world/game/music-bedroom-props.js';

test('the four amber pads and notebook stay on the existing desk without lights or shadows', () => {
  const props = buildMusicBedroomProps();
  assert.equal(props.children.length, 2);
  const hardware = props.getObjectByName('bedroom-beat-pad-and-notebook');
  const amberGroup = hardware.geometry.groups.find(group => group.materialIndex === 1);
  assert.equal(amberGroup.count, 4 * 36, 'all four box faces remain in the amber draw');
  assert.ok(hardware.material[1].emissiveIntensity > 0);
  assert.ok(props.getObjectByName('bedroom-digital-mindset-notebook-page'));
  assert.ok(props.children.every(mesh => mesh.isMesh && !mesh.castShadow && !mesh.isLight));
  const bounds = new Box3().setFromObject(props);
  assert.ok(bounds.min.x >= -4.8 && bounds.max.x <= -3);
  assert.ok(bounds.min.z >= -6.25 && bounds.max.z <= -5.55);
  assert.ok(bounds.min.y >= 0.8099 && bounds.max.y <= 0.90);
});
