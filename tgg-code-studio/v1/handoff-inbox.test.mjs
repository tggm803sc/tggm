import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,evidence,addInbox} from './handoff-inbox.mjs';
const s=plan[0],repo='tggm803sc/tggm';
const pr={number:s.pr,state:'open',draft:true,head:{sha:s.sha,repo:{full_name:repo}}};
const run={id:s.run,head_sha:s.sha,event:'pull_request',head_repository:{full_name:repo},name:s.workflow};
const jobs={jobs:s.jobs.map((x,i)=>({id:i+1,run_id:s.run,head_sha:s.sha,name:x.name,status:'completed',conclusion:i?'failure':'success'}))};
test('gameplay pass does not hide a performance failure or grant authority',()=>{
 const row=evidence(s,pr,run,jobs);
 assert.deepEqual(row.receipts.map(x=>x.result),['passed','failed']);
 assert.equal(row.physicalDevice,'not verified here');
 assert.equal(row.approval,'not granted');
 assert.equal(row.dispatch,'disabled');
});
test('stale heads, wrong workflows, wrong job commits, and duplicate jobs fail closed',()=>{
 for(const [p,r,j] of [
  [{...pr,head:{...pr.head,sha:'other'}},run,jobs],
  [pr,{...run,name:'Other workflow'},jobs],
  [pr,run,{jobs:jobs.jobs.map(j=>({...j,head_sha:'other'}))}],
  [pr,run,{jobs:[...jobs.jobs,...jobs.jobs]}]
 ])assert.deepEqual(evidence(s,p,r,j).receipts.map(x=>x.result),['unknown','unknown']);
});
test('the sixth tab is offline and text is escaped',()=>{
 const card={...evidence(s,pr,run,jobs),title:'<img src=x onerror=bad>'};
 const html=addInbox('<nav></nav><section class="module"></section>',{kind:'tgg-code-studio-handoff-inbox',mode:'read-only',cards:[card]});
 assert.match(html,/data-tab="handoffs"/);
 assert.match(html,/id="panel-handoffs"/);
 assert.match(html,/Normal-touch gameplay: passed/);
 assert.match(html,/Draw-call benchmark: failed/);
 assert.match(html,/&lt;img/);
 assert.doesNotMatch(html,/<img|fetch\(/);
});
