import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { CHESTER_ARCH_RECORDS,CHESTER_ARCH_STUDIO,buildChesterArchitectureInterior,chesterAnnexEarnedPlaques } from '../src/world/game/chester-architecture-interiors.js';
import { blockedByCapsule,buildSurfaceIndex,stepFoot } from '../src/world/game/foot-physics.js';

function walk(room,points) {
  const surfaces=buildSurfaceIndex(room.grounds);
  let foot={...points[0],y:0,vy:0,grounded:true};
  for(const p of points.slice(1)){
    for(let i=0;i<360&&Math.hypot(p.x-foot.x,p.z-foot.z)>.075;i++){
      const len=Math.hypot(p.x-foot.x,p.z-foot.z);
      foot=stepFoot(foot,{dirX:(p.x-foot.x)/len,dirZ:(p.z-foot.z)/len,speed:1.8},{surfaces,colliders:room.colliders},1/60);
    }
    assert.ok(Math.hypot(p.x-foot.x,p.z-foot.z)<.13,JSON.stringify({foot,p}));
    assert.equal(foot.grounded,true);
  }
}

test('one authored Second Spin room contains separate grounded store areas and a clear rehearsal path',()=>{
  const dom=installDom();
  try{
    const room=buildChesterArchitectureInterior(CHESTER_ARCH_RECORDS,{mobile:true});
    const {practice,activity,service,door}=room.chesterArchitectureInterior;
    const wing={x:practice.x,z:2.34}, aisle={x:0,z:wing.z};
    walk(room,[room.spawn,aisle,wing,practice,wing,aisle,room.spawn,door]);
    for(const target of [activity,service,door]){
      assert.ok(Math.hypot(practice.x-target.x,practice.z-target.z)>practice.radius+target.radius);
    }
    assert.equal(blockedByCapsule(room.colliders,4.22,1.61,0)?.tag,'records-practice-desk');
    assert.equal(room.root.getObjectByName('chester-sign-second-spin-practice-earned').visible,false);
  }finally{dom.restore();}
});

test('the Annex has walkable booth and pad approaches and physical working faders',()=>{
  const dom=installDom();
  try{
    const room=buildChesterArchitectureInterior(CHESTER_ARCH_STUDIO,{mobile:true});
    const {booth,beats,activity}=room.chesterArchitectureInterior;
    const upper={x:4.42,z:1.9};
    walk(room,[room.spawn,{x:2.55,z:1.9},upper,booth,upper,activity,beats]);
    assert.ok(room.root.getObjectByName('chester-annex-beat-pad'));
    assert.ok(room.root.getObjectByName('studio-808-booth-waveform'));
    const before=room.roomMixer.snapshot().travel;
    room.roomMixer.adjust('gainDb',6);
    const after=room.roomMixer.snapshot();
    assert.equal(after.gainDb,6);assert.notEqual(after.travel[0],before[0]);
    assert.equal(after.travel[1],before[1]);
  }finally{dom.restore();}
});

test('the Annex displays only earned Plaque tiers from released careers, without writing rewards',()=>{
  const r=(id,streams,status='released')=>({id,title:id,status,revenue:{streams}});
  const drafts=[r('Platinum cut',1_000_000),r('Gold cut',100_000),r('Unreleased',2_000_000,'draft'),r('Early cut',99_999)];
  assert.deepEqual(chesterAnnexEarnedPlaques(drafts).map(row=>row.tier),['Platinum','Gold']);
  const dom=installDom();
  try{
    const room=buildChesterArchitectureInterior(CHESTER_ARCH_STUDIO,{mobile:true},{tracks:drafts});
    assert.ok(room.root.getObjectByName('chester-annex-plaque-gold'));
    assert.ok(room.root.getObjectByName('chester-annex-plaque-platinum'));
    assert.equal(drafts[0].revenue.streams,1_000_000);
  }finally{dom.restore();}
});
