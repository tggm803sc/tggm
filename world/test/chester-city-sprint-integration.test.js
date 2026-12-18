import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createCareerSave } from '../src/world/save.js';
import {defaultAvatarConfig} from '../src/world/avatar-config.js';
import { CHESTER_PARK_GATE } from '../src/world/game/chester-saluda-park-link.js';
import { CHESTER_STATE_PARK_SPAWN } from '../src/world/game/chester-state-park.js';
import { sc9PointAt } from '../src/world/life/chester-sc9-route.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { playChesterHaircut } from '../src/world/game/chester-haircut.js';

const tick=(session,n=10)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
const blueprint=JSON.parse(readFileSync(new URL('../src/world/data/chester-sc-blueprint.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
const saveFor=()=>createCareerSave({profile:{id:'chester-city-qa',name:'Jordan',cash:500,careerId:'producer',avatar:defaultAvatarConfig({name:'Jordan'})}}).save;

test('the blueprint retains its five corridors and the playable park approach returns to the same legal checkpoint',()=>{
  assert.equal(blueprint.corridors.length,5);
  assert.ok(blueprint.landmarks.some(row=>row.id==='chester-state-park'));
  const dom=installDom();
  const {session,engine,prompts}=createHeadlessSession({dom,save:saveFor(),displayProfile:'mobile-low'});
  engine.settings.mobile=true;
  try{
    session.enterScene('scene-neighborhood',{spawn:CHESTER_PARK_GATE});
    tick(session);
    assert.equal(session.debugPointBlocked(CHESTER_PARK_GATE.x,CHESTER_PARK_GATE.z),null);
    assert.equal(session.debugGroundAt(CHESTER_PARK_GATE.x,CHESTER_PARK_GATE.z).top,.079);
    assert.ok(engine.scene.getObjectByName('chester-park-sidewalk'));
    assert.match(prompts.at(-1),/Enter Chester State Park/);
    const outside=session.worldPosition();
    session.tapInteract();tick(session);
    assert.equal(session.sceneName,'chester-state-park');
    assert.ok(session.debugChesterCity().park.loop>1100);
    assert.equal(session.debugChesterCity().park.joggers,1);
    assert.deepEqual(session.worldPosition(),outside);
    assert.ok(session.debugGroundAt(0,-47));
    session.debugTeleport(CHESTER_STATE_PARK_SPAWN.x,CHESTER_STATE_PARK_SPAWN.z,0);
    tick(session);
    assert.match(prompts.at(-1),/Return to the Chester trailhead/);
    session.tapInteract();tick(session);
    assert.equal(session.sceneName,'neighborhood');
    assert.equal(session.debugPose().player.x,CHESTER_PARK_GATE.x);
    assert.ok(engine.scene.getObjectByName('chester-state-park-entrance'));
  }finally{session.destroy();dom.restore();}
});

test('Chester uses the same grounded game actions for the barber, boutique, Motors Yard and cosmetic wash',async()=>{
  const dom=installDom();
  let save=saveFor();
  const {session,engine,prompts}=createHeadlessSession({dom,save,answers:['wave-fade'],
    displayProfile:'mobile-low',callbacks:{onChesterHaircut:(id,context)=>{
      const result=playChesterHaircut(save,id,context);
      if(result.ok)save=result.save;
      return result;
    }}});
  engine.settings.mobile=true;
  try{
    session.enterScene('scene-neighborhood');
    session.debugSetHour(12);
    for(const [x,z,pattern] of [[803,22.65,/Chester Barbershop/],[823,22.65,/808 Kicks/],[848,22.65,/Motors Yard/]]){
      session.debugTeleport(x,z,0);tick(session,12);
      assert.equal(session.debugPointBlocked(x,z),null);
      assert.match(prompts.at(-1),pattern);
      if(x===803){
        session.tapInteract();tick(session,2);
        await Promise.resolve();
        assert.equal(save.profile.avatar.drip.hair,'wave-fade');
        assert.equal(save.profile.cash,476);
      }
    }
    const wash={x:829,z:sc9PointAt(806).z+24};
    assert.equal(session.debugPointBlocked(wash.x,wash.z),null);
    session.debugSetVan(wash.x,wash.z,0);
    session.debugEnterVehicle();tick(session,45);
    assert.match(prompts.at(-1),/Rinse vehicle/);
    session.tapInteract();tick(session,4);
    assert.ok(session.debugChesterCity().wash.remaining>3);
    const paint=engine.scene.getObjectByName('palmetto-wash-water-jets');
    assert.equal(paint.visible,true);
    tick(session,240);
    assert.equal(session.debugChesterCity().wash.completed,1);
    assert.equal(save.profile.cash,476,'the rinse is cosmetic, free and does not alter the repair ledger');
  }finally{session.destroy();dom.restore();}
});

test('the signed park register starts a simulated 5K without consuming the exit or changing a career',async()=>{
  const dom=installDom();
  const save=saveFor();
  const {session,prompts,live}=createHeadlessSession({dom,save,answers:['fiveK'],displayProfile:'mobile-low'});
  try{
    session.enterScene('scene-chester-state-park');
    session.debugTeleport(1.45,11.1,0);tick(session);
    assert.match(prompts.at(-1),/timed 5K/);
    session.tapInteract();tick(session,2);
    await Promise.resolve();tick(session,8);
    const run=session.debugChesterCity().park.run;
    assert.equal(run.status,'running');
    assert.equal(run.targetMeters,5000);
    assert.equal(live().profile.cash,save.profile.cash);
    session.debugTeleport(CHESTER_STATE_PARK_SPAWN.x,CHESTER_STATE_PARK_SPAWN.z,0);tick(session);
    assert.match(prompts.at(-1),/Return to the Chester trailhead/);
    session.tapInteract();tick(session);
    assert.equal(session.sceneName,'neighborhood');
    assert.equal(session.debugChesterCity().park,null);
  }finally{session.destroy();dom.restore();}
});
