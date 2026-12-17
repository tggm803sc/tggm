import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Ray, Vector3 } from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { advancePassageLeaf, doorLeafFootprint, doorPanels } from '../src/world/game/door-collision.js';

import { blockedByCapsule, moveCapsule } from '../src/world/game/foot-physics.js';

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
    const leafPlane=id==='chester-player-bedroom' ? x-.25 : x;
    assert.ok(closed.min.x < leafPlane && closed.max.x > leafPlane, id + ': closed across hinge line');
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
    if (id==='chester-player-bedroom') {
      assert.ok(open.max.x-open.min.x<.14,id+': full-open leaf is parallel to the partition, not a screen across the room');
      assert.ok(open.min.x>x-.37 && open.max.x<x-.16,id+': leaf clears the west wall face without jutting into the bedroom');
      assert.ok(open.max.z>-0.40 && z<open.min.z-.30,id+': full swing parks south of the crossing lane');
      // This real standing-camera sightline crossed the old 90° leaf.
      const eye=new Vector3(-5.65,1.52,-2.45),target=new Vector3(-3.52,1.5,-1.72);
      const ray=new Ray(eye,target.clone().sub(eye).normalize());
      const masks=box=>{
        const hit=ray.intersectBox(box,new Vector3());
        return Boolean(hit && eye.distanceToSquared(hit)<eye.distanceToSquared(target));
      };
      assert.equal(masks(open),false,'open leaf cannot mask the body/bedroom view');
      door.setOpen(Math.PI / 2 / door.swing);
      assert.equal(masks(new Box3().setFromObject(door.group)),true,'the same standing view exposes the old 90° obstruction');
      door.setOpen(1);
      assert.ok(open.max.x<-3.15,'leaf clears the solid partition rather than clipping into it');
    } else {
      assert.ok(side < 0 ? open.min.x < x - 0.8 : open.max.x > x + 0.8, id + ': swings into its room');
      assert.ok(z > open.max.z + 0.3, id + ': open leaf clears the crossing lane');
    }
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


test('opening leaf remains solid without filling its empty diagonal corner or closing onto feet',()=>{
  const home=buildFamilyHome({settings:{mobile:true,dynamicLights:0}});
  const door=home.doors.find(d=>d.id==='chester-player-bedroom');
  const moving={...door,open:.76};
  const [panel]=doorPanels([moving]);
  const leaf=panel.footLeaf;
  assert.ok(leaf);
  const center={x:leaf.x+leaf.dirX*.95,z:leaf.z+leaf.dirZ*.95};
  assert.equal(blockedByCapsule([panel],center.x,center.z,0)?.tag,'door:chester-player-bedroom');
  const empty={x:panel.maxX-.07,z:panel.maxZ-.07};
  assert.equal(blockedByCapsule([panel],empty.x,empty.z,0),null,'empty broad phase corner remains walkable');
  const parkedPanels=doorPanels([{...door,open:1}]);
  const [{footLeaf:parked}]=parkedPanels;
  const panelMid={x:parked.x+.85*parked.dirX,z:parked.z+.85*parked.dirZ};
  assert.equal(blockedByCapsule(parkedPanels,panelMid.x,panelMid.z,0)?.tag,'door:chester-player-bedroom');
  assert.equal(blockedByCapsule(parkedPanels,-4.17,panelMid.z,0),null,'no standing capsule is blocked in the former projected panel area');
  const forcedShortSensor={...door,autoRadius:.01,open:1};
  const occupant={x:parked.x-.19,z:parked.z+.65};
  assert.equal(advancePassageLeaf(forcedShortSensor,occupant,1/60),1,'closing must not sweep the occupied spot');
  assert.ok(advancePassageLeaf(forcedShortSensor,{x:1,z:0},1/60)<1,'after the arc is clear the hinge closes');
});

test('actual bedroom desk and rear storage stop a standing capsule, while gear and hall stay reachable',()=>{
  const home=buildFamilyHome({settings:{mobile:true,dynamicLights:0}});
  const rear=home.colliders.find(c=>c.tag==='desk-rear-storage');
  assert.equal(rear.minZ,-7,'joins the north wall without a pass-through');
  assert.equal(blockedByCapsule([rear],-3.85,-6.6,0)?.tag,'desk-rear-storage');
  const start={x:-3.9,y:0,z:-4.59};
  assert.equal(blockedByCapsule(home.colliders,start.x,start.z,start.y),null,'packing gear still reachable');
  const push=moveCapsule(start,0,-3.5,home.colliders);
  assert.ok(push.blockedZ && push.z>=-5.14,'walking directly forward stops in front of desktop');
  const door=home.doors.find(d=>d.id==='chester-player-bedroom');
  const solids=[...home.colliders,...doorPanels([{...door,open:1}])];
  const hall=moveCapsule({x:home.spawn.x,z:-3,y:0},4.1,0,solids);
  assert.ok(!hall.blocked && hall.x>-2.0);
  assert.ok(!moveCapsule({x:hall.x,z:hall.z,y:0},-4.1,0,solids).blocked);
  const continued=moveCapsule({x:-1.5,z:-3,y:0},0,2,solids);
  assert.ok(!continued.blocked && continued.z>-1.1,'open leaf never blocks the existing turn down the hall');
});

test('the real follow lens stays below the bedroom threshold header on both sides', () => {
  const profile = createPlayerProfile({ avatar: defaultAvatarConfig({ name: 'Camera QA' }), backgroundId: 'graft', careerId: 'producer', now: 10 }).profile;
  const save = createCareerSave({ profile, now: 20 }).save;
  const { session } = createHeadlessSession({ dom, save });
  try {
    session.start('free-roam');
    session.enterScene('scene-family-home');
    for (const [x, heading] of [[-4.85, Math.PI/2],[-1.08, Math.PI/2],[-1.08, -Math.PI/2]]) {
      session.debugTeleport(x,-3,heading);
      session.debugCamera({ yaw:0, pitch:.38, distance:5.6 });
      session.debugTick(1/60);
      const pose=session.debugPose();
      assert.ok(pose.camera.y <= 2.03, 'threshold camera must look below the casing with a high orbit');
    }
  } finally { session.destroy(); }
});
