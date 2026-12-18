import {test} from 'node:test';
import assert from 'node:assert/strict';
import {I85_SCENE,I85_LINKS,I85_TURN,I85_WEST,I85_EAST,EXIT13_CORRIDOR_OUT,EXIT13_CORRIDOR_IN} from '../src/world/data/exit13-i85.js';
import {crossedRoadLink} from '../src/world/world-road-links.js';
import {regionalRoadRoute} from '../src/world/geo/regional-road-route.js';
import {exit13Points} from '../src/world/game/exit13-i85.js';
import {normalizeWorldPosition} from '../src/world/world-position.js';
test('Exit 13 is gated to optional drivers and never replaces the mandatory apartment arrival',()=>{
  const opts={driving:true,allowFeature:f=>f==='i85'};
  assert.equal(crossedRoadLink('scene-corridor',{x:-67,z:891},opts)?.to,I85_SCENE);
  assert.equal(crossedRoadLink('scene-corridor',{x:-67,z:891},{...opts,missionId:'chapter1'}),null);
  assert.equal(crossedRoadLink('scene-corridor',{x:-67,z:891},{driving:true}),null);
  assert.equal(crossedRoadLink('scene-corridor',{x:7,z:908},opts),null);
  assert.equal(crossedRoadLink(I85_SCENE,{x:25,z:-10},opts)?.destination,'chester');
  assert.equal(crossedRoadLink(I85_SCENE,{x:25,z:13},opts),null);
  assert.equal(regionalRoadRoute('scene-corridor',I85_SCENE),null);
  assert.equal(regionalRoadRoute('scene-corridor','scene-apartments')[0].to,'scene-apartments');
});
test('Turnaround overlaps both paved I-85 carriageways and no corridor ramp reaches the arrival Z threshold',()=>{
  assert.ok(Math.abs(I85_WEST.at(-1).z-I85_TURN[0].z)<3);
  assert.ok(Math.abs(I85_EAST[0].z-I85_TURN.at(-1).z)<3);
  for(const path of [EXIT13_CORRIDOR_OUT,EXIT13_CORRIDOR_IN]){
    const p=exit13Points(path);
    assert.ok(p.every(x=>x.z<903));
    assert.ok(p.every((x,i)=>!i||x.distanceTo(p[i-1])<1.36));
  }
  assert.equal(EXIT13_CORRIDOR_OUT[0].x,2.6);
  assert.equal(EXIT13_CORRIDOR_IN.at(-1).x,25.4);
  for(const link of I85_LINKS)assert.ok(Number.isFinite(link.spawn.heading));
});
test('a disposable career can retain a valid I-85 driver checkpoint',()=>{
  const p={x:19,z:15,heading:-Math.PI/2};
  const s=normalizeWorldPosition({version:1,sceneId:I85_SCENE,mode:'vehicle',player:{...p,y:0},
    vehicle:{...p,id:'family-sedan'},seatId:'driver'});
  assert.equal(s.sceneId,I85_SCENE);
  assert.equal(s.seatId,'driver');
});
test('the built Exit 13 and Exit 38 mouths are paved and clear for the starter sedan',async()=>{
  const {buildCorridor}=await import('../src/world/game/corridor-scene.js');
  const {resolveVehicleFootprint}=await import('../src/world/driving.js');
  const c=buildCorridor({settings:{mobile:true,detail:'low',dynamicLights:0}});
  const obstacles=c.colliders.filter(x=>x.tag!=='traffic');
  for(const [tag,path] of [['Exit 13 · I-85 South',EXIT13_CORRIDOR_OUT],['Exit 38 · I-77 South',EXIT13_CORRIDOR_IN]]){
    assert.ok(c.root.getObjectByName(tag));
    const points=exit13Points(path,.7);
    for(let i=0;i<points.length-1;i++){
      const {x,z}=points[i],n=points[i+1],heading=Math.atan2(n.x-x,n.z-z);
      const s=resolveVehicleFootprint({x,z,heading,speed:8},obstacles,{radius:1.1,halfLength:1.55});
      assert.ok(Math.hypot(s.x-x,s.z-z)<.006,JSON.stringify({tag,x,z,s}));
      assert.ok(c.grounds.some(g=>g.tag===tag&&x>=g.minX&&x<=g.maxX&&z>=g.minZ&&z<=g.maxZ));
    }
  }
});
test('I-85 deck, grade-separated span, median, and live traffic do not occupy the through path',async()=>{
  const {buildI85Exit13}=await import('../src/world/game/exit13-i85.js');
  const s=buildI85Exit13({settings:{mobile:true}});
  assert.ok(s.root.getObjectByName('I-85 South · Gastonia divider'));
  assert.ok(s.root.getObjectByName('I-85 North · Charlotte divider'));
  const piers=s.colliders.filter(c=>c.tag==='i77-overpass-pier');
  assert.equal(piers.length,4);
  assert.ok(piers.every(c=>c.maxZ< -18||c.minZ>19));
  const outsideLanes=s.colliders.filter(c=>c.tag==='traffic');
  assert.equal(outsideLanes.length,3);
  const before=outsideLanes.map(c=>c.minX);
  s.update(.25,{vehicle:{x:-106,z:15.35}});
  assert.equal(outsideLanes.filter((c,i)=>c.minX>before[i]).length,1);
  assert.equal(outsideLanes.filter((c,i)=>c.minX<before[i]).length,2);
});
