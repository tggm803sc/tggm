import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group } from 'three';
import { DISTRICT_ROADS,SIDEWALK_WIDTH } from '../src/world/data/district.js';
import { addMotorsCarMeet } from '../src/world/game/motors-car-meet.js';

test('display cars fit behind the Ninth Street sidewalk and register solid bodies',()=>{
  const road=DISTRICT_ROADS.find(r=>r.id==='9th-st');
  const edge=road.z+road.d/2+SIDEWALK_WIDTH;
  for(const mobile of [false,true]){
    const info={root:new Group(),colliders:[],grounds:[]};
    const marker=addMotorsCarMeet(info,{mobile});
    assert.ok(marker.x>100);
    assert.equal(info.colliders.length,mobile?1:2);
    for(const box of info.colliders)assert.ok(box.minZ>edge&&box.maxZ<82);
    assert.equal(addMotorsCarMeet(info,{mobile}),marker);
    assert.equal(info.colliders.length,mobile?1:2);
    assert.ok(info.root.getObjectByName('car-meet-placard'));
  }
});
