import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, SAVE_KEY, writeSave, loadSave } from '../src/world/save.js';
import { chooseVehicle, completeMovingDay, continueDecision, readEntry } from '../src/world/entry.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';
import {
  CHESTER_OPENING_CHOICES, CHESTER_OPENING_HOUR, CHESTER_OPENING_SPAWN,
  CHESTER_OPENING_STUDIO_MARKER, isChesterOpeningReview, prepareChesterOpeningReview,
  chooseChesterOpeningReview, arriveChesterOpeningStudio, chesterOpeningStudioPoint, readChesterOpeningReview,
} from '../src/world/chester-exterior-opening.js';
import { CHESTER_EXTERIOR_OPENING_SEQUENCE } from '../src/world/game/cinematic-sequences.js';
import { CHESTER_ARCH_STUDIO } from '../src/world/game/chester-architecture-interiors.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { installDom } from './fixtures/headless-dom.js';

const profile = { id: 'review-jordan', name: 'Jordan', cash: 1500, careerId: 'producer', avatar: defaultAvatarConfig({name:'Jordan'}) };
const newSave = () => createCareerSave({profile, now:1000}).save;
const picked = () => completeMovingDay(chooseVehicle(newSave(), 'family-sedan', {purchase:true}).save, 'ride', 2000).save;
const review = (save = picked()) => prepareChesterOpeningReview(save, { requested:true, freshCreation:true, at:3000 });
const store = () => {
  const map = new Map();
  return { values:map, getItem:key=>map.get(key)??null, setItem:(key,value)=>map.set(key,String(value)), removeItem:key=>map.delete(key) };
};
const preserved = s => ({
  profile:s.profile, progress:s.progress, garage:s.world.garage,
  career:s.world.career, story:s.world.story, releases:s.releases,
  done:readEntry(s).movingDay.done, actionOpening:s.world.actionOpening,
});

test('default, unrelated query and ineligible saves never select the alternate opening', () => {
  assert.equal(isChesterOpeningReview(''),false);
  assert.equal(isChesterOpeningReview('?opening=chester-exterior-review'),true);
  assert.equal(isChesterOpeningReview('?opening=chester-exterior-review-other'),false);
  const save = picked();
  const old = structuredClone(save);
  assert.equal(prepareChesterOpeningReview(save).save,save);
  assert.equal(prepareChesterOpeningReview(save,{requested:true,freshCreation:false}).save,save);
  assert.equal(continueDecision(save).target,'family-home');
  assert.deepEqual(save,old);
  assert.equal(review(newSave()).ok,false,'not yet selected the car');
  assert.equal(review(completeMovingDay(save,'pack').save).ok,false,'started playing already');
  assert.equal(review({...save,playSeconds:1}).ok,false,'not a fresh life');
  assert.equal(review({...save,world:{...save.world,day:2}}).ok,false,'not a fresh day');
  assert.equal(review({...save,world:{...save.world,entry:{...save.world.entry,origin:{...save.world.entry.origin,hometown:'Charlotte'}}}}).ok,false);
  const legacy={...save,world:{...save.world}}; delete legacy.world.entry;
  assert.equal(review(legacy).ok,false,'legacy career');
});

test('fresh review starts only the actual existing street scene at dawn, preserving all progress and rewards', () => {
  const save=picked();
  const snapshot=structuredClone(save);
  const result=review(save);
  assert.equal(result.ok,true);
  assert.deepEqual(save,snapshot,'immutable');
  assert.equal(readEntry(result.save).stage,'chester');
  assert.equal(readEntry(result.save).missionId,null);
  assert.equal(continueDecision(result.save).target,'scene-neighborhood');
  assert.equal(result.save.world.hour,CHESTER_OPENING_HOUR);
  assert.equal(readChesterOpeningReview(result.save).state,'pending');
  assert.deepEqual(preserved(result.save),preserved(save));
  assert.deepEqual(readEntry(result.save).movingDay.done,['ride']);
  assert.equal(review(result.save).ok,false,'cannot replay an already-started review');
});

test('two explicit choices are single settlement records, not mission or cash rewards', () => {
  const save=review().save;
  assert.deepEqual(CHESTER_OPENING_CHOICES.map(c=>c.id),['free-roam','studio']);
  assert.equal(chooseChesterOpeningReview(save,'other').save,save);
  assert.equal(arriveChesterOpeningStudio(save).save,save);
  for (const id of ['free-roam','studio']) {
    const next=chooseChesterOpeningReview(save,id,4000);
    assert.equal(next.ok,true);
    assert.equal(readChesterOpeningReview(next.save).state,id);
    assert.deepEqual(preserved(next.save),preserved(save));
    assert.equal(chooseChesterOpeningReview(next.save,'studio').save,next.save);
    const arrived=arriveChesterOpeningStudio(next.save);
    assert.equal(arrived.ok,id==='studio');
    if (id==='studio') {
      assert.equal(readChesterOpeningReview(arrived.save).state,'studio-arrived');
      assert.deepEqual(preserved(arrived.save),preserved(save));
      assert.equal(arriveChesterOpeningStudio(arrived.save).ok,false);
    }
  }
});

test('review save storage and ordinary saved career are isolated, including delete', async () => {
  assert.equal(SAVE_KEY,'tgg-world:saves:v1');
  const memory=store();
  const original=picked();
  assert.ok(writeSave(original,memory).ok);
  const originalBytes=memory.getItem(SAVE_KEY);
  const oldLocation=globalThis.location;
  try {
    globalThis.location={search:'?opening=chester-exterior-review'};
    const scoped=await import('../src/world/save.js?chester-exterior-opening-test');
    assert.equal(scoped.SAVE_KEY,'tgg-world:qa:chester-exterior-review:saves:v1');
    assert.equal(scoped.loadSave('slot-1',memory).save,null);
    const selected=chooseChesterOpeningReview(review().save,'studio').save;
    const persisted=withWorldPosition(selected,{version:1,sceneId:'scene-neighborhood',mode:'foot',
      player:{...CHESTER_OPENING_SPAWN,y:0},vehicle:null,seatId:null});
    assert.ok(scoped.writeSave(persisted,memory).ok);
    const restored=scoped.loadSave('slot-1',memory).save;
    assert.equal(readChesterOpeningReview(restored).state,'studio');
    assert.deepEqual(restored.world.position,persisted.world.position);
    assert.equal(memory.getItem(SAVE_KEY),originalBytes);
    assert.ok(scoped.deleteSave('slot-1',memory).ok);
    assert.equal(memory.getItem(SAVE_KEY),originalBytes);
    assert.equal(loadSave('slot-1',memory).save.profile.name,'Jordan');
  } finally {
    if (oldLocation===undefined) delete globalThis.location; else globalThis.location=oldLocation;
  }
});

test('cinematic is skippable, camera-only, and explicitly frames the existing house and front yard',()=>{
  const seq=CHESTER_EXTERIOR_OPENING_SEQUENCE;
  assert.equal(seq.skippable,true);
  assert.equal(seq.shots.length,3);
  assert.ok(seq.shots.reduce((n,s)=>n+s.duration,0)<11);
  for(const shot of seq.shots) {
    assert.equal(shot.stage,undefined);
    assert.equal(shot.relative,undefined);
    assert.ok(shot.camera.pos.every(Number.isFinite));
    assert.ok(shot.camera.target.every(Number.isFinite));
    assert.ok(shot.camera.pos[2]>CHESTER_OPENING_SPAWN.z,'camera remains outside, on street-facing side');
  }
  assert.deepEqual(seq.shots[0].camera.target,[0,1.9,-17]);
  assert.ok(Math.abs(seq.shots[1].camera.target[2]-CHESTER_OPENING_SPAWN.z)<1e-9);
});

test('missing or unrelated studio geometry fails closed instead of guessing a destination',()=>{
  assert.equal(chesterOpeningStudioPoint('scene-neighborhood',{}),null);
  assert.equal(chesterOpeningStudioPoint('scene-district',{chesterArchitecture:{studioDoor:{x:1,z:2,radius:1}}}),null);
  assert.equal(chesterOpeningStudioPoint('scene-neighborhood',{chesterArchitecture:{studioDoor:{x:1,z:2,radius:0}}}),null);
});

test('headless real session: reduced-motion review spawns at existing exterior, choice routes to actual annex, reload preserves the choice and pose',async()=>{
  const dom=installDom();
  let save={...review().save,settings:{...review().save.settings,reducedMotion:true}};
  const initial=preserved(save);
  const writes=[];
  const handlers={onChesterOpeningReviewAction(action,choice){
    const result=action==='choose'?chooseChesterOpeningReview(save,choice):arriveChesterOpeningStudio(save);
    if(!result.ok)return null;
    save=result.save;writes.push(action);return save;
  }};
  const first=createHeadlessSession({dom,save,answers:['studio'],callbacks:handlers,displayProfile:'mobile-low'});
  first.engine.settings.mobile=true;
  const tick=(session,n=7)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
  try {
    first.session.start('scene-neighborhood');
    const spawned=first.session.debugPose();
    assert.equal(spawned.scene,'scene-neighborhood');
    assert.ok(Math.abs(spawned.player.x-CHESTER_OPENING_SPAWN.x)<.05);
    assert.ok(Math.abs(spawned.player.z-CHESTER_OPENING_SPAWN.z)<.05);
    assert.equal(first.session.debugPointBlocked(spawned.player.x,spawned.player.z),null);
    assert.ok(first.session.resumeChesterOpeningReview({cinematic:true}));
    tick(first.session);await new Promise(resolve=>setImmediate(resolve));tick(first.session);
    assert.equal(first.dialogues.at(-1).options[1].id,'studio');
    assert.equal(readChesterOpeningReview(save).state,'studio');
    assert.equal(first.session.cinematicActive,false,'reduced motion keeps the same choice');
    const studio=first.session.debugChesterArchitecture().outdoors.studioDoor;
    assert.deepEqual(chesterOpeningStudioPoint('scene-neighborhood',{chesterArchitecture:{studioDoor:studio}}),
      {id:CHESTER_OPENING_STUDIO_MARKER,kind:'location',x:studio.x,z:studio.z,radius:studio.radius,
       label:'Studio 808 · Chester Annex',detail:'Walk to the marked door and press E to enter the real local studio.'});
    assert.equal(first.session.debugPose().navigation.target,CHESTER_OPENING_STUDIO_MARKER);
    assert.ok(Math.hypot(first.session.debugPose().player.x-studio.x,first.session.debugPose().player.z-studio.z)>studio.radius,'choice did not move Jordan to the studio');
    assert.deepEqual(preserved(save),initial);
    const checkpoint=first.session.worldPosition();
    assert.ok(checkpoint?.vehicle,'normal car spawn exists');
    save=withWorldPosition(save,checkpoint);
    const second=createHeadlessSession({dom,save,callbacks:handlers,displayProfile:'mobile-low'});
    second.engine.settings.mobile=true;
    try {
      assert.ok(second.session.restoreWorldPosition(checkpoint).restored);
      assert.ok(second.session.resumeChesterOpeningReview());
      tick(second.session);
      assert.equal(second.session.debugPose().navigation.target,CHESTER_OPENING_STUDIO_MARKER);
      assert.equal(second.dialogues.length,0,'choice is not repeated on Continue');
      assert.deepEqual(second.session.worldPosition().vehicle,checkpoint.vehicle);
      assert.deepEqual(writes,['choose']);
      // Existing source-test fixture positions a walker at the physical door
      // to test interaction only. This is not a full walk or browser receipt.
      second.session.debugTeleport(studio.x,studio.z,studio.heading);
      tick(second.session);
      assert.match(second.prompts.at(-1),/Enter Studio 808 Chester Annex/);
      second.session.tapInteract();tick(second.session);
      assert.equal(second.session.debugPose().scene,CHESTER_ARCH_STUDIO);
      assert.equal(readChesterOpeningReview(save).state,'studio-arrived');
      assert.deepEqual(writes,['choose','arrive']);
      assert.deepEqual(preserved(save),initial);
    }finally{second.session.destroy();}
  }finally{first.session.destroy();dom.restore();}
});

test('headless rendered-scene geometry supports a continuous collision-checked porch-to-Annex walk',async()=>{
  const {buildConnectedChester}=await import('../src/world/game/connected-chester.js');
  const {buildSurfaceIndex,groundAt,stepFoot,blockedByCapsule}=await import('../src/world/game/foot-physics.js');
  const scene=buildConnectedChester({streetFrame:true,settings:{mobile:true,detail:'low',dynamicLights:0}});
  const start=scene.freeRoamSpawn;
  const target=scene.chesterArchitecture.studioDoor;
  assert.deepEqual(start,CHESTER_OPENING_SPAWN);
  const surfaces=buildSurfaceIndex(scene.grounds);
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const path=[{x:-10,z:-8.2},{x:-78,z:-96.2},{x:-124,z:-138.2},target];
  let feet={x:start.x,z:start.z,y:groundAt(surfaces,start.x,start.z,{feetY:0}).top,vy:0,grounded:true};
  let length=0;
  for (const point of path) {
    // The actual game's swept capsule solver carries the same continuous state
    // from the doorstep to the authored studio door, with no position reset.
    for(let i=0;i<10000&&distance(feet,point)>.09;i++){
      const d=distance(feet,point), previous=feet;
      feet=stepFoot(feet,{dirX:(point.x-feet.x)/d,dirZ:(point.z-feet.z)/d,speed:2.4},
        {surfaces,colliders:scene.colliders},1/60);
      length+=distance(previous,feet);
      assert.equal(blockedByCapsule(scene.colliders,feet.x,feet.z,feet.y),null);
    }
    assert.ok(distance(feet,point)<.15,'route physically reaches '+JSON.stringify(point));
  }
  assert.ok(length>185 && length<200,'actual continuous pedestrian route '+length);
  assert.ok(feet.grounded);
  assert.ok(distance(feet,target)<target.radius);
});

test('headless real session: normal-motion skip reaches free-roam choice without moving Jordan',async()=>{
  const dom=installDom();
  let save=review().save;
  let commits=0;
  const fixture=createHeadlessSession({dom,save,answers:['free-roam'],displayProfile:'mobile-low',callbacks:{
    onChesterOpeningReviewAction(action,choice){
      assert.equal(action,'choose');
      const result=chooseChesterOpeningReview(save,choice);
      if(!result.ok)return null;
      commits++;save=result.save;return save;
    },
  }});
  fixture.engine.settings.mobile=true;
  try {
    fixture.session.start('scene-neighborhood');
    const initial=fixture.session.debugPose();
    assert.ok(fixture.session.resumeChesterOpeningReview({cinematic:true}));
    fixture.session.debugTick(1/60);
    assert.equal(fixture.session.cinematicId,'chester-exterior-opening-review');
    assert.equal(commits,0);
    fixture.session.skipCinematic();
    await new Promise(resolve=>setImmediate(resolve));
    fixture.session.debugTick(1/60);
    assert.equal(fixture.session.cinematicActive,false);
    assert.equal(readChesterOpeningReview(save).state,'free-roam');
    assert.equal(commits,1);
    const pose=fixture.session.debugPose();
    assert.equal(pose.navigation.target,null);
    assert.equal(pose.scene,'scene-neighborhood');
    assert.ok(Math.hypot(pose.player.x-initial.player.x,pose.player.z-initial.player.z)<.03);
    assert.equal(fixture.session.resumeChesterOpeningReview(),false,'completed choice is not repeated');
  }finally{fixture.session.destroy();dom.restore();}
});
