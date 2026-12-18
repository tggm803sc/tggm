import assert from 'node:assert/strict';
import test from 'node:test';
import { I277_EXIT_PATH,I277_RETURN_PATH,I277_LINKS,i277Unlocked } from '../src/world/data/i277-connector.js';
import { DISTRICT_ROADS } from '../src/world/data/district.js';
import { regionalRoadRoute } from '../src/world/geo/regional-road-route.js';
import { crossedRoadLink } from '../src/world/world-road-links.js';
import { i277RampPoints } from '../src/world/game/i277-connector.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

test('free-roam only: protects the first 721 East arrival and real story missions',()=>{
  for(const link of I277_LINKS) {
    const cross=(link.crossMin+link.crossMax)/2;
    const position={x:link.edge-1,z:cross};
    assert.equal(crossedRoadLink(link.from,position,{driving:true}),null);
    assert.equal(crossedRoadLink(link.from,position,{driving:true,allowFeature:x=>x==='i277'})?.id,link.id);
    assert.equal(crossedRoadLink(link.from,position,{driving:true,missionId:'active',allowFeature:()=>true}),null);
    assert.notEqual(crossedRoadLink(link.to,link.spawn,{driving:true,allowFeature:()=>true})?.feature,'i277');
  }
  assert.equal(i277Unlocked({world:{entry:{mode:'new-life',movingDay:{done:['leave']}}}}),false);
  assert.equal(i277Unlocked({world:{entry:{mode:'new-life',movingDay:{firstNightClosed:true}}}}),true);
  assert.equal(i277Unlocked({world:{entry:{mode:'free-roam'}}}),true);
  assert.equal(regionalRoadRoute('scene-corridor','scene-district')[0].to,'scene-apartments');
  const city=DISTRICT_ROADS.find(r=>r.id==='9th-st');
  const spawn=I277_LINKS[0].spawn;
  assert.ok(Math.abs(spawn.x-city.x)<city.w/2&&Math.abs(spawn.z-city.z)<city.d/2);
});
test('both ramp centerlines stay on the supported pavement and clear of fixed props',()=>{
  const c=buildCorridor({settings:{mobile:true,detail:'low',dynamicLights:0}});
  const obstacles=c.colliders.filter(x=>x.tag!=='traffic');
  for(const [tag,path] of [['i277-ramp-out',I277_EXIT_PATH],['i277-ramp-in',I277_RETURN_PATH]]) {
    assert.ok(c.root.getObjectByName(tag));
    const points=i277RampPoints(path,132);
    for(let i=0;i<points.length-1;i++) {
      const {x,z}=points[i],next=points[i+1],heading=Math.atan2(next.x-x,next.z-z);
      const state=resolveVehicleFootprint({x,z,heading,speed:10},obstacles,{radius:1.1,halfLength:1.6});
      assert.ok(Math.hypot(x-state.x,z-state.z)<.005,JSON.stringify({tag,x,z,state}));
      assert.ok(c.grounds.some(p=>p.tag===tag&&p.minX<=x&&p.maxX>=x&&p.minZ<=z&&p.maxZ>=z));
    }
  }
});
