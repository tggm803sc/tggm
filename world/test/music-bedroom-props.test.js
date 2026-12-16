import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { BEDROOM_BEAT_PAD, BEDROOM_NOTEBOOK, buildMusicBedroomProps } from '../src/world/game/music-bedroom-props.js';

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

test('pad bank is on the near playable-camera side with an unaltered notebook cue', () => {
  const props = buildMusicBedroomProps();
  const hardware = props.getObjectByName('bedroom-beat-pad-and-notebook').geometry;
  const positions = hardware.getAttribute('position');
  const index = hardware.getIndex();
  const amber = hardware.groups.find(group => group.materialIndex === 1);
  const amberBounds = new Box3();
  for (let i = amber.start; i < amber.start + amber.count; ++i) {
    amberBounds.expandByPoint(new Vector3().fromBufferAttribute(positions, index.getX(i)));
  }
  const center = amberBounds.getCenter(new Vector3());
  assert.ok(Math.abs(center.x - BEDROOM_BEAT_PAD.x) < 1e-5);
  assert.ok(Math.abs(center.z - BEDROOM_BEAT_PAD.z) < 1e-5);
  assert.ok(amberBounds.max.x < -4.1 && amberBounds.min.z > -5.83,
    'pad faces stay left and near the player instead of behind the open door leaf');
  assert.match(BEDROOM_NOTEBOOK.title, /^Digital Mindset$/);
  assert.match(BEDROOM_NOTEBOOK.cue, /^Try this at 808$/);
});
