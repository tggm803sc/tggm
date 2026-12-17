import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILY_DRIVEWAY, crossFamilyDriveway, familyGarageCamera } from '../src/world/game/family-driveway-link.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { installDom } from './fixtures/headless-dom.js';
import { CHESTER_HOUSE_SETBACK } from '../src/world/life/chester-property-layout.js';
const { home, street, x, z, homeZ } = FAMILY_DRIVEWAY;
const trace = (scene,a,b) => crossFamilyDriveway(scene,a,b);

test('driveway crossing uses the physical mouth and preserves heading and signed speed',()=>{
  const arrive={x,z:z-.08,heading:Math.PI,speed:3};
  const leave={x,z:z+.08,heading:Math.PI,speed:-3};
  assert.deepEqual(trace(street,leave,arrive),{scene:home,vehicle:{...arrive,z:arrive.z+CHESTER_HOUSE_SETBACK}});
  const outgoing=trace(home,{...arrive,z:homeZ-.08},{...leave,z:homeZ+.08});
  assert.equal(outgoing.scene,street);
  assert.ok(Math.abs(outgoing.vehicle.z-leave.z)<1e-10);
  assert.equal(trace(street,arrive,arrive),null);
  assert.equal(trace(home,{...arrive,x:-5.6,z:homeZ-.08},{...leave,x:-5.6,z:homeZ+.08}),null);
  assert.equal(trace(street,{...leave,x:x-.7},{...arrive,x:x+.7}),null);
  assert.equal(trace(street,leave,{...arrive,speed:0}),null);
  assert.equal(trace('scene-corridor',leave,arrive),null);
});

test('garage auto camera is mounted in both travel directions and preserves explicit camera picks',()=>{
  const p={x,z:4,speed:2};
  assert.equal(familyGarageCamera(home,'chase',p),'hood');
  assert.equal(familyGarageCamera(home,'chase',{...p,speed:-2}),'rear');
  assert.equal(familyGarageCamera(home,'chase',{...p,speed:0},'rear'),'rear');
  assert.equal(familyGarageCamera(home,'chase',{...p,z:9,speed:-2},'rear'),null);
  assert.equal(familyGarageCamera(home,'cockpit',p),null);
  assert.equal(familyGarageCamera(street,'chase',p),null);
});

test('real session accepts a street-to-bay park, normal exit, reload, and reverse out',()=>{
  const dom=installDom();
  const listeners=new Map();
  dom.window.addEventListener=(name,fn)=>listeners.set(name,[...(listeners.get(name)||[]),fn]);
  dom.window.removeEventListener=(name,fn)=>listeners.set(name,(listeners.get(name)||[]).filter(f=>f!==fn));
  const key=(type,key)=>listeners.get(type)?.forEach(fn=>fn({key,preventDefault(){}}));
  dom.window.__TGG_GEO__=false;
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Garage QA'}),backgroundId:'graft',careerId:'producer'}).profile;
  const save=createCareerSave({profile}).save;
  delete save.world.entry.starterGaragePending; // legacy on-street fixture
  const {session,prompts}=createHeadlessSession({dom,save});
  const ds=()=>session.debugDriveState();
  const until=(condition,limit=420)=>{
    for(let i=0;i<limit;i++) {session.debugTick(1/60);if(condition())return;}
    assert.fail('Did not reach target: '+JSON.stringify({drive:ds(),scene:session.sceneName,prompt:prompts.at(-1),traffic:session.debugState.vehicles,lane:session.debugState.chesterLaneBodies}));
  };
  const hold=k=>key('keydown',k), release=k=>key('keyup',k), press=k=>{hold(k);release(k);};
  try {
    session.start('free-roam');
    session.enterScene(street);
    session.getInVehicle('driver');
    until(()=>ds().canDrive);
    // Fixture start at the marked approach; no state writes during either crossing.
    session.debugDrive({x,z:13.8,heading:Math.PI});
    hold('w');
    until(()=>session.sceneName==='family-home');
    assert.ok(ds().canDrive && ds().speed>0 && Math.abs(ds().x-x)<.04 && ds().z>homeZ-1);
    until(()=>ds().z<4.6);
    release('w'); hold(' ');
    until(()=>Math.abs(ds().speed)<0.04);
    release(' ');
    assert.ok(ds().z>=1.25 && ds().z<=4.65, 'parked in the bay after braking');
    press('e');
    until(()=>ds().mode==='foot');
    const atRest=session.worldPosition();
    assert.equal(atRest?.sceneId,home);
    assert.ok(atRest?.vehicle);
    assert.equal(session.restoreWorldPosition(atRest).restored,true,JSON.stringify(atRest));
    press('e');
    until(()=>ds().canDrive);
    hold('s');
    until(()=>session.sceneName==='neighborhood',1550);
    release('s');
    assert.ok(ds().canDrive && ds().speed<0 && Math.abs(ds().x-x)<.23 && ds().z<12.6);
  } finally {session.destroy();dom.restore();}
});
