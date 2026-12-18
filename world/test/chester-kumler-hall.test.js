import test from 'node:test';
import assert from 'node:assert/strict';
import { applyNextAlbums,nextAlbumsBoard,nextAlbumsScene,NEXT_ALBUMS_DARK_DAYS_IDS } from '../src/world/story/next-albums-chapters.js';
import { commitChesterCareerStep } from '../src/world/chester-career-route.js';
import { readKumler,KUMLER_ID,KUMLER_STOPS } from '../src/world/chester-kumler-hall.js';
import { createCareerSave,loadSave,writeSave } from '../src/world/save.js';
import {skipMovingDay} from '../src/world/entry.js';
const seed=()=>skipMovingDay(createCareerSave({profile:{id:'kumler-in-test',name:'Jordan',cash:80,careerId:'producer'}}).save).save;
const open=save=>applyNextAlbums(save,'track',{id:KUMLER_ID},{inMission:false});
const kit=save=>commitChesterCareerStep(save,{id:'collect-kit',type:'pickup',profileId:save.profile.id,sceneId:'scene-family-home',
  verified:true,count:1,seconds:0},{sceneId:'scene-family-home'}).save;
const select=(save,id,patch={})=>applyNextAlbums(save,'select',{id},{inMission:false,onFoot:true,reachable:true,
  sceneId:nextAlbumsScene(save)?.target.sceneId,...patch});

test('live album board unlocks an independent Kumler entry only after the native kit, without original album gates or Saga dependencies',()=>{
  const base=seed();
  assert.equal(nextAlbumsBoard(base).rows.some(row=>row.id===KUMLER_ID),false);
  assert.equal(open(base).ok,false);
  const save=kit(base),board=nextAlbumsBoard(save);
  assert.equal(board.rows.find(row=>row.id===KUMLER_ID).state,'available');
  assert.equal(board.rows.filter(row=>row.id!==KUMLER_ID).every(row=>row.state==='locked'),true);
  assert.equal(save.world.chesterStorySaga,undefined);
  assert.ok(open(save).ok);
});

test('five ordered native choices persist through real save serialization without spending or altering story, projects or release ledgers',()=>{
  let base=kit(seed());
  base.world.chesterStorySaga={unrelated:'preserve if present'};
  base.world.chesterPreservation={otherProject:{plan:'remain untouched'}};
  const prior=structuredClone(base);
  let current=open(base).save;
  for(const [i,row] of KUMLER_STOPS.entries()){
    const old=current,scene=nextAlbumsScene(current);
    assert.equal(scene.place,row.id);
    for(const invalid of [{onFoot:false},{inMission:true},{reachable:false},{sceneId:'scene-airport'}])
      assert.equal(select(current,row.answer,invalid).ok,false);
    const wrong=row.actions.find(choice=>choice.id!==row.answer);
    assert.equal(select(current,wrong.id).ok,false);
    const result=select(current,row.answer);
    assert.ok(result.ok,result.reason);
    const store=new Map(),mem={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
    assert.ok(writeSave(result.save,mem).ok);
    current=loadSave(result.save.slot,mem).save;
    assert.equal(readKumler(current).receipts.length,i+1);
    assert.equal(select(current,row.answer).ok,false,'previous choice cannot be replayed');
    assert.notEqual(old,current);
  }
  assert.equal(readKumler(current).complete,true);
  assert.equal(nextAlbumsScene(current),null);
  assert.equal(open(current).ok,false);
  assert.match(nextAlbumsBoard(current).rows.find(row=>row.id===KUMLER_ID).receipt.effect.label,/No restoration or site access/);
  for(const key of ['profile','progress','releases'])assert.deepEqual(current[key],prior[key]);
  for(const key of ['chesterCareerRoute','chesterStorySaga','nextAlbums','darkDays'])assert.deepEqual(current.world[key],prior.world[key]);
  assert.deepEqual(current.world.chesterPreservation.otherProject,prior.world.chesterPreservation.otherProject);
});

test('all five target positions are grounded in published world geometry; the Dreamland exhibit does not block its existing stage prompt',async()=>{
  const {buildConnectedChester}=await import('../src/world/game/connected-chester.js');
  const {buildChesterArchitectureInterior}=await import('../src/world/game/chester-architecture-interiors.js');
  const {buildSurfaceIndex,groundAt,stepFoot}=await import('../src/world/game/foot-physics.js');
  const {CHESTER_DREAMLAND}=await import('../src/world/game/chester-heritage-venues.js');
  const {CHESTER_HOUSE_SETBACK}=await import('../src/world/life/chester-property-layout.js');
  const {installDom}=await import('./fixtures/headless-dom.js');
  const dom=installDom(),places=new Map();
  try {
    let save=open(kit(seed())).save;
    for(const row of KUMLER_STOPS){
      const {target}=nextAlbumsScene(save);
      if(!places.has(target.sceneId)){
        places.set(target.sceneId,target.sceneId==='scene-family-home'?
          buildConnectedChester({settings:{mobile:true,detail:'low',dynamicLights:0}}):buildChesterArchitectureInterior(target.sceneId,{}));
      }
      const scene=places.get(target.sceneId),surfaces=buildSurfaceIndex(scene.grounds);
      const {x,z}=target.point,ground=groundAt(surfaces,x,z,{feetY:Infinity});
      assert.ok(ground?.top!=null,row.id);
      const fit=stepFoot({x,y:ground.top,z,grounded:true},{dirX:0,dirZ:0,speed:0},{surfaces,colliders:scene.colliders,floorY:0});
      assert.equal(fit.depenetrated,false,row.id);
      for(const [name,station] of Object.entries(scene.chesterArchitectureInterior??{})){
        if(Number.isFinite(station?.radius))assert.ok(Math.hypot(x-station.x,z-station.z)>target.point.radius+station.radius,`${row.id} must not compete with ${name}`);
      }
      if(row.id==='kumler-exhibit')assert.ok(Math.hypot(x-CHESTER_DREAMLAND.stage.x,z-CHESTER_DREAMLAND.stage.z-CHESTER_HOUSE_SETBACK)>target.point.radius+CHESTER_DREAMLAND.radius);
      save=select(save,row.answer).save;
    }
  }finally{dom.restore();}
});

test('switching between Kumler and the eligible album objective suspends intent, not receipts or the song stage',()=>{
  let save=kit(seed());
  save.world.darkDays={receipts:Object.fromEntries(NEXT_ALBUMS_DARK_DAYS_IDS.map(missionId=>[missionId,{missionId}]))};
  const first=nextAlbumsBoard(save).rows.find(row=>row.id!==KUMLER_ID&&row.state==='available');
  const trackSong=source=>applyNextAlbums(source,'track',{id:first.id},{inMission:false});
  save=trackSong(save).save;
  const song=nextAlbumsScene(save);
  save=select(save,song.options[0].id).save;
  const songCheckpoint=structuredClone(save.world.nextAlbums);
  save=open(save).save;
  save=select(save,KUMLER_STOPS[0].answer).save;
  assert.equal(nextAlbumsBoard(save).rows.find(row=>row.id===first.id).state,'available');
  assert.equal(applyNextAlbums(save,'track',{id:'bogus'},{inMission:false}).ok,false);
  save=trackSong(save).save;
  assert.equal(nextAlbumsScene(save).step,'hook');
  assert.deepEqual(save.world.nextAlbums,songCheckpoint);
  assert.equal(readKumler(save).active,false);
  save=open(save).save;
  assert.equal(nextAlbumsScene(save).place,KUMLER_STOPS[1].id);
  assert.equal(readKumler(save).receipts.length,1);
});
