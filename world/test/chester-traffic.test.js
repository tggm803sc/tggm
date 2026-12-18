import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { CHESTER_SIGNAL, chesterSignalPhase, createChesterTrafficState, advanceChesterTraffic, buildChesterTraffic } from '../src/world/game/chester-traffic.js';
import { resolveVehicleFootprint, stepVehicle, createVehicleState } from '../src/world/driving.js';
import { BUS_STOP, CHESTER_BLOCK, TOWN_EXIT } from '../src/world/life/neighborhood.js';
import { installDom } from './fixtures/headless-dom.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';

test('moving Chester traffic stops before a parked or angled car and resumes when clear', () => {
  const actors = createChesterTrafficState();
  const bus = actors.find(actor => actor.kind === 'bus');
  const vehicle = { x: 24, z: bus.z - 0.1, heading: Math.PI / 4, halfLength: 2.45, halfWidth: 1.15 };
  for (let i = 0; i < 180; i += 1) advanceChesterTraffic(actors, 0.1, { vehicle });
  const farEnd = vehicle.x + Math.SQRT1_2 * (vehicle.halfLength + vehicle.halfWidth);
  assert.equal(bus.speed, 0);
  assert.equal(bus.reason, 'player-car');
  assert.ok(bus.x - bus.halfLength >= farEnd + 0.44);
  const stopped = bus.x;
  for (let i = 0; i < 11; i += 1) advanceChesterTraffic(actors, 0.1);
  assert.ok(bus.x < stopped - 1, 'bus does not stay locked to an abandoned blocker');
});

test('foot crossing stops the westbound bus; without a blocker it physically dwells at Main & 7th', () => {
  const actors = createChesterTrafficState();
  const bus = actors.find(actor => actor.kind === 'bus');
  const player = { x: 26, z: bus.z };
  for (let i = 0; i < 140; i += 1) advanceChesterTraffic(actors, 0.10, { player });
  assert.equal(bus.reason, 'player-foot');
  assert.ok(bus.x - bus.halfLength >= player.x + 0.42 + 0.44);
  let dwell = 0;
  for (let i = 0; i < 145; i += 1) {
    advanceChesterTraffic(actors, 0.10);
    if (Math.abs(bus.x - BUS_STOP.x) < 0.07 && bus.speed < 0.25) dwell += 0.10;
  }
  assert.ok(dwell >= 4.3, 'a visible dwell rather than a pass-through: '+dwell);
  assert.ok(bus.served && bus.x < BUS_STOP.x - 10);
});

test('the same moving meshes expose solid body volumes to the player solver, including a longer coach', () => {
  const root = new Group();
  const traffic = buildChesterTraffic(root);
  const bus = traffic.snapshot().find(actor => actor.kind === 'bus');
  const busBox = traffic.obstacleBoxes().find(box => box.tag === bus.id);
  assert.ok(busBox.maxX - busBox.minX > 8.5);
  const mesh = root.getObjectByName(bus.id);
  assert.equal(mesh.position.x, bus.x, 'there is no one-frame stack of boxes at world origin');
  const sign = mesh.children.find(child => child.material.userData?.tggSign?.text === '77X CHARLOTTE');
  assert.ok(sign && sign.position.z > 4.45, 'route lettering is visible in front of the nose, not buried inside the body');
  assert.ok(mesh.children.length <= 9, 'merged bus body, glazing, route sign, wheels and lights');
  let drive = createVehicleState({ x: bus.x - 12, z: bus.z, heading: Math.PI / 2 });
  let maxImpact = 0;
  for (let i = 0; i < 360; i += 1) {
    drive = resolveVehicleFootprint(stepVehicle(drive, { throttle: 1 }), traffic.obstacleBoxes());
    maxImpact = Math.max(maxImpact, drive.impact);
  }
  assert.ok(drive.x + 1.3 + 1.15 <= busBox.minX + 0.01);
  assert.ok(maxImpact > 2, 'driver accumulates real bumper impact instead of crossing the mesh');
  traffic.update(0.1, { vehicle: { x: drive.x, z: drive.z, heading: drive.heading } });
  assert.equal(mesh.position.x, traffic.snapshot().find(actor => actor.id === bus.id).x);
});

test('in the actual Chester session a moving player vehicle and the approaching 77X stay separated', async () => {
  const {createHeadlessSession}=await import('./fixtures/world-session.js');
  const dom = installDom();
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name:'Traffic QA' }), backgroundId:'graft', careerId:'producer', now:10,
  }).profile;
  const save = createCareerSave({ profile, now:20 }).save;
  delete save.world.entry.starterGaragePending; // legacy on-street fixture
  const { session } = createHeadlessSession({ dom, save });
  session.start('family-home');
  session.enterScene('scene-neighborhood');
  session.debugEnterVehicle('driver');
  session.debugDrive({ x: 22, z: 14.35, speed: 14, heading: Math.PI / 2 });
  const collision = vehicleConfig(session.debugState.vehicle).collision;
  const nose = (collision.halfLength ?? 1.3) + (collision.halfWidth ?? collision.radius);
  const start = session.debugDriveState();
  let closest = Infinity;
  for (let i = 0; i < 180; i++) {
    session.debugTick(1 / 60);
    const body = session.debugDriveState();
    const bus = session.debugState.vehicles.find(actor => actor.id === 'chester-77x');
    const separation = bus.x - 4.45 - body.x - nose;
    closest = Math.min(closest, separation);
  }
  const car = session.debugDriveState();
  assert.equal(session.sceneName,'neighborhood');
  assert.ok(car.x > start.x + 2, 'car actually moved through the controller before contact');
  assert.ok(Math.abs(car.speed) < 0.6, 'head-on approach stopped the player body');
  assert.ok(closest > -0.05 && closest < 0.45, 'bumpers met without clipping: '+closest);
});

test('both lanes brake for Jordan across the center line, but the free lane continues', () => {
  const actors = createChesterTrafficState().slice(0,2);
  const [east,west] = actors;
  Object.assign(east,{x:-8,speed:11});Object.assign(west,{x:8,speed:11});
  const vehicle={x:0,z:12,heading:0,halfLength:2.55,halfWidth:1.09};
  for(let i=0;i<70;i++) advanceChesterTraffic(actors,.1,{vehicle});
  assert.equal(east.reason,'player-car');assert.ok(east.braking);
  assert.equal(west.reason,'player-car');assert.ok(west.braking);
  assert.ok(east.x+east.halfLength<=vehicle.x-vehicle.halfWidth-.44);
  assert.ok(west.x-west.halfLength>=vehicle.x+vehicle.halfWidth+.44);
  const prior=west.x;
  for(let i=0;i<12;i++) advanceChesterTraffic(actors,.1,{vehicle:{...vehicle,z:east.z,heading:Math.PI/2}});
  assert.ok(west.x<prior-1,'the free opposing lane passes instead of stalling with the eastbound queue');
  assert.equal(east.speed,0);
});

test('a swept crossing and a blocked respawn never place an NPC through Jordan', () => {
  const [actor]=createChesterTrafficState();
  const start=CHESTER_BLOCK.west-10;
  actor.x=TOWN_EXIT.to.x+12.1;
  advanceChesterTraffic([actor],.1,{vehicle:{x:start-2.5,z:actor.z,heading:Math.PI/2,halfLength:2.3,halfWidth:1}});
  assert.equal(actor.reason,'spawn-wait');
  assert.ok(actor.x>TOWN_EXIT.to.x);
  advanceChesterTraffic([actor],.1);
  assert.equal(actor.x,start);
  actor.x=-5.4;actor.speed=12;
  advanceChesterTraffic([actor],.1,{
    vehicle:{x:0,z:actor.z+3,heading:Math.PI/2,halfWidth:.96,halfLength:2.1},
    previousVehicle:{x:0,z:actor.z-1.9,heading:Math.PI/2,halfWidth:.96,halfLength:2.1},
  });
  assert.equal(actor.reason,'player-car','previous crossing footprint still matters for this frame');
  assert.ok(actor.x+actor.halfLength<=-2.1-.44);
});

test('School Road has all-red clearance and a real north-to-west signal-controlled turn', () => {
  assert.deepEqual(chesterSignalPhase(15.6),{main:'red',side:'red'});
  assert.deepEqual(chesterSignalPhase(18.6),{main:'red',side:'green'});
  assert.deepEqual(chesterSignalPhase(23.6),{main:'red',side:'red'});
  const actors=createChesterTrafficState();
  const car=actors.find(a=>a.kind==='pickup');
  const through=actors.find(a=>a.kind==='estate');
  Object.assign(through,{x:CHESTER_SIGNAL.x-16,speed:9});
  const signalState={main:'red',side:'green'};
  for(let i=0;i<45;i++) advanceChesterTraffic([through],.1,{signalState});
  assert.equal(through.reason,'signal');
  assert.ok(through.x+through.halfLength<=CHESTER_SIGNAL.x-CHESTER_SIGNAL.halfWidth-1.89);
  car.z=24;car.speed=2;
  const player={x:CHESTER_SIGNAL.x-1,z:17.4};
  for(let i=0;i<40;i++) advanceChesterTraffic([car],.1,{signalState,player});
  assert.equal(car.phase,'approach');assert.equal(car.indicator,'right');
  assert.equal(car.reason,'intersection-yield','Jordan in the actual conflict box takes priority on green');
  const poses=[];
  const turning=[car];
  for(let i=0;i<100;i++){
    advanceChesterTraffic(turning,.1,{signalState});
    poses.push([car.x,car.z,car.heading,car.phase]);
    if(car.phase==='main')break;
  }
  assert.ok(poses.some(([x,z,heading,phase])=>phase==='turn'&&x<CHESTER_SIGNAL.x&&z>14.35&&heading>Math.PI+0.5));
  assert.equal(car.phase,'main');assert.equal(car.z,14.35);assert.equal(car.heading,-Math.PI/2);
  assert.ok(car.x<CHESTER_SIGNAL.x-5&&car.indicator===null);
  const slowClearance=poses.find(([, , ,phase])=>phase==='turn');
  Object.assign(car,{x:slowClearance[0],z:slowClearance[1],heading:slowClearance[2],phase:'turn',progress:0,speed:0});
  Object.assign(through,{x:CHESTER_SIGNAL.x-12,speed:7});
  advanceChesterTraffic([through,car],.1,{signalState:{main:'green',side:'red'}});
  assert.equal(through.reason,'signal','the light holds through traffic until a slow turn physically finishes');
});

test('night headlights, red stop/brake lenses, and a low-rate scoped horn run from real traffic state', () => {
  const root=new Group(),traffic=buildChesterTraffic(root);
  const target=root.getObjectByName('chester-eastbound-estate');
  const beam=target.getObjectByName('chester-headlight-road-pool');
  const signal=root.getObjectByName(CHESTER_SIGNAL.id);
  const calls=[];
  const vehicle={x:42,z:9.55,heading:Math.PI/2,halfLength:2.35,halfWidth:1.04};
  traffic.update(.1,{night:true,vehicle,horn:true,onHorn:e=>calls.push(e)});
  assert.equal(calls.length,1);assert.equal(calls[0].kind,'answer');assert.equal(calls[0].id,target.name);
  assert.ok(beam.visible&&target.userData.chesterFleetLampState.night);
  assert.equal(beam.material.depthWrite,false);
  for(let i=0;i<43;i++) traffic.update(.1,{night:true,vehicle,horn:true,onHorn:e=>calls.push(e)});
  assert.equal(calls.length,1,'holding the horn does not repeat calls');
  assert.ok(target.userData.chesterFleetLampState.brake);
  traffic.update(.1,{night:false,vehicle,signalState:{main:'red',side:'green'}});
  assert.ok(!beam.visible&&!target.userData.chesterFleetLampState.night);
  assert.equal(signal.getObjectByName('chester-main-signal-red').material.color.getHexString(),'ff453c');
  assert.equal(signal.getObjectByName('chester-side-signal-green').material.color.getHexString(),'35ed6a');
  assert.equal(traffic.snapshot().find(a=>a.id===target.name).hornCount,1);
});

test('an NPC gives one brief courtesy horn after a sustained player blockage, not for a pedestrian', () => {
  const [actor]=createChesterTrafficState();
  const actors=[actor],calls=[];
  const vehicle={x:42,z:actor.z,heading:Math.PI/2,halfLength:2.35,halfWidth:1.04};
  for(let i=0;i<100;i++)advanceChesterTraffic(actors,.1,{vehicle,onHorn:e=>calls.push(e)});
  assert.deepEqual(calls.map(c=>c.kind),['blocked']);
  Object.assign(actor,{x:33,speed:9,blockedSeconds:0,nextHorn:0});
  for(let i=0;i<200;i++)advanceChesterTraffic(actors,.1,{player:{x:42,z:actor.z},onHorn:e=>calls.push(e)});
  assert.deepEqual(calls.map(c=>c.kind),['blocked'],'pedestrians get an unhurried yield, not a beep');
});


test('a bus clears its tail when the returning family car is wholly behind it',()=>{
  const actors=createChesterTrafficState();
  const bus=actors.find(actor=>actor.kind==='bus');
  bus.x=10.25;bus.served=true;bus.speed=0;
  const car={x:12.2,z:bus.z-3.60,heading:Math.PI,halfLength:2.55,halfWidth:1.1};
  for(let i=0;i<30;i++)advanceChesterTraffic(actors,.1,{vehicle:car});
  assert.ok(bus.x<7,'the bus moves away from the car rather than freezing across the driveway');
});

test('eastbound traffic clears a starter sedan waiting at the Main Street lane edge', () => {
  const [traffic] = createChesterTrafficState();
  const collision = vehicleConfig('family-sedan').collision;
  const halfLength = collision.halfLength + collision.halfWidth;
  const nearEdge = traffic.z - traffic.halfWidth;
  // Same geometry and pose as the keyboard beta stall (home z 23.17).
  const sedan = {x:12.2,z:nearEdge-halfLength,heading:0,
    halfWidth:collision.halfWidth,halfLength};
  traffic.x=sedan.x;
  traffic.speed=0;
  for(let i=0;i<38;i++){
    advanceChesterTraffic([traffic],.05,{vehicle:sedan,signalState:{main:'green',side:'red'}});
  }
  assert.ok(traffic.x-traffic.halfLength>sedan.x+sedan.halfWidth,
    'a car already alongside pulls clear rather than pinning the sedan at the curb');
  // Real overlap still stops traffic; the departure route gets no ghost lane.
  traffic.x=sedan.x-1;traffic.speed=0;
  const intruding = {...sedan,z:sedan.z+.20};
  advanceChesterTraffic([traffic],.05,{vehicle:intruding,signalState:{main:'green',side:'red'}});
  assert.equal(traffic.reason,'player-car');
  assert.equal(traffic.speed,0);
});
