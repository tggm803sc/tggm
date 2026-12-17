import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { blockedByCapsule, moveCapsule } from '../src/world/game/foot-physics.js';
import { doorPanels } from '../src/world/game/door-collision.js';

test('hall console and its plant stay across from the bedroom, clear of the crossing and turn', () => {
  const home = buildFamilyHome({ settings: { dynamicLights: 0 } });
  home.root.updateMatrixWorld(true);
  const console = home.root.getObjectByName('family-hall-console');
  const plant = home.root.getObjectByName('family-hall-console-plant');
  const { min, max } = new Box3().setFromObject(plant);
  assert.ok(console?.userData.mergedBounds || console?.isMesh);
  assert.ok(plant?.isMesh && Math.abs(min.y - 0.927) < 0.001 && max.y > 1.42, 'plant rests on the console, not the walking floor');
  assert.equal(blockedByCapsule(home.colliders, 2.22, -3.14, 0)?.tag, 'hall-console');
  const door = home.doors.find(({ id }) => id === 'chester-player-bedroom');
  const solids = [...home.colliders, ...doorPanels([{ ...door, open: 1 }])];
  const hall = moveCapsule({ x: -5.6, z: -3, y: 0 }, 6.1, 0, solids);
  assert.ok(!hall.blocked && hall.x > 0.45, 'the full crossing is still clear');
  const turn = moveCapsule({ x: hall.x, z: hall.z, y: 0 }, 0, 4.4, solids);
  assert.ok(!turn.blocked && turn.z > 1.35, 'turn toward kitchen and front room is still clear');
  assert.ok(home.batching.after <= 185);
});

test('real paneled leaves and recessed knobs retain original geometry bounds and one draw', () => {
  const home = buildFamilyHome({ settings: { dynamicLights: 0 } });
  for (const id of ['chester-player-bedroom','chester-family-bathroom','chester-family-kitchen','chester-parents-bedroom']) {
    const { group, thickness, width } = home.doors.find(door => door.id === id);
    const [leaf] = group.children;
    assert.equal(group.children.length, 1);
    assert.ok(leaf?.isMesh && leaf.userData.woodPaneled);
    assert.equal(leaf.material.map.name, 'chester-vertical-oak-grain');
    assert.ok(leaf.material.vertexColors && leaf.geometry.attributes.color.count > 1000);
    leaf.geometry.computeBoundingBox();
    const { min, max } = leaf.geometry.boundingBox;
    assert.ok(Math.abs(min.z + thickness/2) < 0.00001 && Math.abs(max.z - thickness/2) < 0.00001);
    assert.ok(Math.abs(max.x - min.x - width) < 0.00001);
  }
});

test('living-room fan, range cookware and wall lighting stay available as authored fixtures', () => {
  const home = buildFamilyHome();
  assert.ok(home.root.getObjectByName('family-living-ceiling-fan')?.isGroup);
  assert.ok(home.root.getObjectByName('family-living-fan-light')?.isPointLight);
  assert.ok(home.root.getObjectByName('family-gallery-ceiling-pool')?.isPointLight);
  const cookware = home.root.getObjectByName('family-stove-copper-pot');
  assert.ok(cookware?.isMesh && cookware.position.y > 1);
});
