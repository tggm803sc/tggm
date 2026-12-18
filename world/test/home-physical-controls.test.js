import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {buildApartments} from '../src/world/game/apartment-scene.js';
import {blockedByCapsule} from '../src/world/game/foot-physics.js';
import {CHESTER_SWITCHES,nextHomeOutfit} from '../src/world/game/home-physical-controls.js';
import {applyAvatarToSave,createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {createCareerSave} from '../src/world/save.js';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';

const dom=installDom();
after(()=>dom.restore());
const settings={dynamicLights:0,mobile:true,detail:'low'};
const ticks=(s,n=35)=>{for(let i=0;i<n;i++)s.debugTick(1/50);};

test('independent rocker circuits switch real lamps and low-tier glow without a new point light',()=>{
  const pc=buildFamilyHome({settings:{dynamicLights:4},includeThresholdView:false});
  const low=buildFamilyHome({settings,includeThresholdView:false});
  const apt=buildApartments({settings:{dynamicLights:3}});
  assert.ok(low.batching.after<=185,`Chester static mesh count: ${low.batching.after}`);
  for(const home of [pc,low,apt]){
    const controls=home.homePhysicalControls;
    const before=controls.snapshot();
    for(const part of [...Object.values(before.switches),before.wardrobe])
      assert.equal(blockedByCapsule(home.colliders,part.approach.x,part.approach.z,0),null);
    const ids=Object.keys(before.switches),id=ids[0],other=ids[1];
    assert.ok(before.switches[id].glow.some(n=>n>0));
    if(home===low)assert.equal(before.switches[id].lights.length,0);
    else assert.ok(before.switches[id].lights.some(n=>n>0));
    const action=controls.interaction(before.switches[id].approach);
    assert.equal(action.kind,'switch');assert.equal(action.id,id);assert.match(action.prompt,/turn off/);
    const beforeOther=before.switches[other];
    controls.act(action);controls.update(.12,before.switches[id].approach,true);
    const after=controls.snapshot();
    assert.ok(after.switches[id].rocker>0);
    assert.ok(after.switches[id].glow.every(x=>x===0));
    assert.ok(after.switches[id].lights.every(x=>x===0));
    assert.deepEqual(after.switches[other],beforeOther);
    controls.act(controls.interaction(before.switches[id].approach));
    controls.update(.12,before.switches[id].approach,true);
    assert.deepEqual(controls.snapshot().switches[id],before.switches[id]);
  }
  const wall=CHESTER_SWITCHES[0];
  assert.equal(low.homePhysicalControls.interaction({x:wall.x+.10,z:wall.z}),null,'not usable from through the wall');
});

test('the authored doors slide on their tracks, show hanging clothes, and close when leaving',()=>{
  for(const home of [buildFamilyHome({settings,includeThresholdView:false}),buildApartments({settings})]){
    const controls=home.homePhysicalControls;
    const initial=controls.snapshot().wardrobe;
    const casing=home.root.getObjectByName(initial.id+'-casing-stock');
    const leaf=home.root.getObjectByName(initial.id+'-sliding-leaf');
    assert.ok(casing?.isMesh&&leaf?.isMesh);
    assert.ok(leaf.geometry.getAttribute('color'));
    const outfit={outfit:'street'};
    const opening=controls.interaction(initial.approach,outfit);
    assert.equal(opening.kind,'wardrobe-open');controls.act(opening);
    assert.equal(controls.interaction(initial.approach,outfit).kind,'wait');
    controls.update(1/60,initial.approach,false);
    assert.ok(controls.snapshot().wardrobe.open>0&&controls.snapshot().wardrobe.open<1,'not a teleporting closet');
    controls.update(.01,initial.approach,true);
    const wearing=controls.interaction(initial.approach,outfit);
    assert.equal(wearing.kind,'wardrobe-wear');assert.equal(wearing.outfit,nextHomeOutfit(outfit).id);
    assert.ok(controls.snapshot().wardrobe.leafX-initial.leafX>=.50);
    controls.update(.16,{x:0,z:0},true);
    assert.deepEqual(controls.snapshot().wardrobe,initial);
  }
});

test('normal in-world ACT toggles a real local-room circuit and applies an outfit only after two inputs',()=>{
  let profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Wardrobe QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
  let save=createCareerSave({profile,now:20}).save;
  save={...save,world:{...save.world,entry:{...save.world.entry,stage:'free-roam'}},settings:{...save.settings,reducedMotion:true}};
  const calls=[];
  const {session,prompts}=createHeadlessSession({dom,save,callbacks:{
    onHomeWardrobe(outfit){
      calls.push(outfit);
      const result=applyAvatarToSave(save,{...save.profile.avatar,outfit});
      assert.ok(result.ok);
      return result;
    },
  }});
  try {
    session.start('free-roam');
    session.enterScene('scene-family-home');
    session.skipCinematic();
    const {switches,wardrobe}=session.debugHomePhysicalControls();
    const sw=switches['chester-bedroom'];
    session.debugTeleport(sw.approach.x,sw.approach.z,0);ticks(session);
    assert.match(prompts.at(-1),/turn off the bedroom lights/i);
    session.tapInteract();ticks(session);
    assert.equal(session.debugHomePhysicalControls().switches['chester-bedroom'].on,false);
    assert.equal(session.debugHomePhysicalControls().switches['chester-kitchen'].on,true);
    session.debugTeleport(wardrobe.approach.x,wardrobe.approach.z,0);ticks(session);
    assert.match(prompts.at(-1),/slide open the wardrobe/i);
    session.tapInteract();ticks(session);
    assert.ok(session.debugHomePhysicalControls().wardrobe.open>.92);
    assert.deepEqual(calls,[]);
    assert.match(prompts.at(-1),/wear .+ and close the wardrobe/i);
    session.tapInteract();ticks(session);
    assert.deepEqual(calls,[nextHomeOutfit(save.profile.avatar).id]);
    assert.equal(session.debugHomePhysicalControls().outfit,calls[0]);
    assert.equal(session.debugHomePhysicalControls().wardrobe.open,0);
  }finally{session.destroy();}
});
