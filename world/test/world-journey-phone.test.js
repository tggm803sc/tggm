/**
 * TGG World — the phone's destination pick drives the real session.
 *
 * The phone's Map app calls `session.navigateTo('journey:<id>')`. These tests run
 * that call against a real session on a stub engine: no WebGL, but the scenes,
 * the vehicle, the gates and the guidance are the ones the player drives. The
 * failure this pins is the one the live run found — picking Chester used to
 * fire the southbound gate from 300 m away and teleport the car home.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { FAMILY_RETURN_POINTS, familyGarageFootRoute } from '../src/world/game/family-driveway-link.js';
import { SC9_DECK } from '../src/world/game/corridor-markings.js';
import { SCENE_GATES } from '../src/world/geo/guidance.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();
after(() => dom.restore());

function careerSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Journey QA' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  const save = created.save;
  return {
    ...save,
    world: {
      ...save.world,
      garage: {
        vehicles: [{ id: 'cargo-van', name: 'Meridian Cargo Van', plate: 'TGG 808', condition: 100, fuel: 82 }],
        activeVehicleId: 'cargo-van',
      },
      // These tests stage a mid-trip save, with the starter car already out.
      entry: { ...save.world.entry, vehicleId: 'cargo-van', starterGaragePending: false },
    },
  };
}

/** A session in the corridor, in the driver's seat, past the seat-entry slide. */
function corridorSession({ callbacks = {} } = {}) {
  const harness = createHeadlessSession({ dom, save: careerSave(), callbacks });
  const { session } = harness;
  session.start('free-roam');
  session.enterScene('scene-corridor');
  session.getInVehicle('driver');
  // Seat entry refuses driving input for ~0.9 s; step the clock past it.
  for (let frame = 0; frame < 90; frame += 1) session.debugTick(1 / 60);
  return harness;
}

const place = (session, x, z, heading) => {
  session.debugSetVan(x, z, heading);
  session.debugTick(1 / 60);
};

test('the phone routes to Chester without moving the car', () => {
  const { session } = corridorSession();
  place(session, 7, 300, 0);

  const before = session.guidance();
  assert.equal(before.scene, 'scene-corridor');
  assert.match(before.destination, /Charlotte/);
  assert.ok(before.remaining > 500, `the outbound leg is the long one (${before.remaining} m)`);

  assert.equal(session.navigateTo('journey:chester'), true, 'the phone pick is accepted');

  const after = session.guidance();
  assert.equal(after.scene, 'scene-corridor', 'picking a destination must not load another scene');
  assert.match(after.destination, /Chester/);
  // The next instruction is the nearest thing to do (the Exit 78 ramp); the
  // remaining distance is the gate itself, which is what the phone counts.
  assert.match(after.instruction, /Exit 78 · Chester · SC-9 in \d+ m/);
  assert.ok(Math.abs(after.remaining - 288) <= 2, `the return leg counts down to the gate (${after.remaining} m)`);
  assert.equal(after.route.at(-1).z, 900, 'the phone route is drawn on the corridor it is driving');
  session.destroy();
});

test('the Charlotte gate hands off once, at the gate', () => {
  // The app owns the trip record; the session owns
  // firing it exactly once. This is the same handler main.js installs.
  const arrivals = [];
  let harness;
  harness = corridorSession({
    callbacks: {
      onHomeAction: (id) => {
        arrivals.push(id);
        if (id === 'arrive-charlotte') {
          harness.session.enterCharlotteArrival();
        }
      },
    },
  });
  const { session } = harness;
  place(session, 7, 700, 0);
  assert.equal(session.guidance().scene, 'scene-corridor', 'mid-corridor is not the gate');
  assert.deepEqual(arrivals, []);

  session.debugSetVan(7, 901, 0);
  harness.hud.touchState.y = -1;
  for (let frame = 0; frame < 240 && session.sceneName === 'corridor'; frame += 1) {
    session.debugTick(1 / 60);
  }
  assert.equal(session.guidance().scene, 'scene-apartments', 'the Charlotte gate loads 721 East');
  assert.deepEqual(arrivals, ['arrive-charlotte'], 'the trip is recorded once');
  const driven = session.debugDriveState();
  assert.equal(driven.mode, 'vehicle');
  assert.equal(driven.seat, 'driver');
  assert.equal(driven.canDrive, true);
  assert.ok(Math.abs(driven.x - (-22)) < 0.25 && Math.abs(driven.z - 24) < 0.25);
  assert.ok(Math.abs(driven.heading - Math.PI / 2) < 0.01);
  assert.ok(driven.speed > 0 && driven.speed <= 10, 'the road becomes a low-speed lot without dropping driver state');

  // With the same input the player can physically drive through the west
  // entry and into the lot. This catches decorations blocking the ramp.
  for (let frame = 0; frame < 170 && session.debugDriveState().x < -5; frame += 1) {
    session.debugTick(1 / 60);
  }
  harness.hud.touchState.y = 0;
  assert.ok(session.debugDriveState().x >= -5, 'the west driveway is clear');
  assert.ok(Math.abs(session.debugDriveState().z - 24) < 0.35, 'the car stays in the aisle');
  // The player parked inside the old parking information radius. Leaving
  // the vehicle must still let them get back in using the normal action.
  session.debugSetVan(0, 24, Math.PI / 2);
  assert.equal(session.debugExitVehicle().exited, true);
  for (let frame = 0; frame < 95; frame += 1) session.debugTick(1 / 60);
  assert.match(harness.prompts.at(-1), /get in your car/);
  harness.hud.touchState.interact = true;
  session.debugTick(1 / 60);
  harness.hud.touchState.interact = false;
  for (let frame = 0; frame < 95; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugDriveState().canDrive, true, 'ACT re-enters the parked car');
  assert.equal(session.guidance().scene, 'scene-apartments', 'a repeated crossing does not reload');
  assert.deepEqual(arrivals, ['arrive-charlotte'], 'and does not record a second trip');
  session.destroy();
});

test('the Chester gate starts the local drive home at the Chester end', () => {
  const { session, hud } = corridorSession();
  session.navigateTo('journey:chester');
  place(session, 25, 300, Math.PI);
  assert.equal(session.guidance().scene, 'scene-corridor', 'southbound mid-corridor is not through the gate');
  assert.match(session.guidance().instruction, /Exit 78 · Chester · SC-9 in \d+ m/);
  assert.equal(session.guidance().remaining, 288, 'the trip home is the gate, not the next sign');

  const gateZ = SCENE_GATES['scene-corridor'].inbound.at;
  // Keeping the old southbound-lane x beyond the exit puts the van on the
  // wrong side of the divided road. This pose must NOT trigger the town gate.
  place(session, 25, gateZ - 2, Math.PI);
  const missed = session.guidance();
  assert.equal(missed.scene, 'scene-corridor', 'passing the gate on the wrong carriageway does not transfer');
  assert.match(missed.instruction, /^Missed Exit 78/);
  assert.equal(missed.remaining, null);
  assert.deepEqual(missed.route, [], 'a missed exit cannot draw a shortcut');

  // Stage before the physical gate on the actual SC-9 deck, then drive over
  // the seam on the same held steering/brake-free input the player uses.
  const deckCenterX = (SC9_DECK.minX + SC9_DECK.maxX) / 2;
  place(session, deckCenterX, gateZ + 3, Math.PI);
  assert.equal(session.guidance().scene, 'scene-corridor', 'valid approach has not crossed the gate yet');
  hud.touchState.y = -1;
  for (let frame = 0; frame < 120 && session.sceneName === 'corridor'; frame += 1) {
    session.debugTick(1 / 60);
  }
  hud.touchState.y = 0;
  const arrived = session.guidance();
  assert.equal(arrived.scene, 'scene-neighborhood', 'the return gate loads Main Street');
  assert.match(arrived.destination, /Chester/);
  assert.equal(arrived.arrived, false, 'the town boundary is not the family house');
  assert.match(arrived.instruction, /Family Garage driveway/);
  assert.ok(arrived.remaining > 24);
  assert.deepEqual(arrived.route.at(-1), FAMILY_RETURN_POINTS.mouth);

  // Driving on in Chester does not bounce back into the corridor.
  place(session, 44, 0, -Math.PI / 2);
  assert.equal(session.guidance().scene, 'scene-neighborhood');
  session.destroy();
});

test('Map can route to the home from Chester; route ends inside, not in the garage', () => {
  const { session, hud, toasts, prompts } = corridorSession();
  session.enterScene('scene-neighborhood', { spawn:{x:30,z:14.6,heading:-Math.PI/2} });
  assert.equal(session.navigateTo('journey:chester'), true);
  assert.equal(session.guidance().phase, 'street-foot');
  assert.equal(session.guidance().arrived, false);
  assert.match(toasts.at(-1), /family front door/);

  // Stage just outside the driveway, then let the actual vehicle controls,
  // physical crossing, brake, door animations and walker drive the action.
  session.debugEnterVehicle('driver');
  session.debugSetVan(FAMILY_RETURN_POINTS.mouth.x,13.8,Math.PI);
  const frames=(n)=>{ for(let i=0;i<n;i++) session.debugTick(1/60); };
  frames(100);
  for (let i=0; i<550 && session.debugDriveState().z>3.45; i++) {
    hud.touchState.y=session.debugDriveState().speed<2.45?-1:0;
    frames(1);
  }
  hud.touchState.y=0;
  hud.touchState.brake=true;
  frames(55);
  hud.touchState.brake=false;
  assert.equal(session.sceneName,'family-home');
  assert.equal(session.guidance().phase,'parked',JSON.stringify(session.debugDriveState()));
  assert.equal(session.guidance().arrived,false);
  const parked=session.debugDriveState();
  hud.touchState.interact=true;
  frames(1);
  hud.touchState.interact=false;
  frames(95);
  assert.equal(session.debugPose().mode,'foot');
  assert.equal(session.guidance().phase,'side-door');
  assert.equal(session.guidance().arrived,false);

  // Walk to the authored garage side door, then through it. The steering
  // vector uses the same view-space analog controls as the phone joystick.
  hud.touchState.active=true;
  const walk=(x,z)=> {
    for(let i=0;i<360;i++){
      const p=session.debugPose().player;
      const dx=x-p.x,dz=z-p.z, len=Math.hypot(dx,dz), heading=p.yaw+p.orbitYaw;
      if(len<0.2) break;
      hud.touchState.x=(-dx*Math.cos(heading)+dz*Math.sin(heading))/len*0.57;
      hud.touchState.y=-(dx*Math.sin(heading)+dz*Math.cos(heading))/len*0.57;
      frames(1);
    }
    hud.touchState.x=hud.touchState.y=0;
  };
  walk(10.0,FAMILY_RETURN_POINTS.sideDoor.z);
  walk(7.95,FAMILY_RETURN_POINTS.sideDoor.z);
  hud.touchState.active=false;
  frames(4);
  assert.equal(session.guidance().phase,'inside',JSON.stringify(session.debugPose()));
  assert.equal(session.guidance().arrived,true);
  assert.match(toasts.at(-1), /Welcome home/);
  assert.doesNotMatch(prompts.at(-1)||'', /get in your car/, 'kitchen wall blocks the garage-side car prompt');
  assert.equal(session.debugDriveState().mode,'foot');
  assert.equal(session.debugDriveState().x,parked.x,'parked vehicle is retained');
  assert.equal(session.debugDriveState().z,parked.z,'parked vehicle is retained');
  frames(30);
  assert.equal(toasts.filter(line=>/Welcome home/.test(line)).length,1);
  session.destroy();
});

test('a different destination you are standing in is not rerouted', () => {
  const { session, toasts } = corridorSession();
  session.enterScene('scene-apartments');
  assert.equal(session.navigateTo('journey:charlotte'), true);
  assert.match(toasts.at(-1), /already at Charlotte/);
  session.destroy();
});

test('normal steering drives from the physical I-77 handoff through Chester into the bay with local traffic', () => {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({name:'Chester Steering QA'}),backgroundId:'graft',careerId:'producer',now:10,
  }).profile;
  const {session,hud} = createHeadlessSession({dom,save:createCareerSave({profile,now:20}).save});
  session.start('family-home');
  session.enterScene('scene-corridor');
  session.debugEnterVehicle('driver');
  const step=(n=1)=>{for(let frame=0;frame<n;frame++) session.debugTick(1/60);};
  step(100);
  session.navigateTo('journey:chester');
  // Start just before the handoff, not at the driveway. All following
  // displacement is from ordinary throttle, brake and steering.
  session.debugDrive({x:0,z:12.2,heading:Math.PI,speed:5.5});
  for(let frame=0;frame<10 && session.sceneName==='corridor';frame++) step();
  assert.equal(session.sceneName,'neighborhood');
  assert.ok(session.debugDriveState().x>40);
  assert.equal(session.guidance().arrived,false);
  hud.touchState.brake=true;
  step(180); // Let the new westbound coach pass before crossing into its lane.
  hud.touchState.brake=false;
  const start=session.debugDriveState();
  const {mouth,turn,bay} = FAMILY_RETURN_POINTS;
  const radius=turn.x-mouth.x;
  const centerZ=turn.z-radius;
  const path=[[start.x,start.z],[38,12.1],[31,14.8],[24,turn.z],[turn.x,turn.z]];
  for(let i=1;i<=12;i++){
    const theta=i*Math.PI/24;
    path.push([turn.x-radius*Math.sin(theta),centerZ+radius*Math.cos(theta)]);
  }
  path.push([bay.x,7],[bay.x,3.7]);
  let segment=0;
  let handoff=false;
  for(let frame=0;frame<1600;frame++){
    const car=session.debugDriveState();
    if(session.sceneName==='family-home'){
      handoff=true;
      if(car.z<3.85 && Math.abs(car.x-bay.x)<0.6) break;
    }
    const [x,z]=path[segment+1], [prevX,prevZ]=path[segment];
    const dx=x-car.x,dz=z-car.z;
    if(segment<path.length-2 && (Math.hypot(dx,dz)<(segment<3?1.5:0.43) || dx*(x-prevX)+dz*(z-prevZ)<0)){
      segment++;
      continue;
    }
    const error=Math.atan2(dx,dz)-car.heading;
    hud.touchState.x=-Math.max(-1,Math.min(1,Math.atan2(Math.sin(error),Math.cos(error))*3));
    hud.touchState.y=car.speed<(segment<4?4.2:2.35)?-1:0;
    step();
  }
  hud.touchState.x=hud.touchState.y=0;
  hud.touchState.brake=true;
  step(55);
  assert.ok(handoff,'Main Street turn should physically load the family property');
  assert.equal(session.guidance().phase,'parked',JSON.stringify(session.debugDriveState()));
  assert.ok(session.debugDriveState().canDrive,'the same driver remains seated after the handoff');
  session.destroy();
});

test('players taking either side of a parked car are routed around its solid footprint', () => {
  const door=FAMILY_RETURN_POINTS.sideDoor;
  const common={x:12.2,heading:Math.PI,radius:1.03,halfLength:1.26};
  assert.deepEqual(familyGarageFootRoute({x:10.2,z:2.2},{...common,z:2.2}),[door]);
  const rear=familyGarageFootRoute({x:13.6,z:2},{...common,z:2});
  assert.equal(rear.length,3);
  assert.ok(rear[0].z>4.8 && rear[0].z<=5.0);
  assert.equal(rear[0].z,rear[1].z);
  assert.ok(rear[0].x>common.x && rear[1].x<common.x);
  const front=familyGarageFootRoute({x:13.6,z:2.8},{...common,z:2.8});
  assert.ok(front[0].z<0 && front[0].z>=-1.1);
  assert.equal(front.at(-1),door);
});
