import test from 'node:test';
import assert from 'node:assert/strict';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';
import {createCareerSave,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {SIDE_HUSTLES,transactSideHustle} from '../src/world/side-hustles.js';

test('the live driver prompts accept and settle all three side hustles without double pay',()=>{
  const dom=installDom();
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Route QA'}),backgroundId:'graft',careerId:'producer'}).profile;
  let recorded=createCareerSave({profile:{...profile,cash:900},stage:'neighborhood'}).save;
  const memory=new Map();
  const storage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
  const settlements=[];
  // This uses the actual session prompt and touch action. Only the renderer,
  // the persistent storage adapter and the arrival positions are fixtures.
  const h=createHeadlessSession({dom,save:recorded,displayProfile:'mobile-low',callbacks:{
    onSideHustle(offer,context){
      const result=transactSideHustle(recorded,offer,context);
      if(!result.ok)return result;
      const written=writeSave(result.save,storage);
      if(!written.ok)return {ok:false,reason:written.message};
      recorded=written.save;
      if(result.action==='deliver')settlements.push(result.job.id);
      return {...result,save:recorded};
    },
  }});
  const {session,hud,engine}=h;
  Object.assign(engine.settings,{detail:'low',mobile:true,dynamicLights:0});
  let scene=null;
  const step=()=>session.debugTick(1/60);
  const park=point=>{
    if(scene!==point.sceneId || !session.debugDriveState().canDrive){
      const pose={x:point.x,z:point.z,heading:Math.PI/2};
      const restored=session.restoreWorldPosition({version:1,sceneId:point.sceneId,mode:'vehicle',
        player:{...pose,y:.06},vehicle:{...pose,id:'family-sedan'},seatId:'driver'});
      assert.ok(restored.restored,JSON.stringify({point,restored,state:session.debugDriveState()}));
      scene=point.sceneId;
    }else session.debugSetVan(point.x,point.z,Math.PI/2);
    step();
    for(let frame=0;frame<90 && !session.debugDriveState().canDrive;frame++)step();
    assert.equal(session.debugDriveState().canDrive,true,JSON.stringify({point,drive:session.debugDriveState()}));
  };
  const press=()=>{ hud.touchState.interact=true;step();hud.touchState.interact=false;step(); };
  try {
    for(const job of SIDE_HUSTLES){
      park(job.pickup);
      assert.match(h.prompts.at(-1),new RegExp(job.pickupAction));
      press();
      assert.equal(recorded.world.sideHustles.active.id,job.id);
      const balance=recorded.profile.cash;
      park(job.destination);
      assert.match(h.prompts.at(-1),new RegExp(job.deliveryAction));
      press();
      assert.equal(recorded.profile.cash,balance+job.pay);
      assert.equal(recorded.world.sideHustles.active,null);
      // The second frame of a held/repeated press can't pay after settlement.
      press();
      assert.equal(recorded.profile.cash,balance+job.pay);
    }
    assert.deepEqual(settlements,SIDE_HUSTLES.map(job=>job.id));
  } finally {
    session.destroy();
    dom.restore();
  }
});
