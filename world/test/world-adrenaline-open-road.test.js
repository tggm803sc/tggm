import test from 'node:test';
import assert from 'node:assert/strict';
import { OPEN_ROAD_PULLS, OPEN_ROAD_STUNTS, pullPoint, pullOffer, applyAdrenalineWallet, createOpenRoadAdrenaline, createAdrenalineStunts } from '../src/world/adrenaline-open-road.js';

const initial=()=>({profile:{cash:100},world:{}});
test('authored pulls require a slow, forward approach near each actual start',()=>{
  for(const r of OPEN_ROAD_PULLS){
    const at={...pullPoint(r,0),speed:0};
    assert.equal(pullOffer({scene:r.scene,vehicle:at,cash:100}).route,r);
    assert.equal(pullOffer({scene:r.scene,vehicle:at,cash:24}).canStake,false);
    assert.equal(pullOffer({scene:r.scene,vehicle:{...at,speed:5},cash:100}),null);
    assert.equal(pullOffer({scene:r.scene,vehicle:{...at,heading:at.heading+Math.PI},cash:100}),null);
    assert.equal(pullOffer({scene:r.scene,vehicle:at,cash:100,blocked:true}),null);
  }
});

test('a lone horn keeps honking; qualified pull has countdown, ordered gates, nitro and exactly one payout',()=>{
  let save=initial();const events=[];
  const director=createOpenRoadAdrenaline({id:()=> 'verified-route-ticket',wallet:action=>{
    const r=applyAdrenalineWallet(save,action,1000);if(r.ok)save=r.save;return r;
  },signal:e=>events.push(e.label)});
  const route=OPEN_ROAD_PULLS.find(r=>r.id==='i77');
  const start={...pullPoint(route,0),speed:0};
  const frame={scene:route.scene,vehicle:start,cash:100,delta:.1};
  assert.equal(director.before({...frame,scene:'scene-family-home',horn:true}).consumedHorn,false);
  for(let i=0;i<5;i++)director.before(frame);
  assert.equal(director.before({...frame,horn:true}).consumedHorn,true);
  assert.equal(save.profile.cash,75);
  assert.equal(director.view(route.scene).phase,'countdown');
  for(let i=0;i<32;i++)director.before(frame);
  assert.equal(director.view(route.scene).phase,'running');
  assert.ok(events.includes('GO'));
  let previous=start;
  for(let s=3;s<=route.length+3&&director.active;s+=3){
    const next={...pullPoint(route,Math.min(s,route.length)),speed:30};
    director.before({...frame,vehicle:previous});director.after({before:previous,after:next,delta:.1});
    previous=next;
  }
  assert.equal(director.active,false);
  assert.ok(events.includes('Nitro pad'));
  assert.ok(events.includes('Gate 3 / 4'));
  assert.equal(save.profile.cash,125);
  assert.equal(applyAdrenalineWallet(save,{id:'verified-route-ticket',kind:'win'}).already,true);
});

test('rev is deliberate and only claims free roam; interruption refunds exactly the open stake',()=>{
  let save=initial();
  const d=createOpenRoadAdrenaline({id:()=> 'rev-ticket',wallet:act=>{
    const r=applyAdrenalineWallet(save,act);save=r.save;return r;
  }});
  const r=OPEN_ROAD_PULLS[0],f={scene:r.scene,cash:100,vehicle:{...pullPoint(r,0),speed:0},delta:.1,accelerate:.85,brake:.8};
  for(let i=0;i<10;i++)d.before({...f,blocked:true});
  assert.equal(save.profile.cash,100);
  for(let i=0;i<10;i++)d.before(f);
  assert.ok(d.active);assert.equal(save.profile.cash,75);
  d.before({...f,scene:'scene-family-home'});
  assert.equal(d.active,false);assert.equal(save.profile.cash,100);
  d.cancel();assert.equal(save.profile.cash,100);
});

test('only a live swept pass triggers the hop and breaks its own prop',()=>{
  const area=OPEN_ROAD_STUNTS.find(s=>s.id==='uptown-ramp');
  const cues=[],stunts=createAdrenalineStunts(e=>cues.push(e.label));
  const vehicle=x=>({x,z:area.ramp.z,heading:area.ramp.heading,speed:20});
  for(let x=39;x<=58;x+=2)stunts.update({scene:area.scene,before:vehicle(x-2),after:vehicle(x),delta:.1});
  assert.ok(stunts.view().height>0);assert.equal(stunts.view().broken,true);
  assert.ok(cues.includes('Billboard smash!'));
  stunts.update({scene:area.scene,before:vehicle(0),after:vehicle(100),delta:.1});
  assert.equal(stunts.view().height,0);
});
