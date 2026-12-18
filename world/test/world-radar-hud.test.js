import test from 'node:test';
import assert from 'node:assert/strict';
import { radarViewport, radarDrivingData } from '../src/world/ui/radar-hud.js';

test('local Chester radar follows Jordan on foot and widens while driving',()=>{
  const world={minX:-160,maxX:1380,minZ:-125,maxZ:210};
  const player={x:1052,z:-40};
  const walk=radarViewport(world,player,360,220,false);
  const car=radarViewport(world,player,360,220,true);
  assert.equal(walk.local,true);
  assert.equal(walk.px(player.x),180);
  assert.equal(walk.py(player.z),110);
  assert.ok(car.scale>0&&car.scale<walk.scale);
  assert.ok(walk.px(player.x+15)>180);
});
test('a fitted house map stays legible without adding invented world points',()=>{
  const room={minX:-12,maxX:12,minZ:-8,maxZ:6};
  const fit=radarViewport(room,{x:9,z:5},360,220,false);
  assert.equal(fit.local,false);
  assert.ok(fit.px(-12)>0&&fit.px(12)<360);
  assert.ok(fit.py(-8)>0&&fit.py(6)<220);
});
test('road instruments are read-only and never create a boost value without telemetry',()=>{
  assert.deepEqual(radarDrivingData(13.4,42),{mph:30,fuelPct:42,gear:'D3',reverse:false,boostSeconds:null,boostMax:3,boostActive:false});
  assert.deepEqual(radarDrivingData(-8,110,{charge:1.45,boosting:true}),{
    mph:18,fuelPct:100,gear:'R',reverse:true,boostSeconds:1.5,boostMax:3,boostActive:true,
  });
  assert.equal(radarDrivingData(0,0,{charge:-.2}).boostSeconds,0);
});


test('round radar fits all room corners without forcing corner pixels off the dial', () => {
  const room = { minX: -18, maxX: 14, minZ: -6, maxZ: 10 };
  const dial = radarViewport(room, { x: 0, z: 0 }, 288, 288, false);
  for (const x of [room.minX, room.maxX]) {
    for (const z of [room.minZ, room.maxZ]) {
      assert.ok(Math.hypot(dial.px(x) - 144, dial.py(z) - 144) < 144);
    }
  }
});

test('corner cluster keeps neutral and reverse or displays six forward speed tiers', () => {
  assert.equal(radarDrivingData(0, 72).gear, 'N');
  assert.equal(radarDrivingData(0, 72, null, 'D').gear, 'D1');
  assert.equal(radarDrivingData(0, 72, null, 'R').gear, 'R');
  for (const [speed, gear] of [[3, 'D1'], [6, 'D2'], [14, 'D3'], [22, 'D4'], [34, 'D5'], [40, 'D6']]) {
    assert.equal(radarDrivingData(speed, 72).gear, gear);
  }
  assert.equal(radarDrivingData(2, 72, { charge: 0 }).boostMax, 3);
});
