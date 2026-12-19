import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { buildChesterArchitectureInterior, CHESTER_ARCH_RECORDS } from '../src/world/game/chester-architecture-interiors.js';
import { blockedByCapsule, buildSurfaceIndex, groundAt, stepFoot } from '../src/world/game/foot-physics.js';
import { CAROLINAS_CAST_PILOT, applyPilotCastEvent, pilotCastCheckpointAt, pilotCastPlacements, pilotCastView, pilotKickIndex } from '../src/world/game/carolinas-cast-pilot.js';
import { createCareerSave } from '../src/world/save.js';

const [coach,keon]=CAROLINAS_CAST_PILOT;
const settings={mobile:true,detail:'low',dynamicLights:0};
const ctx=row=>({sceneId:row.sceneId,venueId:row.venueId});
const cast=(row,save,type,rest)=>applyPilotCastEvent(save,row.id,{type,...rest},ctx(row),123);
test('Cyclone Field and Second Spin pilot actors stand on their actual safe surfaces, without blocking doors',t=>{
  const dom=installDom(); t.after(()=>dom.restore());
  const scene=buildConnectedChester({settings,streetFrame:true});
  const room=buildChesterArchitectureInterior(CHESTER_ARCH_RECORDS,settings);
  const check=(owner,row)=>{
    const surfaces=buildSurfaceIndex(owner.grounds);
    const result=pilotCastPlacements({sceneId:row.sceneId,plans:[row],colliders:owner.colliders,surfaces});
    assert.equal(result.length,1,JSON.stringify(result));
    assert.equal(result[0].npc.id,row.id);
    const {x,y,z}=result[0].position;
    assert.ok(y>=0);
    assert.equal(blockedByCapsule(owner.colliders,x,z,y,{radius:.63}),null);
    assert.equal(pilotCastPlacements({sceneId:row.sceneId,plans:[row],colliders:[...owner.colliders,
      {minX:x-.2,maxX:x+.2,minZ:z-.2,maxZ:z+.2,minY:y,maxY:y+1.7}],surfaces}).length,0);
    return surfaces;
  };
  const field=check(scene,coach), records=check(room,keon);
  const trace=(from,points,owner,surfaces)=>{
    let foot={...from,grounded:true,speed:0,vy:0};
    for(const p of points){
      for(let i=0;i<1200;i++){
        const dx=p.x-foot.x,dz=p.z-foot.z,d=Math.hypot(dx,dz);
        if(d<.10)break;
        foot=stepFoot(foot,{dirX:dx/d,dirZ:dz/d,speed:2.4},{surfaces,colliders:owner.colliders,bounds:owner.bounds},1/60);
      }
      assert.ok(Math.hypot(p.x-foot.x,p.z-foot.z)<.11,JSON.stringify({foot,p}));
    }
  };
  trace({x:784.8,z:116.7,y:.093},[{x:784.8,z:121.5},{x:788.2,z:121.5},...coach.markers],
    scene,field);
  trace({...room.spawn,y:0},[{x:1,z:3.38},{x:1,z:2.5},{x:3.12,z:2.5},room.chesterArchitectureInterior.practice,
    {x:1,z:2.5},room.chesterArchitectureInterior.door],room,records);
  assert.equal(groundAt(field,coach.markers[0].x,coach.markers[0].z).surface.tag,coach.groundTag);
});

test('a real grounded movement through both field checkpoints yields one durable guide without changing cash',()=>{
  const {save}=createCareerSave({profile:{id:'cast-test',name:'Test',cash:101}});
  const offered=cast(coach,save,'offer');
  assert.equal(offered.ok,true);
  const checkpoint=(from,idx,moving=true,grounded=true)=>pilotCastCheckpointAt(from,coach.id,{...coach.markers[idx],moving,grounded});
  assert.equal(checkpoint(offered.save,1),null,'finish cannot precede start');
  assert.equal(checkpoint(offered.save,0,false),null,'standing on the point is not a lap');
  assert.equal(checkpoint(offered.save,0,true,false),null,'no airborne credit');
  const first=cast(coach,offered.save,'checkpoint',{checkpoint:checkpoint(offered.save,0)});
  const second=cast(coach,first.save,'checkpoint',{checkpoint:checkpoint(first.save,1)});
  assert.equal(second.completed,true);
  assert.equal(second.reward.id,'field-warmup-plan');
  const loaded=JSON.parse(JSON.stringify(second.save));
  assert.equal(pilotCastView(loaded,coach.id).completed,true);
  assert.equal(pilotCastView(loaded,coach.id).rewardAvailable,false);
  assert.equal(cast(coach,loaded,'offer').ok,false);
  assert.equal(loaded.profile.cash,101);
  assert.equal(pilotKickIndex({pattern:{kick:[false,true,false,true,false,false,false,false]}}),1);
  assert.equal(pilotKickIndex({pattern:{kick:[false,'true',false,true,false,false,false,false]}}),-1);
});
