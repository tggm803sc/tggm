import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';
import {createCareerSave} from '../src/world/save.js';
import {skipMovingDay} from '../src/world/entry.js';
import {finishBodyCare} from '../src/world/life/body-care.js';
import {readNeeds} from '../src/world/life/needs.js';
import {collectKeys,signLease,writeApartment} from '../src/world/life/apartments.js';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {buildApartments} from '../src/world/game/apartment-scene.js';
import {blockedByCapsule,buildSurfaceIndex,groundAt} from '../src/world/game/foot-physics.js';
import {availableFurnitureSeat} from '../src/world/game/furniture-seating.js';
import {APARTMENT_BATH_FIXTURES,APARTMENT_TV,CHESTER_BATH_FIXTURES,CHESTER_BED_REST,SISTER_TV,
  bathControlAt,createHomeDetailEffects,duvetMotion,homeTvFrame,createHomeTvPadDial,HOME_TV_CHANNELS} from '../src/world/game/home-detail-effects.js';

const dom=installDom();
after(()=>dom.restore());
const low={mobile:true,detail:'low',dynamicLights:0};
function newLife(){
  return createCareerSave({profile:{id:'home-detail',name:'Jordan',cash:5000,careerId:'producer'},now:10}).save;
}
const later=()=>skipMovingDay(newLife(),11).save;

test('all authored bathroom controls are on clear, grounded tiles and in reach of one fixture',()=>{
  const home=buildFamilyHome({settings:low});
  const apt=buildApartments({settings:low});
  for (const [rooms,points] of [[home,CHESTER_BATH_FIXTURES],[apt,APARTMENT_BATH_FIXTURES]]){
    for(const p of points){
      assert.equal(bathControlAt(points,p)?.id,p.id);
      assert.ok(!blockedByCapsule(rooms.colliders,p.x,p.z,0),p.id+' physically reachable');
      assert.ok(groundAt(buildSurfaceIndex(rooms.grounds),p.x,p.z,{feetY:0}),p.id+' on the room floor');
    }
  }
  assert.equal(availableFurnitureSeat([CHESTER_BED_REST],
    {x:CHESTER_BED_REST.approachX,z:CHESTER_BED_REST.approachZ},
    home.colliders.filter(box=>box.tag!=='bed-cover'))?.id,'chester-bed-rest');
  assert.ok(!blockedByCapsule(apt.colliders,APARTMENT_TV.x,APARTMENT_TV.z,0));
  assert.equal(bathControlAt(CHESTER_BATH_FIXTURES,{x:-5.6,z:1.83-17},{zOffset:-17})?.id,'chester-sink');
  assert.ok(!bathControlAt(CHESTER_BATH_FIXTURES,{x:0,z:0}));
  assert.ok(apt.root.getObjectByName(APARTMENT_TV.name)?.isMesh);
  assert.ok(home.batching.after<=185);
});

test('the actual TV panel gets a local animated texture; reduced motion holds a still',()=>{
  const h=createHomeDetailEffects({canvasFactory:()=>dom.createElement('canvas')});
  const root=new THREE.Group();
  const panel=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({color:'#20323c'}));
  panel.name='tv';root.add(panel);
  const original=panel.material.color.clone();
  assert.equal(h.powerTv(root,'tv',{low:true}),true);
  const texture=panel.material.map;
  assert.ok(texture?.isCanvasTexture);
  assert.equal(texture.image.width,160);
  for(let i=0;i<20;i++)h.update(.25,{x:0,z:0});
  assert.equal(h.snapshot().tv.shot,1);
  assert.notEqual(homeTvFrame(0).title,homeTvFrame(h.snapshot().tv.frame).title);
  assert.equal(h.powerTv(root,'tv'),false);
  assert.equal(panel.material.map,null);
  assert.ok(panel.material.color.equals(original));
  h.powerTv(root,'tv',{reduced:true});
  for(let i=0;i<10;i++)h.update(.25,{x:0,z:0});
  assert.equal(h.snapshot().tv.frame,0);
  h.reset();
  assert.equal(panel.material.map,null);
});

test('water descends from a fixed tap and steam stays bounded on Mobile Low; moving away clears both',()=>{
  const h=createHomeDetailEffects();
  const root=new THREE.Group();
  const point=CHESTER_BATH_FIXTURES[1];
  assert.ok(h.powerWater(root,point,{low:true,zOffset:-17}));
  const effect=root.getObjectByName('home-water-'+point.id);
  assert.equal(effect.position.z,point.sourceZ-17);
  const stream=effect.getObjectByName('home-water-stream');
  assert.ok(stream?.isInstancedMesh);
  const before=new THREE.Matrix4(),later=new THREE.Matrix4();
  stream.getMatrixAt(0,before);
  h.update(.16,{x:point.x,z:point.z-17});
  stream.getMatrixAt(0,later);
  assert.ok(later.elements[13]<before.elements[13],'the visible water fell toward the tray');
  assert.equal(h.snapshot().water.drops,12);
  assert.equal(h.snapshot().water.steam,3);
  h.update(.16,{x:2,z:-11});
  assert.equal(h.snapshot().water,null);
  assert.equal(root.children.length,0);
  h.powerWater(root,CHESTER_BATH_FIXTURES[0],{reduced:true});
  for(let i=0;i<6;i++)h.update(.25,CHESTER_BATH_FIXTURES[0]);
  assert.equal(h.snapshot().water,null);
});

test('the duvet moves out of the way, tucks over the lower bed, then restores its mesh exactly',()=>{
  const h=createHomeDetailEffects();
  const root=new THREE.Group();
  const duvet=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
  duvet.name='bed-duvet';duvet.position.set(-6,.713,-5.29);root.add(duvet);
  const original=duvet.position.clone();
  h.fitDuvet(root,'chester-bed-rest',.56);
  assert.equal(duvetMotion(.56,false).tuck,1);
  assert.ok(duvet.position.z>original.z+.45);
  h.fitDuvet(root,'chester-bed-rest',1);
  assert.ok(duvet.position.y>original.y+.12);
  assert.ok(duvet.scale.z>.60 && duvet.scale.z<.69);
  h.fitDuvet(root,'chester-bed-rest',.8,{standing:true});
  assert.ok(duvet.position.z>original.z+.32);
  h.reset();
  assert.ok(duvet.position.equals(original));
  assert.equal(duvet.scale.z,1);
  assert.equal(h.snapshot().duvet,null);
});

async function ready(session){
  for(let i=0;i<150&&session.playerIdentity.status==='loading';i++)await new Promise(resolve=>setImmediate(resolve));
  for(let i=0;i<4;i++)session.debugTick(1/60);
}
function act(h){
  h.hud.touchState.interact=true;
  h.session.debugTick(1/60);
  h.hud.touchState.interact=false;
  h.session.debugTick(1/60);
}
function step(session,n){for(let i=0;i<n;i++)session.debugTick(1/60);}

test('Chester uses the live ACT path for TV, running water and sheet-assisted sleep without save effects',async()=>{
  const career=later();
  const h=createHeadlessSession({dom,save:career,displayProfile:'mobile-low'});
  const {session,engine,prompts}=h;
  try{
    session.start('free-roam');
    session.enterScene('scene-family-home');
    await ready(session);
    session.debugTeleport(-4.58,6.10,Math.PI);
    step(session,3);
    assert.match(prompts.at(-1),/switch on the TV/);
    act(h);
    assert.ok(engine.scene.getObjectByName('family-television-screen')?.material.map?.isCanvasTexture);
    step(session,18);
    assert.ok(session.debugHomeDetails().tv.frame>0);
    act(h);
    assert.equal(session.debugHomeDetails().tv,null);
    session.debugTeleport(-6.72,2.43,Math.PI);
    step(session,3);
    assert.match(prompts.at(-1),/turn on the shower/);
    act(h);
    assert.equal(session.debugHomeDetails().water.steam,3);
    session.debugTeleport(-5.6,1.83,Math.PI);
    step(session,3);
    assert.equal(session.debugHomeDetails().water,null,'abandoned shower is off');
    act(h);
    assert.equal(session.debugHomeDetails().water.id,'chester-sink');
    session.debugTeleport(CHESTER_BED_REST.approachX,CHESTER_BED_REST.approachZ,Math.PI);
    step(session,3);
    assert.match(prompts.at(-1),/sleep in your bed/);
    act(h);step(session,48);
    assert.equal(session.debugSeating().player.phase,'seated');
    assert.equal(session.debugHomeDetails().duvet.id,'chester-bed-rest');
    assert.ok(session.debugBody().rx<-1.4,'actual body lies across the bed');
    h.hud.touchState.x=0;
    h.hud.touchState.y=-1;
    step(session,44);
    h.hud.touchState.y=0;
    assert.equal(session.debugHomeDetails().duvet,null);
    assert.deepEqual(h.live().world.entry,career.world.entry);
    assert.equal(h.live().profile.cash,career.profile.cash);
  }finally{session.destroy();}
});

test('2B TV and bathroom are real owned-unit actions and double as protected fixtures for visitors',async()=>{
  const base=later();
  const lease=signLease(base,{unitId:'2b',at:12});
  assert.ok(lease.ok,lease.reason);
  const keyed=collectKeys(lease.save,13);
  assert.ok(keyed.ok,keyed.reason);
  for(const [owns,career] of [[true,writeApartment(keyed.save,{movedIn:['bed']})],[false,base]]){
    const h=createHeadlessSession({dom,save:career,displayProfile:'mobile-low'});
    try{
      const {session,prompts}=h;
      session.start('free-roam');session.enterScene('scene-apartments');await ready(session);
      session.debugTeleport(APARTMENT_TV.x,APARTMENT_TV.z,Math.PI);
      step(session,3);
      assert.equal(/switch on the TV/.test(prompts.at(-1)??''),owns);
      if(owns){
        act(h);assert.ok(session.debugHomeDetails().tv);
        session.debugTeleport(APARTMENT_BATH_FIXTURES[0].x,APARTMENT_BATH_FIXTURES[0].z,Math.PI);step(session,3);
        assert.match(prompts.at(-1),/turn on the sink/);
        act(h);assert.equal(session.debugHomeDetails().water.id,'2b-sink');
        session.debugTeleport(13.91,4.35,Math.PI);step(session,3);
        assert.match(prompts.at(-1),/sleep in your bed/);
        act(h);step(session,48);
        assert.equal(session.debugHomeDetails().duvet?.id,'2b-bed-rest');
      }
      assert.deepEqual(h.live().world.entry,career.world.entry);
      assert.equal(h.live().profile.cash,career.profile.cash);
    }finally{h.session.destroy();}
  }
});

test('real shower and bed ACT restore their needs only after a completed physical action',async()=>{
  let save=later();
  const calls=[];
  const h=createHeadlessSession({dom,save,displayProfile:'mobile-low',callbacks:{
    onHomeBodyCare(context){
      calls.push(context.kind);
      const result=finishBodyCare(save,context);
      if(result.ok)save=result.save;
      return result;
    },
  }});
  const {session,prompts}=h;
  try{
    session.start('free-roam');session.enterScene('scene-family-home');await ready(session);
    const shower={x:-6.72,z:2.60};
    session.debugTeleport(shower.x,shower.z,Math.PI);step(session,3);
    assert.match(prompts.at(-1),/turn on the shower/);
    act(h);step(session,44);
    assert.deepEqual(calls,[]);
    session.debugTeleport(-5.60,1.83,Math.PI);step(session,3);
    assert.deepEqual(calls,[],'leaving the shower early does not grant hygiene');
    session.debugTeleport(shower.x,shower.z,Math.PI);step(session,3);
    act(h);step(session,390);
    assert.deepEqual(calls,[],'running water outside the tray cannot grant hygiene');
    session.debugTeleport(-7.81,2.60,Math.PI/2);step(session,390);
    assert.deepEqual(calls,['shower']);
    assert.ok(readNeeds(save).hygiene>readNeeds(later()).hygiene);
    session.debugTeleport(CHESTER_BED_REST.approachX,CHESTER_BED_REST.approachZ,Math.PI);
    step(session,3);act(h);step(session,61);
    assert.deepEqual(calls,['shower']);
    step(session,390);
    assert.deepEqual(calls,['shower','sleep']);
    assert.ok(readNeeds(save).energy>readNeeds(later()).energy);
    assert.deepEqual(save.world.entry,later().world.entry);
  }finally{session.destroy();}
});

test('TV channel dial wraps, holds selected program, redraws reduced motion and restores original material',()=>{
  const h=createHomeDetailEffects({canvasFactory:()=>dom.createElement('canvas')});
  const root=new THREE.Group(),panel=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({color:'#20323c'}));
  panel.name='tv';root.add(panel);
  const original=panel.material.color.clone();
  const prior=new THREE.Texture();panel.material.map=prior;
  assert.equal(h.changeTvChannel('tv',1),false);
  assert.equal(h.powerTv(root,'tv'),true);
  assert.equal(h.snapshot().tv.title,HOME_TV_CHANNELS[0]);
  assert.equal(h.changeTvChannel('other',1),false);
  assert.equal(h.changeTvChannel('tv',-1),true);
  assert.equal(h.snapshot().tv.channel,HOME_TV_CHANNELS.length);
  const texture=panel.material.map;
  for(let i=0;i<24;i++)h.update(.25,{x:0,z:0});
  assert.equal(h.snapshot().tv.title,HOME_TV_CHANNELS.at(-1));
  assert.equal(h.snapshot().tv.manual,true);
  assert.ok(h.snapshot().tv.frame>50);
  assert.equal(h.changeTvChannel('tv',1),true);
  assert.equal(h.snapshot().tv.channel,1);
  assert.equal(h.changeTvChannel('tv',1),true);
  assert.equal(h.snapshot().tv.channel,2);
  assert.equal(panel.material.map,texture);
  assert.equal(h.powerTv(root,'tv'),false);
  assert.equal(h.snapshot().tv,null);
  assert.equal(panel.material.map,prior);
  assert.ok(panel.material.color.equals(original));
  assert.equal(h.powerTv(root,'tv',{reduced:true}),true);
  assert.equal(h.changeTvChannel('tv',1),true);
  for(let i=0;i<20;i++)h.update(.25,{x:0,z:0});
  assert.equal(h.snapshot().tv.frame,0);
  assert.equal(h.snapshot().tv.channel,2);
  h.reset();assert.equal(panel.material.map,prior);
});

test('TV gamepad direction edges cannot repeat, cross an overlay or tune during simultaneous press',()=>{
  const dial=createHomeTvPadDial(),on={accept:true};
  assert.equal(dial(false,true,on),1);
  assert.equal(dial(false,true,on),0);
  assert.equal(dial(false,false,on),0);
  assert.equal(dial(true,true,on),0);
  assert.equal(dial(false,false,on),0);
  assert.equal(dial(true,false),0);
  assert.equal(dial(true,false,on),0);
  assert.equal(dial(false,false,on),0);
  assert.equal(dial(true,false,on),-1);
});

test('local clock drives TV programming and reduced-motion repaint without an animated frame or save',()=>{
  const h=createHomeDetailEffects({canvasFactory:()=>dom.createElement('canvas')});
  const root=new THREE.Group(),panel=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({color:'#20323c'}));
  panel.name='tv';root.add(panel);const start={day:4,hour:12,rain:0};
  assert.equal(h.powerTv(root,'tv',{reduced:true,programClock:start}),true);
  assert.equal(h.changeTvChannel('tv',-1),true);
  const first=h.snapshot().tv;
  assert.equal(first.title,'TGG SPORTS');assert.equal(first.guide.length,6);assert.equal(first.program.clock,'12:00');
  assert.equal(first.frame,0);
  for(let i=0;i<60;i++)h.update(1/60,{x:0,z:0},{programClock:start});
  assert.equal(h.snapshot().tv.paintCount,first.paintCount,'no redundant paused-motion redraws');
  h.update(.1,{x:0,z:0},{programClock:{day:4,hour:12+1/60,rain:0}});
  const later=h.snapshot().tv;assert.equal(later.frame,0);assert.equal(later.program.clock,'12:01');assert.ok(later.program.score.homeScore>first.program.score.homeScore);
  assert.equal(later.paintCount,first.paintCount+1);
  h.update(.2,{x:0,z:0},{blocked:true,programClock:{day:4,hour:12+2/60,rain:0}});
  assert.equal(h.snapshot().tv.program.clock,'12:01');
  assert.equal(h.changeTvChannel('tv',-1),true);assert.equal(h.snapshot().tv.title,'TGG NEWS');
  const news=h.snapshot().tv.program;
  h.update(.2,{x:0,z:0},{programClock:{day:4,hour:12+6/60,rain:.6}});
  assert.notEqual(h.snapshot().tv.program.programId,news.programId);assert.match(h.snapshot().tv.program.detail,/rain/);
  h.reset();assert.equal(h.snapshot().tv,null);
});
test('TV animation remains bounded to existing 12fps at 60fps simulation updates',()=>{
  const h=createHomeDetailEffects({canvasFactory:()=>dom.createElement('canvas')});
  const root=new THREE.Group(),panel=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());panel.name='tv';root.add(panel);
  assert.equal(h.powerTv(root,'tv',{programClock:{day:1,hour:8}}),true);
  for(let i=0;i<60;i++)h.update(1/60,{x:0,z:0},{programClock:{day:1,hour:8+i/60}});
  const tv=h.snapshot().tv;assert.ok(tv.frame<=12);assert.ok(tv.frame>=11);assert.ok(tv.paintCount<=13,'no extra full-frame redraws for clock changes');
  h.reset();
});


test('sister television has independent power, original programs and channel tuning with no living remote or save changes',async()=>{
 const career=later(),h=createHeadlessSession({dom,save:career,displayProfile:'mobile-low'});
 try{
  const {session,engine,prompts}=h;let controls=null;
  h.hud.setHomeTvRemote=(state,tune)=>{controls=state?{state,tune}:null;};
  session.start('free-roam');session.enterScene('scene-family-home');await ready(session);
  session.debugTeleport(-4.58,6.10,Math.PI);step(session,3);act(h);
  const living=engine.scene.getObjectByName('family-television-screen');const livingTexture=living.material.map;
  assert.ok(livingTexture?.isCanvasTexture);
  session.debugTeleport(SISTER_TV.x,SISTER_TV.z,-Math.PI/2);step(session,3);
  assert.match(prompts.at(-1),/switch on the bedroom TV/);act(h);step(session,6);
  const sister=engine.scene.getObjectByName(SISTER_TV.name);assert.ok(sister.material.map?.isCanvasTexture);
  assert.notEqual(sister.material.map,livingTexture);assert.equal(living.material.map,livingTexture);
  assert.equal(controls.state.name,SISTER_TV.name);
  const prior=session.debugSisterTv().channel;assert.equal(controls.tune(1),true);
  assert.notEqual(session.debugSisterTv().channel,prior);
  assert.equal(session.debugHomeDetails().tv.name,'family-television-screen');
  const paintCount=session.debugSisterTv().paintCount;
  session.debugTeleport(-2,-5.7,0);step(session,10);
  assert.equal(session.debugSisterTv().paintCount,paintCount,'offscreen sister TV does not repaint');
  session.debugTeleport(SISTER_TV.x,SISTER_TV.z,-Math.PI/2);step(session,3);act(h);
  assert.equal(session.debugSisterTv(),null);assert.equal(sister.material.map,null);assert.equal(living.material.map,livingTexture);
  assert.deepEqual(h.live().world.entry,career.world.entry);assert.equal(h.live().profile.cash,career.profile.cash);
  act(h);assert.ok(session.debugSisterTv());session.enterScene('scene-apartments');assert.equal(session.debugSisterTv(),null);
 }finally{h.session.destroy();}
});
