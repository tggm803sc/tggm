import test from 'node:test';
import assert from 'node:assert/strict';
import {installDom} from './fixtures/headless-dom.js';
import {CHESTER_ARCH_RECORDS,buildChesterArchitectureInterior} from '../src/world/game/chester-architecture-interiors.js';
import {PACHINO_REFERENCES,completedPachinoAudition} from '../src/world/game/pachino-master-print.js';
import {applyPilotCastEvent,pilotCastPlacements,pilotCastProgress} from '../src/world/game/carolinas-cast-pilot.js';
import {extendedPilotProgress} from '../src/world/game/extended-carolinas-cast-pilot.js';
import {buildSurfaceIndex} from '../src/world/game/foot-physics.js';
import {createCareerSave} from '../src/world/save.js';

test('Pachino and Keon fit the same Second Spin room without consuming the existing desk trigger',t=>{
  const dom=installDom();t.after(()=>dom.restore());
  const room=buildChesterArchitectureInterior(CHESTER_ARCH_RECORDS,{mobile:true,detail:'low'});
  const placed=pilotCastPlacements({sceneId:CHESTER_ARCH_RECORDS,colliders:room.colliders,surfaces:buildSurfaceIndex(room.grounds)});
  assert.deepEqual(placed.map(i=>i.npc.id),['keon','pachino']);
  const desk=room.chesterArchitectureInterior.practice;
  for(const {position:p} of placed)assert.ok(Math.hypot(p.x-desk.x,p.z-desk.z)>1.55);
});
test('both exact references contain the same loop and tempo, with only a bass trim',()=>{
  const [a,b]=PACHINO_REFERENCES;
  assert.equal(a.bpm,b.bpm);assert.equal(a.pattern,b.pattern);
  assert.deepEqual({...a.mix.gain,bass:0},{...b.mix.gain,bass:0});
  assert.equal(a.mix.gain.bass,1);assert.equal(b.mix.gain.bass,.55);
  assert.equal(completedPachinoAudition(0,{...a,mixId:a.mix.id,auditioned:false}),false);
  assert.equal(completedPachinoAudition(0,{...a,mixId:a.mix.id,auditioned:true}),true);
  assert.equal(completedPachinoAudition(1,{...b,mixId:a.mix.id,auditioned:true}),false);
  assert.equal(completedPachinoAudition(1,{...b,mixId:b.mix.id,auditioned:true}),true);
});
test('two real checkpoints, mix choice and print yield one private receipt, not a release or Vickie payout',()=>{
  const {save}=createCareerSave({profile:{id:'pachino-test',name:'Jordan',nickname:'Local',cash:240}});
  const c={sceneId:CHESTER_ARCH_RECORDS,venueId:'second-spin'};
  const act=(s,type,checkpoint)=>applyPilotCastEvent(s,'pachino',{type,checkpoint},c,123);
  const offer=act(save,'offer');
  assert.equal(offer.ok,true);
  assert.equal(act(offer.save,'checkpoint','print-reference-card').ok,false);
  let staged=offer;
  for(const checkpoint of ['audition-master-a','audition-master-b','choose-bass-trim','print-reference-card'])
    staged=act(staged.save,'checkpoint',checkpoint);
  assert.equal(staged.completed,true);
  assert.equal(staged.reward.id,'star-carolina-private-card');
  assert.equal(pilotCastProgress(JSON.parse(JSON.stringify(staged.save))).redeemed['tgg-cast-1086:pachino'],true);
  assert.deepEqual(staged.save.profile,save.profile);
  assert.deepEqual(staged.save.world.music,save.world.music);
  assert.deepEqual(staged.save.releases,save.releases);
  assert.deepEqual(extendedPilotProgress(staged.save),extendedPilotProgress(save));
});
