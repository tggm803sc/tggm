import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CORRIDOR_LANDMARKS,buildCorridor} from '../src/world/game/corridor-scene.js';
import {YORK_I77_EXITS} from '../src/world/data/i77-york-links.js';
import {exit13Points} from '../src/world/game/exit13-i85.js';
import {resolveVehicleFootprint} from '../src/world/driving.js';

test('Rock Hill Exit 79 and Fort Mill Exit 85 signs match drivable named access roads',()=>{
  const c=buildCorridor({settings:{mobile:true,detail:'low',dynamicLights:0}});
  assert.ok(CORRIDOR_LANDMARKS.exit79.z<CORRIDOR_LANDMARKS.exit82.z);
  assert.ok(CORRIDOR_LANDMARKS.exit82.z<CORRIDOR_LANDMARKS.fortMill.z);
  assert.ok(CORRIDOR_LANDMARKS.fortMill.z<CORRIDOR_LANDMARKS.stateLine.z);
  const box=c.colliders.filter(b=>b.tag!=='traffic');
  for(const e of YORK_I77_EXITS){
    assert.ok(c.root.getObjectByName('i77-'+e.id+'-exit'));
    for(const [path,label] of [[e.depart,e.label],[e.local,e.id+' local turnaround'],[e.rejoin,e.end]]){
      assert.ok(c.map.roads.some(x=>x.label===label));
      const pts=exit13Points(path,.65); 
      for(let i=0;i<pts.length-1;i++){
        const {x,z}=pts[i],n=pts[i+1],heading=Math.atan2(n.x-x,n.z-z);
        const s=resolveVehicleFootprint({x,z,heading,speed:7},box,{radius:1.1,halfLength:1.55});
        assert.ok(Math.hypot(s.x-x,s.z-z)<.01,JSON.stringify({label,x,z,s}));
        assert.ok(c.grounds.some(g=>g.tag===label&&g.minX<=x&&g.maxX>=x&&g.minZ<=z&&g.maxZ>=z));
      }
    }
  }
});
