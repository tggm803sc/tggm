import assert from 'node:assert/strict';
import test from 'node:test';
import {createArcadePursuit,buildPursuitRoads,pursuitRoadAt,applyPursuitContact} from '../src/world/game/arcade-pursuit.js';
const road=[{from:{x:0,z:-100},to:{x:0,z:450},width:12}];
const position=(z,extra={})=>({x:0,z,heading:0,speed:18,...extra});
const move=(a,z,extra={})=>a.update(.1,{vehicle:position(z),driving:true, ...extra});
function setup(rows=road,scene='scene-corridor'){
  const a=createArcadePursuit();a.setScene(scene,rows);return a;
}
const checks=[];
checks.push(['route compiler follows actual bends instead of the bounding box',()=>{
  const segments=buildPursuitRoads([{from:{x:0,z:0},via:[{x:0,z:25}],to:{x:27,z:25},width:8}]);
  assert.equal(segments.length,2);
  assert.equal(pursuitRoadAt(segments,{x:15,z:12}),null);
  assert.ok(pursuitRoadAt(segments,{x:15,z:25}));
}]);
checks.push(['Heat is bounded and escalates from two sustained speed windows',()=>{
  const a=setup();
  for(let i=0;i<42;i++)move(a,i*1.8,{legalSpeed:14});
  assert.equal(a.snapshot().tier,1);assert.equal(a.snapshot().active,false);
  for(let i=42;i<80;i++)move(a,i*1.8,{legalSpeed:14});
  assert.equal(a.snapshot().tier,2);assert.equal(a.snapshot().active,true);
  assert.ok(a.snapshot().vehicles.some(v=>v.kind==='patrol'));
  a.addHeat(50);assert.equal(a.snapshot().tier,3);
}]);
checks.push(['One clearly marked partial roadblock waits before entering the collider solver',()=>{
  const a=setup();a.addHeat(3);
  let spotted=false,solid=false;
  for(let i=0;i<119;i++){
    const p=a.update(.1,{driving:true,vehicle:position(i*.7,{speed:7})});
    assert.ok(p.vehicles.length<=2);
    if(p.barrier&&!spotted){spotted=true;assert.equal(p.barrier.solid,false);assert.deepEqual(a.obstacleBoxes(),[]);}
    if(p.barrier?.solid){solid=true;assert.ok(a.obstacleBoxes()[0].minX>0,'barrier leaves the opposite lane clear');}
  }
  assert.ok(spotted&&solid);
}]);
checks.push(['Obstacle geometry refuses blocked spawns and game contact never injects movement',()=>{
  const a=setup();a.addHeat(3);
  const box={minX:-9,maxX:9,minZ:-80,maxZ:300};
  for(let i=0;i<82;i++)move(a,i,{traffic:[box]});
  assert.ok(a.snapshot().vehicles.length===0);
  assert.equal(a.obstacleBoxes().length,0);
  const p=applyPursuitContact(position(10),{keep:.01,yaw:2});
  assert.equal(p.x,0);assert.equal(p.z,10);assert.equal(p.speed,14.4);assert.equal(p.heading,.15);
}]);
checks.push(['A continuous northbound Undertow pass escapes; teleports and wrong lanes do not',()=>{
  const tunnel=[{from:{x:-36,z:270},to:{x:-36,z:356},width:8.2}];
  const drive=(a,z,x=-36)=>a.update(.1,{vehicle:position(z,{x,speed:9}),driving:true});
  const a=setup(tunnel);a.addHeat(2);let last;
  for(let z=297;z<332;z++)last=drive(a,z);
  assert.equal(last.event,'undertow');assert.equal(last.state,'cooldown');
  assert.equal(a.addHeat(3),false);
  const wrong=setup(tunnel);wrong.addHeat(2);
  for(let z=297;z<332;z++)last=drive(wrong,z,-39);
  assert.notEqual(last.event,'undertow');
  const warp=setup(tunnel);warp.addHeat(2);
  drive(warp,303);drive(warp,305);
  assert.notEqual(drive(warp,332).event,'undertow');
}]);
checks.push(['Interiors and user-disabled laws clear pursuit without any collateral state',()=>{
  const a=setup();a.addHeat(2);move(a,20);a.setScene('scene-studio',road);
  assert.equal(a.snapshot().tier,0);assert.equal(a.addHeat(3),false);
  const b=setup();b.addHeat(3);move(b,20);
  assert.equal(move(b,21,{enabled:false}).active,false);
}]);
checks.push(['Contact events respect the cooldown and only slow the arcade car',()=>{
  const a=setup();a.addHeat(2);const contacts=[];
  for(let i=0;i<240;i++){
    const vehicle=position(i*.6,{speed:6});
    const {contact}=a.update(.1,{driving:true,vehicle});
    if(!contact)continue;
    const result=applyPursuitContact(vehicle,contact);
    assert.equal(result.z,vehicle.z);
    assert.ok(result.speed>0&&result.speed<vehicle.speed&&Math.abs(result.heading)<=.15);
    contacts.push(i);
  }
  assert.ok(contacts.length>1);
  assert.ok(contacts.slice(1).every((step,i)=>step-contacts[i]>=18));
}]);
checks.push(['The connected Chester house-frame uses street roads without activating on the lot',()=>{
  const a=setup(road,'scene-family-home');
  for(let i=0;i<200;i++)a.update(.1,{driving:true,legalSpeed:6,vehicle:position(i*1.8,{x:22})});
  assert.equal(a.snapshot().tier,0);
  for(let i=0;i<80;i++)move(a,i*1.8,{legalSpeed:14});
  assert.equal(a.snapshot().active,true);
}]);
for(const [name,check] of checks)test(name,check);
