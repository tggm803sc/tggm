import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan } from './handoff-inbox.mjs';
import { prepareDispatch, validateDispatchRequest, addDispatchControls } from './dispatch-request.mjs';
const row = plan.find(x=>x.id==='moving-day');
const packet=()=>({cards:[{id:row.id,pr:row.pr,commit:row.sha,exactHead:true,approval:'not granted',dispatch:'disabled',
  receipts:[{label:row.jobs[0].label,result:'passed',jobUrl:'https://github.com/tggm803sc/tggm/actions/runs/'+row.run+'/job/23'}]}]});
test('request is exact, offline, deterministic and never approval or dispatch',()=>{
 const result=prepareDispatch(packet());
 assert.equal(result.dispatch,'blocked');
 assert.ok(validateDispatchRequest(result.request));
 assert.deepEqual(result,prepareDispatch(packet()));
 for(const edit of [{approval:'approved'},{dispatch:'dispatched'},{payload:{...result.request.payload,operation:'write-repo'}},{requestDigest:'0'.repeat(64)}]){
   assert.equal(validateDispatchRequest({...result.request,...edit}),false);
 }
});
test('stale, foreign and failed receipts cannot propose dispatch',()=>{
 for(const mutate of [x=>x.cards.push(x.cards[0]),x=>x.cards[0].exactHead=false,x=>x.cards[0].receipts[0].result='failed',
 x=>x.cards[0].receipts[0].jobUrl='https://other.invalid/receipt',x=>x.cards[0].approval='approved']){
   const x=packet();mutate(x);assert.equal(prepareDispatch(x).request,null);
 }
});
test('real Inbox panel only offers a local download for an exact request',()=>{
 const html='<h2>Handoff Inbox</h2><p class="hint">Hosted evidence only.';
 assert.match(addDispatchControls(html,prepareDispatch(packet())),/moving-day-dispatch-request[.]json/);
 assert.doesNotMatch(addDispatchControls(html,prepareDispatch({cards:[]})),/href=/);
 assert.match(addDispatchControls(html,prepareDispatch(packet())),/Downloading does not approve, queue or start anything/);
});
