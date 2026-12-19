import test from 'node:test';
import assert from 'node:assert/strict';
import {installDom} from './fixtures/headless-dom.js';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {blockedByCapsule,buildSurfaceIndex,groundAt} from '../src/world/game/foot-physics.js';
import {CAROLINAS_CAST_PILOT,applyPilotCastEvent,pilotCastCheckpointAt,pilotCastPlacements,pilotCastProgress} from '../src/world/game/carolinas-cast-pilot.js';
import {createCareerSave} from '../src/world/save.js';

const ray=CAROLINAS_CAST_PILOT.find(row=>row.id==='uncle-ray');
const context={sceneId:ray.sceneId,venueId:ray.venueId};
const readCue='read-notebook-cue', enter='practice-porch-count';
const apply=(save,type,checkpoint)=>applyPilotCastEvent(save,ray.id,{type,checkpoint},context,123);

test('Ray and the rehearsal mark are on the real porch and leave the doorway clear',t=>{
  const dom=installDom();t.after(()=>dom.restore());
  const home=buildFamilyHome({settings:{mobile:true,detail:'low',dynamicLights:0}});
  const surfaces=buildSurfaceIndex(home.grounds);
  const placed=pilotCastPlacements({...context,colliders:home.colliders,surfaces});
  assert.deepEqual(placed.map(r=>r.npc.id),['uncle-ray']);
  for(const p of [placed[0].position,ray.markers[1]]){
    const g=groundAt(surfaces,p.x,p.z,{feetY:0});
    assert.equal(g.surface.tag,'porch');
    assert.equal(blockedByCapsule(home.colliders,p.x,p.z,g.top,{radius:.63,height:1.85}),null);
  }
  assert.ok(Math.abs(placed[0].position.x)>1.8);
});

test('Family Ties requires the notebook, a grounded walk across the mark, and the entrance cue in order',()=>{
  const {save}=createCareerSave({profile:{id:'porch-test',name:'Jordan',nickname:'Local',cash:250}});
  const offered=apply(save,'offer');
  const onMark={...ray.markers[1],grounded:true,moving:true};
  assert.equal(pilotCastCheckpointAt(offered.save,ray.id,onMark),null);
  assert.equal(apply(offered.save,'checkpoint',enter).ok,false);
  const notebook=apply(offered.save,'checkpoint',readCue);
  assert.equal(pilotCastCheckpointAt(notebook.save,ray.id,{...onMark,moving:false}),null);
  assert.equal(pilotCastCheckpointAt(notebook.save,ray.id,{...onMark,grounded:false}),null);
  assert.equal(pilotCastCheckpointAt(notebook.save,ray.id,{...onMark,z:onMark.z+2}),null);
  const walked=apply(notebook.save,'checkpoint',pilotCastCheckpointAt(notebook.save,ray.id,onMark));
  assert.equal(walked.ok,true);
  assert.equal(applyPilotCastEvent(walked.save,ray.id,{type:'checkpoint',checkpoint:enter},{...context,sceneId:'scene-neighborhood'}).ok,false);
  const finished=apply(walked.save,'checkpoint',enter);
  assert.equal(finished.completed,true);
  assert.equal(finished.reward.id,'first-count-guide');
  const restored=JSON.parse(JSON.stringify(finished.save));
  assert.equal(pilotCastProgress(restored).redeemed['tgg-cast-1086:uncle-ray'],true);
  assert.equal(apply(restored,'offer').ok,false);
  assert.deepEqual(restored.profile,save.profile);
  assert.deepEqual(restored.world.music,save.world.music);
});
