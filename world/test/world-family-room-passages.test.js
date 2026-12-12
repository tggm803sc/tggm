import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { doorLeafFootprint } from '../src/world/game/door-collision.js';

const dom = installDom();
after(() => dom.restore());
const expected = [
  ['chester-player-bedroom', -3, -3, -1],
  ['chester-family-bathroom', -3, 1.9, -1],
  ['chester-family-kitchen', 3, 1.6, 1],
];

test('three room doors are one visible mesh each with matching closed collision', () => {
  const home = buildFamilyHome({ settings: { mobile: true, dynamicLights: 0 } });
  assert.ok(home.batching.after <= 185);
  home.root.updateMatrixWorld(true);
  for (const [id, x, z, side] of expected) {
    const door = home.doors.find(d => d.id === id);
    assert.ok(door, id);
    let meshes = 0;
    door.group.traverse(node => { if (node.isMesh && node.visible) meshes++; });
    assert.equal(meshes, 1);
    const closed = new Box3().setFromObject(door.group);
    const collider = doorLeafFootprint(door);
    assert.ok(closed.min.x < x && closed.max.x > x, id + ': closed across wall line');
    assert.ok(closed.min.z < z && closed.max.z > z, id + ': closed across route');
    assert.ok(Math.abs(closed.min.x - collider.minX) < 0.001);
    assert.ok(Math.abs(closed.max.x - collider.maxX) < 0.001);
    for (const amount of [0.25, 0.5, 0.75, 1]) {
      const swept = doorLeafFootprint({ ...door, open: amount });
      for (const solid of home.colliders) {
        if (solid.tag === 'wall' || (solid.maxY ?? 2) <= 0.03 || (solid.minY ?? 0) >= 2.06) continue;
        const overlapX = Math.min(swept.maxX, solid.maxX) - Math.max(swept.minX, solid.minX);
        const overlapZ = Math.min(swept.maxZ, solid.maxZ) - Math.max(swept.minZ, solid.minZ);
        assert.ok(overlapX <= 0.05 || overlapZ <= 0.05, id + ': sweep clears ' + solid.tag);
      }
    }
    door.setOpen(1);
    const open = new Box3().setFromObject(door.group);
    assert.ok(side < 0 ? open.min.x < x - 0.8 : open.max.x > x + 0.8, id + ': swings into its room');
    assert.ok(z > open.max.z + 0.3, id + ': open leaf clears the crossing lane');
  }
});

test('normal shared session opens each leaf on approach and preserves open and closed collision', () => {
  const profile = createPlayerProfile({ avatar: defaultAvatarConfig({ name: 'Door QA' }), backgroundId: 'graft', careerId: 'producer', now: 10 }).profile;
  const save = createCareerSave({ profile, now: 20 }).save;
  const { session } = createHeadlessSession({ dom, save });
  const doorState = id => session.debugDoorStates().find(d => d.id === id);
  const ticks = n => { for (let i = 0; i < n; i++) session.debugTick(1 / 60); };
  try {
    session.start('free-roam');
    session.enterScene('scene-family-home');
    for (const [id, x, z, side] of expected) {
      session.debugTeleport(0, 0, 0); // stage at hallway centre out of reach
      ticks(30);
      assert.equal(doorState(id)?.open, 0, id + ': away closes the leaf');
      assert.equal(session.debugPointBlocked(x, z)?.tag, 'door:' + id);
      const heading = side * Math.PI / 2;
      const probe = () => session.debugWalkProbe({ x: x - side * 0.85, z, heading, seconds: 0.64 });
      assert.equal(probe().blocked, true, id + ': closed leaf stops free-foot movement');
      session.debugTeleport(x - side * 0.85, z, heading); // matched hallway approach
      ticks(5);
      assert.ok(doorState(id).open > 0 && doorState(id).open < 1, id + ': gradual motion');
      ticks(20);
      assert.equal(doorState(id).open, 1, id + ': fully opens through shared frame update');
      assert.notEqual(session.debugPointBlocked(x, z)?.tag, 'door:' + id);
      const passed = probe();
      assert.ok(side * (passed.x - x) > 0.45, id + ': free-foot solver crosses the open doorway');
    }
  } finally {
    session.destroy();
  }
});
