import test from 'node:test';
import assert from 'node:assert/strict';
import { applyNextAlbums,nextAlbumsBoard,nextAlbumsScene,NEXT_ALBUMS_DARK_DAYS_IDS } from '../src/world/story/next-albums-chapters.js';
import { commitChesterCareerStep } from '../src/world/chester-career-route.js';
import { readGulf,GULF_ID,GULF_STOPS } from '../src/world/chester-gulf-station.js';
import { createCareerSave,loadSave,writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';

const seed=()=>skipMovingDay(createCareerSave({profile:{id:'gulf-test',name:'Jordan',cash:80,careerId:'producer'}}).save).save;
const open=save=>applyNextAlbums(save,'track',{id:GULF_ID},{inMission:false});
const kit=save=>commitChesterCareerStep(save,{id:'collect-kit',type:'pickup',profileId:save.profile.id,sceneId:'scene-family-home',
  verified:true,count:1,seconds:0},{sceneId:'scene-family-home'}).save;
const select=(save,id,patch={})=>applyNextAlbums(save,'select',{id},{inMission:false,onFoot:true,reachable:true,
  sceneId:nextAlbumsScene(save)?.target.sceneId,...patch});

test('native kit gates the standalone Gulf story; Kumler and Saga never unlock it',()=>{
  const base=seed();
  base.world.chesterPreservation={kumlerHall:{version:1,active:false,receipts:[{id:'kumler-survey',choice:'record-only'}]}};
  base.world.chesterStorySaga={receipt:'unrelated'};
  assert.equal(nextAlbumsBoard(base).rows.some(row=>row.id===GULF_ID),false);
  assert.equal(open(base).ok,false);
  const save=kit(base),board=nextAlbumsBoard(save);
  assert.equal(board.rows.find(row=>row.id===GULF_ID).state,'available');
  assert.equal(board.rows.filter(row=>row.id!==GULF_ID).every(row=>row.state==='locked'),true);
  assert.equal(open(save).ok,true);
});

for(const focus of ['service-stories','roadside-design']){
  test('Gulf '+focus+' survives save serialization and produces a distinct outcome with no spending or project changes',()=>{
    let base=kit(seed());
    base.world.chesterStorySaga={unrelated:'keep'};
    base.world.chesterPreservation={kumlerHall:{version:1,active:false,receipts:[{id:'kumler-survey',choice:'record-only'}]}};
    base.world.darkDays={unrelated:'keep'};
    base.world.nextAlbums={unrelated:'keep'};
    const prior=structuredClone(base);
    let current=open(base).save;
    for(const [i,row] of GULF_STOPS.entries()){
      const scene=nextAlbumsScene(current);
      assert.equal(scene.place,row.id);
      for(const invalid of [{onFoot:false},{inMission:true},{reachable:false},{sceneId:'scene-airport'}])
        assert.equal(select(current,row.accept[0],invalid).ok,false);
      if(i!==1){
        const wrong=row.choices.find(choice=>!row.accept.includes(choice.id));
        assert.equal(select(current,wrong.id).ok,false);
      }
      if(i>=2)assert.match(scene.line,focus==='service-stories'?/Service Stories/:/Roadside Design/);
      const result=select(current,i===1?focus:row.accept[0]);
      assert.ok(result.ok,result.reason);
      const store=new Map(),mem={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
      assert.ok(writeSave(result.save,mem).ok);
      current=loadSave(result.save.slot,mem).save;
      assert.equal(readGulf(current).receipts.length,i+1);
      assert.equal(select(current,row.accept[0]).ok,false,'previous choice cannot be replayed');
    }
    assert.equal(readGulf(current).complete,true);
    assert.equal(readGulf(current).focus,focus);
    assert.equal(nextAlbumsScene(current),null);
    assert.equal(open(current).ok,false);
    const outcome=nextAlbumsBoard(current).rows.find(row=>row.id===GULF_ID).receipt.effect.label;
    assert.match(outcome,/No restoration or site access/);
    assert.match(outcome,focus==='service-stories'?/Service Stories/:/Roadside Design/);
    for(const key of ['profile','progress','releases'])assert.deepEqual(current[key],prior[key]);
    for(const key of ['chesterCareerRoute','chesterStorySaga','nextAlbums','darkDays'])assert.deepEqual(current.world[key],prior.world[key]);
    assert.deepEqual(current.world.chesterPreservation.kumlerHall,prior.world.chesterPreservation.kumlerHall);
  });
}

test('valid story tracking suspends Gulf without losing the chosen theme or advancing a song',()=>{
  let save=kit(seed());
  save.world.darkDays={receipts:Object.fromEntries(NEXT_ALBUMS_DARK_DAYS_IDS.map(missionId=>[missionId,{missionId}]))};
  const first=nextAlbumsBoard(save).rows.find(row=>row.id!==GULF_ID&&row.state==='available');
  const trackSong=source=>applyNextAlbums(source,'track',{id:first.id},{inMission:false});
  save=trackSong(save).save;
  save=select(save,nextAlbumsScene(save).options[0].id).save;
  const prior=structuredClone(save.world.nextAlbums);
  save=open(save).save;
  save=select(save,'record-citation').save;
  save=select(save,'roadside-design').save;
  assert.equal(nextAlbumsBoard(save).rows.find(row=>row.id===first.id).state,'available');
  save=trackSong(save).save;
  assert.equal(nextAlbumsScene(save).step,'hook');
  assert.deepEqual(save.world.nextAlbums,prior);
  assert.equal(readGulf(save).active,false);
  save=open(save).save;
  assert.equal(nextAlbumsScene(save).place,GULF_STOPS[2].id);
  assert.equal(readGulf(save).focus,'roadside-design');
});

test('public exhibit points fit the published walkable geography and yield to all native door/stage prompts',async()=>{
  const {buildConnectedChester}=await import('../src/world/game/connected-chester.js');
  const {buildChesterArchitectureInterior}=await import('../src/world/game/chester-architecture-interiors.js');
  const {buildSurfaceIndex,groundAt,stepFoot}=await import('../src/world/game/foot-physics.js');
  const {CHESTER_DREAMLAND}=await import('../src/world/game/chester-heritage-venues.js');
  const {CHESTER_HOUSE_SETBACK}=await import('../src/world/life/chester-property-layout.js');
  const {installDom}=await import('./fixtures/headless-dom.js');
  const dom=installDom(),places=new Map();
  try{
    for(const {id,target} of GULF_STOPS){
      if(!places.has(target.sceneId)){
        const scene=target.sceneId==='scene-family-home'?buildConnectedChester({settings:{mobile:true,detail:'low',dynamicLights:0}}):
          buildChesterArchitectureInterior(target.sceneId,{});
        places.set(target.sceneId,scene);
      }
      const scene=places.get(target.sceneId),surfaces=buildSurfaceIndex(scene.grounds),{x,z,radius}=target.point;
      const ground=groundAt(surfaces,x,z,{feetY:Infinity});
      assert.ok(ground?.top!=null,id);
      const fit=stepFoot({x,y:ground.top,z,grounded:true},{dirX:0,dirZ:0,speed:0},{surfaces,colliders:scene.colliders,floorY:0});
      assert.equal(fit.depenetrated,false,id);
      for(const [name,station] of Object.entries(scene.chesterArchitectureInterior??{})){
        if(Number.isFinite(station?.radius))assert.ok(Math.hypot(x-station.x,z-station.z)>radius+station.radius,`${id}: ${name}`);
      }
      if(id==='gulf-public-proposal')assert.ok(Math.hypot(x-CHESTER_DREAMLAND.stage.x,z-CHESTER_DREAMLAND.stage.z-CHESTER_HOUSE_SETBACK)>radius+CHESTER_DREAMLAND.radius);
    }
  }finally{dom.restore();}
});
