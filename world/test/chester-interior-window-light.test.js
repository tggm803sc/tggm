import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, homeRoomAt } from '../src/world/game/family-home.js';
import { familyDaylight } from '../src/world/game/family-window-light.js';

test('Chester window light warms daylight, fades in rain, and is off after dark',()=>{
  assert.equal(familyDaylight(23,{}),0);
  assert.equal(familyDaylight(2,{}),0);
  assert.ok(familyDaylight(8,{}) < familyDaylight(12,{}));
  assert.ok(familyDaylight(12,{rain:1}) < familyDaylight(12,{cloudCover:1}));
  assert.ok(familyDaylight(12,{cloudCover:1}) < familyDaylight(12,{}));
});

test('three window apertures stay inside their room in one depth-tested visual draw',()=>{
  const home=buildFamilyHome({settings:{dynamicLights:0}});
  const shaft=home.root.getObjectByName('family-window-light-shafts');
  assert.ok(shaft?.isMesh);
  assert.equal(shaft.material.forceSinglePass,true);
  assert.equal(shaft.material.depthTest,true);
  assert.equal(shaft.material.depthWrite,false);
  assert.equal(shaft.visible,false);
  home.setStreetLife({hour:10,weather:{}});
  assert.equal(shaft.visible,true);
  home.setStreetLife({hour:22});
  assert.equal(shaft.visible,false);
  const points=shaft.geometry.getAttribute('position');
  assert.equal(points.count,54);
  for(let i=0;i<points.count;i++) {
    const expected=['bedroom','living','kitchen'][Math.floor(i/18)];
    assert.equal(homeRoomAt(points.getX(i),points.getZ(i))?.id,expected);
  }
  assert.equal(home.colliders.some(c=>c.tag?.includes('window-light')),false);
});
