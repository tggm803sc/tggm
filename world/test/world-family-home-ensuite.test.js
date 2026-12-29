import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, homeRoomAt } from '../src/world/game/family-home.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { blockedByCapsule, buildSurfaceIndex, groundAt, moveCapsule } from '../src/world/game/foot-physics.js';

test('parents’ bedroom has a physical ensuite door, clear approach, and a grounded return', () => {
  const h = buildFamilyHome({settings:{dynamicLights:0}});
  const d = h.doors.find(d=>d.id==='chester-parents-ensuite');
  assert.ok(d);
  const start = {x:5.01,y:0,z:-5.45};
  const closed = moveCapsule(start,0,-2.8,[...h.colliders,...doorPanels([d])]);
  assert.ok(closed.blocked && closed.z>-7.15);
  const open = [...h.colliders,...doorPanels([{...d,open:1}])];
  const crossed = moveCapsule(start,0,-2.8,open);
  assert.ok(!crossed.blocked && crossed.z < -8.20);
  assert.equal(homeRoomAt(crossed.x,crossed.z)?.id,'parents-ensuite');
  const g = buildSurfaceIndex(h.grounds);
  assert.equal(groundAt(g,crossed.x,crossed.z,{ feetY:0 })?.surface.tag,'parents-ensuite');
  assert.equal(groundAt(g,start.x,-7.07,{ feetY:0 })?.top,0);
  const back = moveCapsule({...crossed,y:0},0,2.8,open);
  assert.ok(!back.blocked && back.z>-5.55);
  for (const [x,z,tag] of [[6.2,-9.58,'ensuite-vanity'],[8.015,-9.37,'ensuite-shower-screen'],[7.55,-7.96,'ensuite-toilet']]) {
    assert.ok(blockedByCapsule(h.colliders.filter(c=>c.tag===tag),x,z,0),tag+' is solid');
  }
  assert.equal(groundAt(g,7.52,-9.42,{feetY:0}).top,.085);
  assert.equal(blockedByCapsule(h.colliders,7.52,-9.42,.085),null);
  assert.equal(h.doorExit.to,'scene-neighborhood');
  assert.ok(h.doors.some(d=>d.id==='chester-family-garage'));
  assert.ok(h.map.zones.some(m=>m.label==='Parents’ ensuite'));
});
