import { OLD_RICHBURG_ROAD } from '../src/world/game/old-richburg-road.js';
import { Raycaster,Vector3 } from 'three';
import { GREAT_FALLS_SC97 } from '../src/world/game/great-falls-sc97.js';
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

test('Great Falls approach starts and ends on existing Exit 55 pavement without changing northbound links',()=>{
  const b=SOUTHERN_EXITS.find(e=>e.number===55),r=GREAT_FALLS_SC97.route;
  assert.deepEqual(r[0],b.local[1]);
  assert.deepEqual(r.at(-1),b.local.at(-2));
  const scene=buildSouthernI77({settings:{mobile:true}});
  clear(scene,[...b.leave,...r,...b.rejoin]);
  assert.ok(scene.map.markers.some(m=>m.x>230&&m.label==='Great Falls · SC-97'));
  assert.ok(scene.map.roads.some(m=>m.label===GREAT_FALLS_SC97.label&&m.from.x>240));
  assert.ok(scene.map.buildings.some(m=>m.label==='Great Falls roadside block'));
  assert.ok(Math.max(...r.map(p=>p.x))<=scene.bounds.maxX-4);
});

test('both Rocky Creek spans have uninterrupted visible decks and guardrails clear of the travel lane',()=>{
  const scene=buildSouthernI77({settings:{mobile:true}});
  scene.root.updateMatrixWorld(true);
  const road=scene.root.getObjectByName(GREAT_FALLS_SC97.label);
  assert.ok(road);
  const onRoad=(x,z)=>{
    const ray=new Raycaster(new Vector3(x,3,z),new Vector3(0,-1,0));
    return ray.intersectObject(road,false)[0]?.point.y;
  };
  const rails=scene.colliders.filter(c=>c.tag==='great-falls-bridge-rail');
  assert.equal(rails.length,4);
  for(const z of [84,121]) for(let x=168;x<=191;x++){
    assert.ok(Math.abs(onRoad(x,z)-.096)<.001,JSON.stringify({x,z}));
    assert.ok(onRoad(x,z-2)>.09&&onRoad(x,z+2)>.09);
    assert.ok(!rails.some(c=>x>c.minX&&x<c.maxX&&c.maxZ>z-2.8&&c.minZ<z+2.8));
  }
  assert.ok(scene.grounds.some(b=>b.tag==='great-falls-creek-bed'&&b.top<0));
});


test('signed S-56 village approach is paved from each Exit 62 ramp without replacing the original loop',()=>{
  const a=SOUTHERN_EXITS.find(e=>e.number===62),r=OLD_RICHBURG_ROAD;
  assert.deepEqual(r.out[0],a.leave.at(-1));
  assert.deepEqual(r.back.at(-1),a.rejoin[0]);
  assert.deepEqual(r.out.at(-1),r.local[0]);
  assert.deepEqual(r.local.at(-1),r.back[0]);
  const scene=buildSouthernI77({settings:{mobile:true}});
  clear(scene,[...a.leave,...r.out.slice(1),...r.local.slice(1),...r.back.slice(1),...a.rejoin.slice(1)]);
  scene.root.updateMatrixWorld(true);
  const feature=scene.root.getObjectByName('old-richburg-road');
  const labels=[r.label,'Richburg village turnaround','Old Richburg Road · I-77 return'];
  const ribbons=labels.map(label=>feature.getObjectByName(label));
  assert.ok(ribbons.every(Boolean));
  for(const pts of [r.out,r.local,r.back])for(const q of exit13Points(pts,.65).slice(1,-1)){
    const hits=new Raycaster(new Vector3(q.x,3,q.z),new Vector3(0,-1,0)).intersectObjects(ribbons,false);
    assert.ok(Math.abs((hits[0]?.point.y??0)-.096)<.001,JSON.stringify(q));
  }
  assert.ok(scene.map.markers.some(m=>m.x===212&&m.label==='Old Richburg Road · S-56'));
  assert.ok(scene.map.buildings.some(m=>m.label==='Richburg village frontage'));
  const sign=feature.getObjectByName('old-richburg-return-guide');
  assert.match(sign.userData.tggSignText,/EXIT 62 RETURN/);
});
