import test from 'node:test';
import assert from 'node:assert/strict';
import { crewMeetLocation } from '../src/world/crew-night-meets.js';
import { mountCrewMeet } from '../src/world/game/crew-meet-scene.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { mountChesterMotorsYard } from '../src/world/game/chester-motors-yard.js';

test('both walk-up points remain clear and Mobile Low mounts sculpted 3D crowd only at night nearby',()=>{
  const scenes=[
    {id:'scene-family-home',info:buildConnectedChester({settings:{quality:'low',mobile:true}})},
    {id:'scene-neighborhood',info:buildConnectedChester({streetFrame:true,settings:{quality:'low',mobile:true}})},
  ];
  for(const {id,info} of scenes){
    mountChesterMotorsYard(info);
    const spot=crewMeetLocation(id,info), meet=mountCrewMeet(info,spot,{mobile:true});
    assert.ok(!info.colliders.some(c=>spot.x>c.minX-.5&&spot.x<c.maxX+.5&&spot.z>c.minZ-.5&&spot.z<c.maxZ+.5));
    meet.update(.05,{hour:15,focus:spot});
    assert.equal(meet.root.children.length,0);
    meet.update(.05,{hour:22,focus:{x:spot.x+34,z:spot.z}});
    assert.equal(meet.root.children.length,0);
    meet.update(.05,{hour:22,focus:spot});
    assert.equal(meet.open,true);
    assert.ok(meet.root.getObjectByName('crowd-sculpted-features')?.isInstancedMesh);
    assert.ok(info.map.zones.some(z=>z.label.startsWith(spot.label)));
    let drawCalls=0;meet.root.traverse(node=>{if(node.isMesh&&node.visible)drawCalls++;});
    assert.ok(drawCalls<=55,'night meet draw-call budget: '+drawCalls);
    meet.source.setPlaying(true);meet.update(.05,{hour:22,focus:spot});
    assert.equal(meet.root.userData.speakerLight.color.getHexString(),'8affc8');
    meet.update(.05,{hour:6,focus:spot});
    assert.equal(meet.open,false);
    assert.equal(meet.root.visible,false);
  }
});
