import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crossedRoadLink} from '../src/world/world-road-links.js';
import {regionalRoadRoute} from '../src/world/geo/regional-road-route.js';
import {normalizeWorldPosition} from '../src/world/world-position.js';
import {SOUTHERN_I77,SOUTHERN_MOUTH,SOUTHERN_EXITS,SOUTHERN_TURN,SOUTHERN_I77_NB,SOUTHERN_I77_SB} from '../src/world/data/i77-southern.js';
import {buildCorridor} from '../src/world/game/corridor-scene.js';
import {buildSouthernI77} from '../src/world/game/i77-southern.js';
import {exit13Points} from '../src/world/game/exit13-i85.js';
import {resolveVehicleFootprint} from '../src/world/driving.js';
const open={driving:true,allowFeature:f=>f==='i77-south'};
test('lane-bounded optional southern approaches leave Chester and apartments unchanged',()=>{
  assert.equal(crossedRoadLink('scene-corridor',{x:28,z:15},open)?.to,SOUTHERN_I77);
  assert.equal(crossedRoadLink('scene-corridor',{x:0,z:11},open),null);
  assert.equal(crossedRoadLink('scene-corridor',{x:28,z:15},{...open,missionId:'opening'}),null);
  assert.equal(crossedRoadLink('scene-corridor',{x:28,z:15},{driving:true}),null);
  assert.equal(crossedRoadLink(SOUTHERN_I77,{x:5,z:408},open)?.spawn.z,18);
  assert.equal(crossedRoadLink(SOUTHERN_I77,{x:28,z:408},open),null);
  assert.equal(regionalRoadRoute('scene-corridor',SOUTHERN_I77),null);
  assert.equal(regionalRoadRoute('scene-corridor','scene-apartments')[0].to,'scene-apartments');
});
function clear(scene,path) {
  const solid=scene.colliders.filter(b=>b.tag!=='traffic');
  const points=exit13Points(path,.8);
  for(let i=0;i<points.length-1;i++){
    const {x,z}=points[i],next=points[i+1],heading=Math.atan2(next.x-x,next.z-z);
    const s=resolveVehicleFootprint({x,z,heading,speed:8},solid,{radius:1.1,halfLength:1.55});
    assert.ok(Math.hypot(s.x-x,s.z-z)<.01,JSON.stringify({x,z,s,path}));
    assert.ok(scene.grounds.some(b=>!/verge/.test(b.tag)&&b.minX<=x&&b.maxX>=x&&b.minZ<=z&&b.maxZ>=z),JSON.stringify({x,z}));
  }
}
test('Exit 62 and 55 lead to separate paved, clear local loops and southbound rejoins',()=>{
  const region=buildSouthernI77({settings:{mobile:true}});
  for(const e of SOUTHERN_EXITS)for(const p of [e.leave,e.rejoin,e.local])clear(region,p);
  for(const p of [SOUTHERN_I77_SB,SOUTHERN_TURN,SOUTHERN_I77_NB])clear(region,p);
  assert.ok(region.map.markers.some(x=>x.label.includes('Exit 62')));
  assert.ok(region.map.markers.some(x=>x.label.includes('Great Falls')));
});
test('new main-corridor pavement stays clear of existing Chester props',()=>{
  clear(buildCorridor({settings:{mobile:true,detail:'low',dynamicLights:0}}),SOUTHERN_MOUTH);
});
test('the new authored region can restore a disposable driving position',()=>{
  const p={x:28,z:160,heading:Math.PI};
  assert.equal(normalizeWorldPosition({version:1,sceneId:SOUTHERN_I77,mode:'vehicle',player:{...p,y:0},vehicle:{...p,id:'family-sedan'},seatId:'driver'})?.sceneId,SOUTHERN_I77);
});
