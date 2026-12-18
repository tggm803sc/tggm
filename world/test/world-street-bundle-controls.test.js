import test from 'node:test';
import assert from 'node:assert/strict';
import {bankStreetStyle,BOOST_CAPACITY,initialStreetControl,streetControlStep,streetDriveProposal} from '../src/world/game/street-bundle-controls.js';

test('authored driving gets the exact unmodified input and specs',()=>{
  const input={brake:1,throttle:.8,steer:.6},spec={acceleration:7,maxSpeed:30,handbrakeYaw:1.25};
  const state=streetControlStep(initialStreetControl(),{enabled:false,canDrive:true,brake:true,boost:true,delta:.1,speed:12,steer:.6,throttle:.8});
  assert.equal(state.charge,BOOST_CAPACITY);
  const out=streetDriveProposal(input,spec,state);
  assert.equal(out.input,input);
  assert.equal(out.spec,spec);
});
test('explicit brake-steer drift and Shift surge have distinct and bounded states',()=>{
  const base=initialStreetControl();
  const inp={enabled:true,canDrive:true,throttle:1,speed:13,steer:.8,delta:.1};
  const drift=streetControlStep(base,{...inp,brake:true,boost:true});
  assert.ok(drift.drift>0);
  assert.equal(drift.boost,false);
  assert.equal(drift.charge,BOOST_CAPACITY);
  const boosted=streetControlStep(base,{...inp,boost:true});
  assert.equal(boosted.boost,true);
  assert.ok(boosted.charge<BOOST_CAPACITY);
  let depleted=boosted;for(let i=0;i<40;i++)depleted=streetControlStep(depleted,{...inp,boost:true});
  assert.equal(depleted.charge,0);
  assert.equal(depleted.boost,false);
  assert.equal(streetControlStep(base,{...inp,brake:true,speed:1,steer:0}).burnout,true);
});
test('one daily street ledger pays accepted events once without mutating the original career',()=>{
  const base={profile:{cash:34},world:{story:{flag:true}}};
  const receipts=[{id:'1',kind:'near-miss',cash:12},{id:'2',kind:'drift',cash:99}];
  const paid=bankStreetStyle(base,receipts,{scene:'chester',day:1});
  assert.equal(paid.paid,42);
  assert.equal(paid.save.profile.cash,76);
  assert.equal(base.profile.cash,34);
  assert.equal(bankStreetStyle(paid.save,receipts,{scene:'chester',day:1}),null);
  assert.ok(bankStreetStyle(paid.save,receipts,{scene:'chester',day:2}));
});
