import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { buildAirport } from '../src/world/game/airport.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';
import { findStreetDrop, findStreetRide, passengerContact } from '../src/world/game/street-passenger.js';

const config=vehicleConfig('family-sedan');
const doors=Object.fromEntries(config.seats.filter(x=>x.door).map(x=>[x.door,true]));
const settings={mobile:true,dynamicLights:0,propDensity:0};
const point=(x,z,heading=0,speed=0)=>({x,z,heading,speed});
const contacts=(scene)=>scene.npcs.map(data=>({data,mesh:{position:data.position}}));
function fresh(){
  return createCareerSave({profile:createPlayerProfile({avatar:defaultAvatarConfig({name:'Jordan'}),backgroundId:'graft',careerId:'producer',now:10}).profile,now:20}).save;
}

test('real Chester driveway pickup rejects fast, lane-blocked, occupied, and doorless cars',()=>{
  const world=buildConnectedChester({settings,streetFrame:true});
  const args={scene:'scene-neighborhood', contacts:contacts(world),config,doors,solids:world.colliders,chester:{homeOffset:-17,streetOffset:0}};
  const plan=findStreetRide({...args,car:point(-54,4.9)});
  assert.equal(plan.npc.data.id,'rowan-parent');
  assert.equal(plan.seat.door,'front-right');
  assert.equal(plan.path.at(-1).x,plan.door.x);
  assert.equal(findStreetRide({...args,car:point(-54,4.9,0,.9)}),null);
  assert.equal(findStreetRide({...args,car:point(-54,9.55,Math.PI/2)}),null);
  assert.equal(findStreetRide({...args,car:point(-54,4.9),occupied:config.seats.map(seat=>seat.id)}),null);
  assert.equal(findStreetRide({...args,car:point(-54,4.9),doors:{}}),null);
  assert.equal(findStreetRide({...args,car:point(-48.4,4.35)}),null,'cannot offer through the hood');
  assert.equal(findStreetRide({...args,car:point(-54,4.9),solids:[...world.colliders,{minX:-53,minZ:3,maxX:-52,maxZ:8,maxY:2}]}),null);
  assert.ok(findStreetDrop({ride:plan,scene:'scene-neighborhood',car:point(15.4,32.6),config,solids:world.colliders}));
  assert.equal(findStreetDrop({ride:plan,scene:'scene-neighborhood',car:point(15.4,32.6,Math.PI/2),config,solids:world.colliders}),null,
    'wrong side of car does not unload into park traffic / another car');
  assert.equal(findStreetDrop({ride:plan,scene:'scene-neighborhood',car:point(-54,4.9),config,solids:world.colliders}),null);
});

test('Denise and Ray use their existing authored porch routes in either Chester coordinate frame',()=>{
  for (const streetFrame of [false,true]){
    const world=buildConnectedChester({settings,streetFrame});
    const base={scene:streetFrame?'scene-neighborhood':'scene-family-home',config,doors,solids:world.colliders,chester:{
      homeOffset:streetFrame?-17:0,streetOffset:streetFrame?0:17,
    },car:point(-5.6,streetFrame?-7.4:9.6,Math.PI/2)};
    for(const id of ['denise-stackhouse','ray-stackhouse']){
      const plan=findStreetRide({...base,contacts:contacts(world).filter(x=>x.data.id===id)});
      assert.equal(plan?.npc.data.id,id);
      assert.ok(plan.path.length>3,'uses a real front doorway instead of a line through walls');
      assert.ok(plan.path.some(p=>Math.abs(p.x)<.2&&Math.abs(p.z-(streetFrame?-8.38:8.62))<.01));
    }
  }
});

test('Tariq is only the genuine airport actor, not a fictitious outdoor Maya or Dante duplicate',()=>{
  const dom=installDom();
  try {
    const airport=buildAirport({settings});
    const plan=findStreetRide({scene:'scene-airport',contacts:contacts(airport),config,doors,solids:airport.colliders,car:point(4,-26.5,Math.PI)});
    assert.equal(plan?.npc.data.id,'tariq-vaughn');
    assert.ok(findStreetDrop({ride:plan,scene:'scene-airport',car:point(4,-26.5,Math.PI),config,solids:airport.colliders}));
    assert.equal(passengerContact('maya-osei','scene-neighborhood'),null);
    assert.equal(passengerContact('relay','scene-neighborhood'),null);
  }finally{dom.restore();}
});

test('real gameplay interact uses the door, a reserved seat and belt then parks and walks off',()=>{
  const dom=installDom(),h=createHeadlessSession({dom,save:fresh()});
  const {session,hud,prompts}=h;
  const tick=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
  const act=()=>{hud.touchState.interact=true;tick();hud.touchState.interact=false;tick();};
  try{
    session.enterScene('scene-neighborhood');
    if(session.debugVehicle().id!=='family-sedan')session.setActiveVehicle('family-sedan');
    session.getInVehicle('driver');
    tick(70);
    session.debugDrive(point(-54,4.9));
    tick();
    assert.match(prompts.at(-1),/invite Ms. Rowan/);
    act();
    assert.equal(session.debugStreetPassenger()?.phase,'approach');
    assert.equal(session.tryInviteRide(),false,'same passenger cannot reserve twice');
    const phases=new Set();let opened=false;
    for(let i=0;i<600&&session.debugStreetPassenger()?.phase!=='riding';i++){
      tick();
      const sample=session.debugStreetPassenger();
      phases.add(sample?.phase);
      opened||=sample?.doorOpen>.55;
    }
    const ride=session.debugStreetPassenger();
    assert.deepEqual(new Set(['approach','door','enter','belt','riding']),phases);
    assert.ok(opened);
    assert.equal(ride?.belted,true);
    assert.equal(ride?.beltVisible,true);
    assert.equal(ride?.seat,'passenger');
    assert.equal(session.tryInviteRide(),false,'cannot get out in an arbitrary lane');
    assert.equal(session.setActiveVehicle('cargo-van').error,'passenger-on-board');
    // Force neither story completion nor actor pose; stage the two parking
    // checkpoints only. Door, step out and walk use the normal session tick.
    session.debugDrive(point(15.4,32.6));
    tick();
    assert.match(prompts.at(-1),/let Ms. Rowan out/);
    act();
    assert.equal(session.debugStreetPassenger()?.phase,'unbelt');
    const leaving=new Set();
    for(let i=0;i<500&&session.debugStreetPassenger()?.phase!=='dropped';i++){
      tick();leaving.add(session.debugStreetPassenger()?.phase);
    }
    assert.deepEqual(new Set(['unbelt','exit-door','exit','walk-off','dropped']),leaving);
    assert.equal(session.debugStreetPassenger()?.belted,false);
    assert.ok(Math.abs(session.debugStreetPassenger().body[0]-19.3)<.10);
    assert.equal(session.debugPose().mode,'vehicle');
  }finally{session.destroy();dom.restore();}
});

test('normal accelerator handoffs carry the same occupant and belt, and safe park auto-drops',()=>{
  const dom=installDom(),save=fresh();
  save.world.entry.starterGaragePending=false;
  const h=createHeadlessSession({dom,save});
  const {session,hud}=h;
  const tick=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
  const driveUntil=(scene)=>{for(let i=0;i<330&&session.debugPose().scene!==scene;i++)tick();assert.equal(session.debugPose().scene,scene);};
  try{
    session.enterScene('scene-neighborhood');
    if(session.debugVehicle().id!=='family-sedan')session.setActiveVehicle('family-sedan');
    session.getInVehicle('driver');
    tick(75);
    session.debugDrive(point(-54,4.9));
    assert.ok(session.pressRideHorn());
    for(let i=0;i<600&&session.debugStreetPassenger()?.phase!=='riding';i++)tick();
    const start=session.debugStreetPassenger();
    assert.equal(start.phase,'riding');
    session.setJourney('chester');
    session.debugDrive(point(TOWN_EXIT.triggerX-12,TOWN_EXIT.from.z,Math.PI/2));
    hud.touchState.y=-1;driveUntil('scene-corridor');hud.touchState.y=0;
    const outbound=session.debugStreetPassenger();
    assert.equal(outbound.id,start.id);
    assert.equal(outbound.belted,true);
    assert.equal(outbound.seat,start.seat);
    assert.equal(outbound.phase,'riding');
    session.navigateTo('journey:chester');
    session.debugDrive(point(0,18,Math.PI));
    hud.touchState.y=-1;driveUntil('scene-neighborhood');hud.touchState.y=0;
    assert.equal(session.debugStreetPassenger()?.id,start.id);
    assert.equal(session.debugStreetPassenger()?.beltVisible,true);
    session.debugDrive(point(15.4,32.6));
    tick(36);
    assert.equal(session.debugStreetPassenger()?.phase,'riding','parking dwell is not instantaneous');
    hud.paused=true;tick(80);hud.paused=false;tick(20);
    assert.equal(session.debugStreetPassenger()?.phase,'riding','parking dwell resets around a modal');
    for(let i=0;i<700&&session.debugStreetPassenger()?.phase!=='dropped';i++)tick();
    assert.equal(session.debugStreetPassenger()?.phase,'dropped','parked rider unbuckles and leaves without another button');
  }finally{session.destroy();dom.restore();}
});
