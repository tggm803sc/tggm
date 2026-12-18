import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAD } from '../src/world/game/controller.js';
import { BLOCK_PARTY_SPOTS } from '../src/world/game/block-party-vignettes.js';
import { SPARRING_SPOTS } from '../src/world/game/street-sparring.js';
import { createCareerSave } from '../src/world/save.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';

test('actual street scenes keep all eight clear pockets and a game-only phone reacts to a Turf hit',()=>{
  const dom=installDom();
  const nav=globalThis.navigator;
  const original=Object.getOwnPropertyDescriptor(nav,'getGamepads');
  const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
  Object.defineProperty(nav,'getGamepads',{configurable:true,value:()=>[
    {connected:true,mapping:'standard',axes:[0,0,0,0],buttons},
  ]});
  const save=createCareerSave({profile:{id:'living-streets-qa',name:'Jordan',cash:500}}).save;
  let keydown,playtestOpens=0;
  const originalListen=window.addEventListener;
  window.addEventListener=(type,fn,...rest)=>{
    if(type==='keydown')keydown=fn;
    return originalListen.call(window,type,fn,...rest);
  };
  const {session,engine,live}=createHeadlessSession({
    dom,save,displayProfile:'mobile-low',callbacks:{onPlaytest:()=>playtestOpens++},
  });
  const f9=()=>keydown({key:'F9',target:null,preventDefault(){}});
  engine.settings.mobile=true;
  const ticks=n=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
  try{
    for(const [sceneId,pockets] of Object.entries(BLOCK_PARTY_SPOTS)){
      assert.equal(session.enterScene(sceneId).ok,true);
      assert.deepEqual(session.debugBlockPartyVignettes().placed,pockets.map(p=>p.id));
      for(const spot of pockets){
        session.debugTeleport(spot.x,spot.z+2.3,Math.PI);
        ticks(12);
        const view=session.debugBlockPartyVignettes();
        assert.deepEqual(view.visible,[spot.id]);
        assert.ok(view.mobile && view.submittedPeople<=2);
      }
    }
    const street=SPARRING_SPOTS[1];
    session.debugTeleport(street.x,street.z,0);ticks(12);
    f9();
    assert.equal(playtestOpens,1,'F9 opens Playtest Studio in ordinary Free Roam');
    session.tapInteract();ticks(2);
    assert.equal(session.debugSparring().id,street.id);
    f9();
    assert.equal(playtestOpens,1,'F9 does not open Playtest Studio over an active match');
    buttons[PAD.X].pressed=true;ticks(1);
    buttons[PAD.X].pressed=false;ticks(9);
    assert.equal(session.debugSparring().opponent,95);
    assert.deepEqual(session.debugBlockPartyVignettes().reaction,{site:'west-end-rail-jam',kind:'spar',film:true});
    assert.ok(engine.scene.getObjectByName('block-party-npc-phone').visible);
    assert.equal(live().profile.cash,500);
    assert.equal(session.enterScene('scene-neighborhood').ok,true);
    assert.equal(session.debugSparring(),null);
    assert.equal(session.debugBlockPartyVignettes().reaction,null);
  }finally{
    session.destroy();
    if(original)Object.defineProperty(nav,'getGamepads',original);else delete nav.getGamepads;
    dom.restore();
  }
});
