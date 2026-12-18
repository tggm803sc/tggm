import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { buildAirport } from '../src/world/game/airport.js';
import { buildDistrict } from '../src/world/game/city.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';
import { ACT2_CYPHER_SPOTS } from '../src/act2-radio-state.js';
import { MIDNIGHT_RIVALS } from '../src/world/act2-rival-race.js';
import { characterById } from '../src/world/data/cast.js';
import { findStreetDrop, findStreetRide, passengerContact, passengerRadioNod, scheduledStreetRideRoster } from '../src/world/game/street-passenger.js';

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

test('Tariq is the genuine airport actor and uses the existing Studio 808 loading bay',()=>{
  const dom=installDom();
  try {
    const airport=buildAirport({settings});
    const plan=findStreetRide({scene:'scene-airport',contacts:contacts(airport),config,doors,solids:airport.colliders,car:point(4,-26.5,Math.PI)});
    assert.equal(plan?.npc.data.id,'tariq-vaughn');
    assert.equal(plan.contact.destination.label,'Studio 808 loading bay');
    assert.equal(findStreetDrop({ride:plan,scene:'scene-airport',car:point(4,-26.5,Math.PI),config,solids:airport.colliders}),null);
    assert.ok(findStreetDrop({ride:plan,scene:'scene-airport',car:point(101.9,90),config,solids:airport.colliders}));
    assert.equal(passengerContact('maya-osei','scene-neighborhood'),null);
    assert.equal(passengerContact('relay','scene-neighborhood'),null);
  }finally{dom.restore();}
});

test('the marked Diner curb bay links Denise and off-shift Cass to genuine world destinations',()=>{
  const dom=installDom();
  try{
    const city=buildDistrict({settings,quality:'android'});
    const home=buildConnectedChester({settings});
    const frame={homeOffset:0,streetOffset:17};
    const pickup={scene:'scene-district',contacts:contacts(city),config,doors,solids:city.colliders,car:point(-124,57.16,Math.PI/2)};
    const cass=findStreetRide({...pickup,hour:23.5});
    assert.equal(cass?.npc.data.id,'cass-rowan');
    assert.ok(city.root.getObjectByName('meridian-diner-street-passenger-parking-bay'));
    assert.equal(findStreetRide({...pickup,hour:12}),null,'the line cook stays at work until off shift');
    assert.equal(findStreetRide({...pickup,car:point(-124,60,Math.PI/2),hour:23.5}),null,'not from the live lane');
    assert.ok(findStreetDrop({ride:cass,scene:'scene-family-home',car:point(-5.6,9.6,Math.PI/2),config,solids:home.colliders,chester:frame}));
    const denise=findStreetRide({scene:'scene-family-home',contacts:contacts(home).filter(p=>p.data.id==='denise-stackhouse'),
      config,doors,solids:home.colliders,car:point(-5.6,9.6,Math.PI/2),chester:frame});
    assert.equal(denise?.contact.destination.label,'Meridian Diner · curb bay');
    assert.ok(findStreetDrop({ride:denise,scene:'scene-district',car:pickup.car,config,solids:city.colliders}));
    assert.equal(findStreetDrop({ride:denise,scene:'scene-district',car:point(-124,60,Math.PI/2),config,solids:city.colliders}),null);
  }finally{dom.restore();}
});

test('Mr. Marsh leaves the car in the park lot and walks to the existing Chester Cypher marker',()=>{
  const world=buildConnectedChester({settings,streetFrame:true});
  const args={scene:'scene-neighborhood',contacts:contacts(world),config,doors,solids:world.colliders,chester:{homeOffset:-17,streetOffset:0}};
  const marsh=findStreetRide({...args,car:point(-138.5,4.9)});
  assert.equal(marsh?.npc.data.id,'marsh-man');
  const park=findStreetDrop({...args,ride:marsh,car:point(54,42)});
  const cypher=ACT2_CYPHER_SPOTS.find(spot=>spot.id==='chester');
  assert.ok(park?.path?.length>=3,'use the verified route around the court rather than a straight wall crossing');
  assert.ok(Math.hypot(park.path.at(-1).x-cypher.x,park.path.at(-1).z-cypher.z)<cypher.radius);
});

test('Maya and Relay visit the same safe Diner bay in unique free-roam hours and have real routes',()=>{
  const dom=installDom();
  try {
    const city=buildDistrict({settings,quality:'android'});
    const airport=buildAirport({settings});
    const chester=buildConnectedChester({settings,streetFrame:true});
    const opts={scene:'scene-district',hasDiner:true};
    const active=h=>scheduledStreetRideRoster({...opts,hour:h});
    const maya=active(15.5)[0],dante=active(20.5)[0];
    const relay=MIDNIGHT_RIVALS.find(rival=>rival.id==='relay');
    assert.equal(characterById(maya.id)?.name,maya.label);
    assert.equal(dante.id,relay.id);
    assert.equal(dante.streetCast.name,relay.name);
    assert.equal(dante.streetCast.look.accentColor,relay.paint);
    assert.equal(dante.rideLook.facialHair,'goatee');
    for(const quiet of [6,14.99,17,19.99,22,23.2])assert.deepEqual(active(quiet),[]);
    assert.deepEqual(scheduledStreetRideRoster({...opts,enabled:false,hour:15.5}),[]);
    assert.deepEqual(scheduledStreetRideRoster({...opts,hasDiner:false,hour:20.5}),[]);
    const potential=[...contacts(city),...contacts({npcs:[maya,dante]})];
    const pickup={scene:'scene-district',contacts:potential,config,doors,solids:city.colliders,car:point(-124,57.16,Math.PI/2)};
    const first=findStreetRide({...pickup,hour:15.5}), second=findStreetRide({...pickup,hour:20.5});
    assert.equal(first?.npc.data.id,'maya-osei');
    assert.equal(second?.npc.data.id,'relay');
    assert.equal(findStreetRide({...pickup,hour:23.5})?.npc.data.id,'cass-rowan');
    assert.equal(findStreetRide({...pickup,hour:20.5,car:point(-124,59.8,Math.PI/2)}),null);
    assert.equal(findStreetRide({...pickup,hour:15.5,car:point(-124,57.16,Math.PI/2,1)}),null);
    assert.ok(findStreetDrop({ride:first,scene:'scene-airport',car:point(101.9,90),config,solids:airport.colliders}));
    const show=findStreetDrop({ride:second,scene:'scene-neighborhood',car:point(54,42),config,solids:chester.colliders,
      chester:{homeOffset:-17,streetOffset:0}});
    assert.ok(show&&show.path.length>=3&&show.path.at(-1).z===20.8);
  }finally{dom.restore();}
});

test('street Maya and Relay use one native 3D body each and disappear while their race/story owns the scene',()=>{
  const dom=installDom(),h=createHeadlessSession({dom,save:fresh()});
  const {session,engine}=h;
  const tagged=id=>engine.scene.getObjectsByProperty('name','street-rider-'+id);
  const tick=n=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
  try{
    session.enterScene('scene-district');
    session.debugSetHour(15.25);
    const maya=tagged('maya-osei')[0];
    assert.equal(tagged('maya-osei').length,1);
    assert.equal(maya?.userData?.castCharacterId,'maya-osei');
    assert.ok(maya.userData.rig?.headGroup);
    assert.deepEqual(tagged('relay'),[]);
    session.suspendForRace(true);
    assert.deepEqual(tagged('maya-osei'),[]);
    assert.equal(session.tryInviteRide(),false);
    session.suspendForRace(false);
    session.debugSetHour(20.25);
    assert.deepEqual(tagged('maya-osei'),[]);
    const [relay]=tagged('relay');
    assert.equal(tagged('relay').length,1);
    assert.equal(relay?.userData?.castCharacterId,'relay');
    assert.ok(relay.userData.rig?.headGroup);
    if(session.debugVehicle().id!=='family-sedan')session.setActiveVehicle('family-sedan');
    session.getInVehicle();tick(70);
    session.debugDrive(point(-124,57.16,Math.PI/2));
    assert.equal(session.tryInviteRide(),true);
    for(let i=0;i<600&&session.debugStreetPassenger()?.phase!=='riding';i++)tick(1);
    assert.equal(session.debugStreetPassenger()?.id,'relay');
    assert.equal(session.debugStreetPassenger()?.beltVisible,true);
    assert.equal(tagged('relay').length,1,'the street model itself became the rider');
    session.debugSetHour(21.0);
    assert.equal(tagged('relay').length,1,'the live schedule cannot duplicate a riding contact');
    session.enterScene('scene-venue-studio-808');
    session.debugSetHour(15.35);
    assert.deepEqual(tagged('maya-osei'),[],'scheduled diner visitor never duplicates the interior host');
    let hostCount=0;
    engine.scene.traverse(mesh=>{if(mesh.userData.castCharacterId==='maya-osei')hostCount++;});
    assert.equal(hostCount,1,'canonical Maya occupies the existing Studio as before');
  }finally{session.destroy();dom.restore();}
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

test('a car radio pulse moves the passenger head gently, then releases or skips under Reduced Motion',()=>{
  assert.equal(passengerRadioNod(0,0,1/60),0);
  const transient=passengerRadioNod(0,1,1/60);
  assert.ok(transient>.01&&transient<.105);
  assert.ok(passengerRadioNod(transient,0,1/60)<transient);
  assert.equal(passengerRadioNod(transient,1,1/60,true),0);
});
