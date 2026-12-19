import test from 'node:test';
import assert from 'node:assert/strict';
import {installDom} from './fixtures/headless-dom.js';
import {VENUES} from '../src/world/venues.js';
import {buildInterior} from '../src/world/game/interiors.js';
import {groundAt,blockedByCapsule,buildSurfaceIndex,stepFoot} from '../src/world/game/foot-physics.js';
import {CAROLINAS_AUTHORED_CAST,getAuthoredCastNpc} from '../src/world/game/carolinas-authored-cast.js';
import {applyPilotCastEvent,pilotCastCheckpointAt,pilotCastPlacements,pilotCastProgress} from '../src/world/game/carolinas-cast-pilot.js';
import {KEON_VAULT as k,SKYLINE_GUIDE,completedSkylineAudition} from '../src/world/game/keon-skyline-hook.js';
import {createCareerSave} from '../src/world/save.js';
const ctx={sceneId:k.scene,venueId:k.venue};
const apply=(save,type,checkpoint,site=ctx)=>applyPilotCastEvent(save,k.actor,{type,checkpoint},site,481);

test('same authored Keon, with one reachable, independent Vault encounter',t=>{
  const dom=installDom();t.after(()=>dom.restore());
  const venue=VENUES.find(v=>v.id===k.venue);
  const room=buildInterior(venue,{settings:{mobile:true,detail:'low',dynamicLights:0}});
  const surfaces=buildSurfaceIndex(room.grounds), colliders=room.colliders;
  const mounts=pilotCastPlacements({sceneId:k.scene,surfaces,colliders});
  assert.equal(mounts.length,1);
  const npc=mounts[0].npc, original=getAuthoredCastNpc('keon');
  assert.equal(CAROLINAS_AUTHORED_CAST.length,24);
  assert.equal(npc.actorId,original.id);
  assert.equal(npc.appearance,original.appearance);
  assert.notEqual(npc.encounter.id,original.encounter.id);
  assert.ok(room.npcs.some(n=>n.id==='rome-castellanos'));
  assert.equal(groundAt(surfaces,k.mark.x,k.mark.z).surface.tag,k.floor);
  assert.equal(blockedByCapsule(colliders,k.mark.x,k.mark.z,0,{radius:.65}),null);
  let foot={...room.spawn,y:0,grounded:true,speed:0,vy:0};
  for(const dest of [{x:1.9,z:5.6},{x:1.9,z:4.45},k.mark,{x:1.9,z:4.45}]){
    for(let i=0;i<700;i++){
      const dx=dest.x-foot.x,dz=dest.z-foot.z,gap=Math.hypot(dx,dz);
      if(gap<.13)break;
      foot=stepFoot(foot,{dirX:dx/gap,dirZ:dz/gap,speed:2.4},{surfaces,colliders,bounds:room.bounds},1/60);
    }
    assert.ok(Math.hypot(dest.x-foot.x,dest.z-foot.z)<.14,JSON.stringify({dest,foot}));
  }
});

test('physical rehearsal and durable Vault receipt leave the original Second Spin receipt unchanged',()=>{
  let {save}=createCareerSave({profile:{id:'skyline-test',name:'Jordan',nickname:'Local',cash:1400}});
  const records={sceneId:'scene-chester-second-spin',venueId:'second-spin'};
  for(const [type,checkpoint] of [['offer'],['checkpoint','keep-kick-practice-take'],['checkpoint','mark-kick-cue']]){
    const r=applyPilotCastEvent(save,'keon',{type,checkpoint},records,480);
    assert.ok(r.ok);save=r.save;
  }
  assert.equal(apply(save,'offer',undefined,records).ok,false);
  const started=apply(save,'offer');
  assert.ok(started.ok);
  assert.equal(apply(started.save,'checkpoint',k.checkpoints[1]).ok,false);
  assert.deepEqual(pilotCastProgress(apply(started.save,'cancel').save),pilotCastProgress(save));
  const foot={...k.mark,grounded:true,moving:true};
  assert.equal(pilotCastCheckpointAt(started.save,k.actor,{...foot,moving:false}),null);
  assert.equal(pilotCastCheckpointAt(started.save,k.actor,foot),k.checkpoints[0]);
  const atMark=apply(started.save,'checkpoint',k.checkpoints[0]);
  assert.equal(pilotCastCheckpointAt(atMark.save,k.actor,foot),null);
  const audition=apply(atMark.save,'checkpoint',k.checkpoints[1]);
  const done=apply(audition.save,'checkpoint',k.checkpoints[2]);
  assert.ok(done.completed);
  const keys={'tgg-cast-1086:keon':true,[k.id]:true};
  assert.deepEqual(pilotCastProgress(JSON.parse(JSON.stringify(done.save))),{active:null,completed:keys,redeemed:keys});
  assert.equal(apply(done.save,'offer').ok,false);
  assert.deepEqual(done.save.profile,save.profile);
  assert.deepEqual(done.save.world.music,save.world.music);
  assert.deepEqual(done.save.releases,save.releases);
});

test('accepts only the complete original guide with the melody pickup on six',()=>{
  const bad={...structuredClone(SKYLINE_GUIDE),auditioned:true};
  assert.equal(completedSkylineAudition(bad),false);
  bad.pattern.melody[5]=true;
  assert.equal(completedSkylineAudition(bad),true);
  assert.equal(completedSkylineAudition({...bad,auditioned:false}),false);
  assert.equal(completedSkylineAudition({...bad,bpm:103}),false);
  bad.pattern.kick[2]=true;
  assert.equal(completedSkylineAudition(bad),false);
});
