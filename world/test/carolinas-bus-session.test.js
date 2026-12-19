import assert from 'node:assert/strict';
import test from 'node:test';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { CAROLINAS_LOCAL_BUSES } from '../src/world/game/carolinas-bus-routes.js';
import { settleChesterBus } from '../src/world/game/chester-bus-service.js';
import { createCareerSave } from '../src/world/save.js';

for (const route of CAROLINAS_LOCAL_BUSES) {
  test(`${route.label} accepts live-session X/B, has one fare, and reaches the signed sidewalk with traffic on`,()=>{
    const dom=installDom();
    const first=route.stops[0], next=route.stops[1], settlements=[];
    let save=createCareerSave({profile:{id:'regional-transit-tests',name:'Transit QA',cash:22,careerId:'producer'}}).save;
    const startingCash=save.profile.cash;
    let pressed=[];
    globalThis.navigator.getGamepads=()=>[{index:0,mapping:'standard',connected:true,
      axes:[0,0,0,0],buttons:[...Array(17)].map((_,i)=>({pressed:pressed.includes(i)}))}];
    const {session,prompts}=createHeadlessSession({dom,save,callbacks:{onChesterBusSettlement(ride){
      settlements.push(ride.role);
      if(ride.role==='passenger-arrival')return {ok:true,save};
      const fare=settleChesterBus(save,ride); save=fare.save;return fare;
    }}});
    try {
      session.start('family-home');
      session.enterScene(route.scene);
      session.debugTeleport(first.curb.x,first.curb.z,0);
      session.debugTick(.1);
      assert.ok(prompts.at(-1)?.includes(`Board ${route.label}`),prompts.at(-1));
      pressed=[2]; session.debugTick(.1); pressed=[];
      assert.equal(session.debugLocalBus().role,'passenger');
      assert.equal(save.profile.cash,startingCash-2);
      let requested=false;
      for (let tick=0;tick<1100;tick++){
        const state=session.debugLocalBus();
        if(!requested&&state.speed>1){
          pressed=[1];
          session.debugTick(.1);
          assert.equal(session.debugLocalBus().request,true);
          pressed=[];
          requested=true;
        }
        if(requested&&state.role===null)break;
        session.debugTick(.1);
      }
      const state=session.debugLocalBus(), landed=session.debugPose();
      assert.equal(state.role,null,JSON.stringify(state));
      assert.equal(landed.scene,route.scene);
      assert.equal(state.stop.id,next.id);
      assert.ok(Math.hypot(landed.player.x-next.curb.x,landed.player.z-next.curb.z)<.5);
      assert.deepEqual(settlements,['passenger','passenger-arrival']);
      assert.equal(save.profile.cash,startingCash-2);
    } finally {
      session.destroy();
      dom.restore();
    }
  });
}
