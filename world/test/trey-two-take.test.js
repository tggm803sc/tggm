import test from 'node:test';
import assert from 'node:assert/strict';
import {installDom} from './fixtures/headless-dom.js';
import {VENUES} from '../src/world/venues.js';
import {buildInterior} from '../src/world/game/interiors.js';
import {buildSurfaceIndex,blockedByCapsule} from '../src/world/game/foot-physics.js';
import {TREY_TAKES,completedTreyAudition,treyCheckpoint} from '../src/world/game/trey-two-take.js';
import {applyPilotCastEvent,pilotCastPlacements,pilotCastProgress} from '../src/world/game/carolinas-cast-pilot.js';
import {createCareerSave} from '../src/world/save.js';

test('Trey uses Charlotte Studio 808, not the Chester Annex or the starting session scene',t=>{
  const dom=installDom();t.after(()=>dom.restore());
  const room=buildInterior(VENUES.find(v=>v.id==='studio-808'),{settings:{mobile:true,detail:'low',dynamicLights:0}});
  const surfaces=buildSurfaceIndex(room.grounds);
  const props={colliders:room.colliders,surfaces};
  const [actor]=pilotCastPlacements({...props,sceneId:'scene-venue-studio-808'});
  assert.equal(actor.npc.id,'trey-v');
  const {x,y,z}=actor.position;
  assert.equal(blockedByCapsule(room.colliders,x,y,z,{radius:.63,height:1.85}),null);
  assert.ok(Math.hypot(x-room.activity.x,z-room.activity.z)>room.activity.radius+1.55);
  assert.equal(pilotCastPlacements({...props,sceneId:'scene-studio'}).length,0);
});

test('matched synth takes differ by only the chord ahead of the hook, and reject incomplete or altered auditions',()=>{
  const [a,b]=TREY_TAKES;
  assert.equal(a.bpm,b.bpm);
  for(const key of Object.keys(a.pattern)){
    assert.deepEqual(a.pattern[key].flatMap((v,i)=>v!==b.pattern[key][i]?[i]:[]),key==='chord'?[4]:[]);
  }
  assert.equal(a.pattern.chord[4],true);
  assert.equal(b.pattern.chord[4],false);
  assert.equal(b.pattern.melody[5],true);
  assert.equal(completedTreyAudition(0,{...a,auditioned:false}),false);
  assert.equal(completedTreyAudition(0,{...a,auditioned:true}),true);
  assert.equal(completedTreyAudition(1,{...a,auditioned:true}),false);
  assert.equal(completedTreyAudition(1,{...b,auditioned:true}),true);
  assert.equal(completedTreyAudition(1,{...b,auditioned:true,bpm:100}),false);
});

test('the save grants one comparison card after both ordered auditions without changing career or music',()=>{
  const {save}=createCareerSave({profile:{id:'trey-test',name:'Jordan',nickname:'Local',cash:500}});
  const c={sceneId:'scene-venue-studio-808',venueId:'studio-808'};
  const act=(s,type,checkpoint)=>applyPilotCastEvent(s,'trey-v',{type,checkpoint},c,123);
  const offer=act(save,'offer');
  assert.equal(offer.ok,true);
  assert.equal(act(offer.save,'checkpoint',treyCheckpoint(1)).ok,false);
  const a=act(offer.save,'checkpoint',treyCheckpoint(0));
  const b=act(a.save,'checkpoint',treyCheckpoint(1));
  const done=act(b.save,'checkpoint',treyCheckpoint(2));
  assert.equal(done.reward.id,'booth-retake');
  assert.equal(pilotCastProgress(done.save).redeemed['tgg-cast-1086:trey-v'],true);
  assert.equal(act(done.save,'offer').ok,false);
  assert.deepEqual(done.save.profile,save.profile);
  assert.deepEqual(done.save.world.music,save.world.music);
  assert.deepEqual(done.save.releases,save.releases);
});
