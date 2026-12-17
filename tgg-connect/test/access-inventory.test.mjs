import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAccessInventory, evaluateAccessReview } from '../access-inventory.mjs';

const start='2026-01-01T12:00:00.000Z', end='2026-01-01T12:15:00.000Z';
function fixture(){
 const req={grant_id:'grant-test',user_id:'user-test',device_id:'device-test',service_id:'service-test',project_id:'project-test',scope:'artifacts:read'};
 return {req,inv:{schema:'tgg.connect.access-review.v1',users:[{id:req.user_id,enabled:true}],
 devices:[{id:req.device_id,user_id:req.user_id,enabled:true}],
 services:[{id:req.service_id,project_id:req.project_id,scopes:[req.scope],enabled:true}],
 grants:[{id:req.grant_id,user_id:req.user_id,device_id:req.device_id,service_id:req.service_id,project_id:req.project_id,
   scope:req.scope,state:'approved',starts_at:start,expires_at:end,revoked_at:null}]}};
}
test('shows only synthetic inventory and explicit advisory time-limited review results',()=>{
 const {req,inv}=fixture(), before=JSON.stringify(inv);
 const view=describeAccessInventory(inv,start);
 assert.equal(view.grants[0].disposition,'eligible-for-review');
 assert.deepEqual(view.services[0].scopes,['artifacts:read']);
 assert.equal(view.devices[0].user_id,req.user_id);
 assert.deepEqual(evaluateAccessReview(inv,req,start),{ok:true,disposition:'eligible-for-review',
   grant_id:req.grant_id,expires_at:end,advisory_only:true});
 view.services[0].scopes.push('unrelated');assert.equal(JSON.stringify(inv),before);
});
test('JIT review excludes endpoints outside [start,expiry), pending, denied, revoked and disabled',()=>{
 const {req,inv}=fixture();
 assert.equal(evaluateAccessReview(inv,req,'2026-01-01T11:59:59.999Z').reason,'not-yet-active');
 assert.equal(evaluateAccessReview(inv,req,end).reason,'expired');
 for(const x of ['pending','denied']){inv.grants[0].state=x;assert.equal(evaluateAccessReview(inv,req,start).reason,x);}
 inv.grants[0].state='approved';
 for(const key of ['users','devices','services']){
   inv[key][0].enabled=false;assert.equal(evaluateAccessReview(inv,req,start).reason,'disabled');inv[key][0].enabled=true;
 }
 inv.grants[0].revoked_at=start;assert.equal(evaluateAccessReview(inv,req,start).reason,'revoked');
});
test('does not widen access by user, device, service, project, operation or grant ID',()=>{
 const {req,inv}=fixture();
 for(const k of ['grant_id','user_id','device_id','service_id','project_id'])
   assert.equal(evaluateAccessReview(inv,{...req,[k]:'other-test'},start).reason,'no-exact-grant');
 assert.equal(evaluateAccessReview(inv,{...req,scope:'registry:read'},start).reason,'no-exact-grant');
 for(const scope of ['*','tasks:write','tasks:approve','artifacts:write'])
   assert.equal(evaluateAccessReview(inv,{...req,scope},start).reason,'invalid-request');
});
test('fails closed on duplicates, overlong windows, invalid times, out-of-snapshot grants or extraneous data',()=>{
 const mutate=[
  x=>x.users.push({...x.users[0]}), x=>x.grants.push({...x.grants[0]}),
  x=>x.grants[0].expires_at='2026-01-03T09:00:00.000Z',
  x=>x.grants[0].starts_at='2026-02-30T00:00:00.000Z', x=>x.grants[0].project_id='unknown',
  x=>x.grants[0].device_id='unregistered', x=>x.devices[0].address='example.invalid',
  x=>x.users=Array.from({length:65},(_,i)=>({id:'fixture-'+i,enabled:true})),
 ];
 for(const fn of mutate){const {req,inv}=fixture();fn(inv);
   assert.equal(describeAccessInventory(inv,start).ok,false);
   assert.equal(evaluateAccessReview(inv,req,start).reason,'invalid-snapshot-or-review-time');}
});
