import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { buildMusicBedroomProps } from '../src/world/game/music-bedroom-props.js';

test('the four amber pads and notebook stay on the existing desk without lights or shadows', () => {
  const props = buildMusicBedroomProps();
  assert.equal(props.children.length, 2);
  const hardware = props.getObjectByName('bedroom-beat-pad-and-notebook');
  const amberGroup = hardware.geometry.groups.find(group => group.materialIndex === 1);
  assert.equal(amberGroup.count, 4 * 36, 'all four box faces remain in the amber draw');
  assert.ok(hardware.material[1].emissiveIntensity > 0);
  const page = props.getObjectByName('bedroom-digital-mindset-notebook-page');
  assert.ok(page);
  assert.ok(page.geometry.parameters.width > 0.32);
  const normal = new Vector3(0, 0, 1).applyQuaternion(page.quaternion);
  assert.ok(normal.z > 0.75 && normal.y > 0.45 && normal.x < -0.2,
    'the physical page faces the standing-player side of the desk');
  const pageBounds = new Box3().setFromObject(page);
  const points = hardware.geometry.getAttribute('position');
  const index = hardware.geometry.getIndex();
  const amberBounds = new Box3();
  for (let i = amberGroup.start; i < amberGroup.start + amberGroup.count; ++i) {
    amberBounds.expandByPoint(new Vector3().fromBufferAttribute(points,index.getX(i)));
  }
  assert.ok(pageBounds.max.x < amberBounds.min.x, 'page does not overlap the amber pad bank');
  assert.ok(amberBounds.max.x < -3.95 && amberBounds.min.z > -5.82,
    'the pad bank stays on the player-side front desktop');
  assert.ok(pageBounds.min.z > -5.97, 'the page does not run into either display');
  assert.ok(pageBounds.max.y - pageBounds.min.y > 0.33, 'cue has a tall physical reading surface');
  assert.ok(props.children.every(mesh => mesh.isMesh && !mesh.castShadow && !mesh.isLight));
  const bounds = new Box3().setFromObject(props);
  assert.ok(bounds.min.x >= -4.8 && bounds.max.x <= -3);
  assert.ok(bounds.min.z >= -6.25 && bounds.max.z <= -5.55);
  assert.ok(bounds.min.y >= 0.8099 && bounds.max.y <= 1.2);
});
