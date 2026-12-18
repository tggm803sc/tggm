import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PALMETTO_BAY,PALMETTO_PUMP,nearPalmettoPump } from '../src/world/game/palmetto-pump.js';
import { buildChesterRuralApproach } from '../src/world/game/chester-sc9-rural.js';
import { beginMeteredFuel,advanceMeteredFuel,settleMeteredFuel } from '../src/world/garage-metered-fuel.js';
import { createStreetballGame,stepStreetballGame } from '../src/world/streetball.js';
import { courtNetMotion } from '../src/world/game/streetball-court-life.js';
import { buildStreetballCourt,CHESTER_COURT } from '../src/world/game/streetball-venues.js';

const atPump={player:{x:PALMETTO_PUMP.x,z:PALMETTO_PUMP.z-1.15},vehicle:{...PALMETTO_BAY,speed:0},vehicleId:'first'};
const save={profile:{cash:25},world:{garage:{vehicles:[{id:'first',fuel:65},{id:'other',fuel:10}]}}};
test('Palmetto has a drivable marked bay and requires a parked, owned car',()=>{
  assert.ok(nearPalmettoPump({...atPump,save}));
  assert.ok(!nearPalmettoPump({...atPump,vehicle:{...atPump.vehicle,speed:3},save}));
  assert.ok(!nearPalmettoPump({...atPump,vehicleId:'loaner',save}));
  const {grounds,colliders}=buildChesterRuralApproach(new THREE.MeshStandardMaterial());
  const bay=grounds.find(g=>g.tag==='palmetto-forecourt');
  assert.ok(bay.minX<PALMETTO_BAY.x-2&&bay.maxX>PALMETTO_BAY.x+2);
  assert.ok(bay.minZ<PALMETTO_BAY.z-1.5&&bay.maxZ>PALMETTO_BAY.z+1.5);
  assert.ok(colliders.filter(c=>c.tag==='sc9-fuel-pump').every(c=>c.minZ>PALMETTO_BAY.z+1.5));
});
test('dispense previews live gallons with no debit, commits once and preserves other cars',()=>{
  let {session}=beginMeteredFuel(save,'first');
  assert.ok(session.maxSteps>0);
  for(let i=0;i<10;i++)session=advanceMeteredFuel(session,.1);
  assert.equal(save.profile.cash,25);
  assert.equal(save.world.garage.vehicles[0].fuel,65);
  assert.ok(session.gallons>0&&session.cost>0);
  const outcome=settleMeteredFuel(save,session);
  assert.ok(outcome.ok);
  assert.equal(outcome.save.profile.cash,25-session.cost);
  assert.deepEqual(outcome.save.world.garage.vehicles[1],save.world.garage.vehicles[1]);
  assert.ok(!settleMeteredFuel(outcome.save,session).ok);
  assert.ok(!beginMeteredFuel({...save,profile:{cash:0}},'first').ok);
  assert.ok(!beginMeteredFuel({...save,world:{garage:{vehicles:[{id:'first',fuel:100}]}}},'first').ok);
});
test('step-back opens room after a crossover and release feedback follows the timing',()=>{
  let game=createStreetballGame({seed:4});
  game=stepStreetballGame(game,{dribble:true,moveX:1},.025);
  const before=game.actors[0].z;
  game=stepStreetballGame(game,{stepBack:true},.025);
  assert.ok(game.actors[0].z-before>1.15);
  assert.match(game.lastEvent.message,/Crossover → step-back/);
  const position=game.actors[0].z;
  game=stepStreetballGame(game,{stepBack:true},.08);
  assert.equal(game.actors[0].z,position);
  for(let i=0;i<3;i++)game=stepStreetballGame(game,{shoot:true},.21);
  game=stepStreetballGame(game,{},.015);
  assert.equal(game.lastRelease,'Green release');
});
test('swish net motion stays bounded, moves only one hoop and returns to rest',()=>{
  const root=new THREE.Group();
  const court=buildStreetballCourt(root,CHESTER_COURT);
  const net=root.getObjectByName('chester-nylon-net');
  const data=net.geometry.attributes.position.array;
  const before=Array.from(data);
  const game={...createStreetballGame({seed:2}),netHit:{side:-1,serial:1}};
  court.life.setGame(game);court.life.update(.08);
  assert.notDeepEqual(Array.from(data),before);
  assert.deepEqual(Array.from(data.slice(0,3)),before.slice(0,3));
  for(let i=0;i<13;i++)court.life.update(.15);
  assert.deepEqual(Array.from(data),before);
  for(let t=0;t<1.6;t+=.02){const p=courtNetMotion(t);assert.ok(Math.abs(p.x)<=.15&&Math.abs(p.pull)<=.13);}
});
