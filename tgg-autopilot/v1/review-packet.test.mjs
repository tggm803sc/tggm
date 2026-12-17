import assert from 'node:assert/strict';
import test from 'node:test';
import {buildReviewPacket} from './review-packet.mjs';
const head='a'.repeat(40),base='b'.repeat(40), now='2026-12-15T20:00:00Z';
const setup=()=>({
  queue:[{number:717,head,testedBase:base,intendedPublic:true,releasePolicy:{
    checks:[{name:'App Check',appId:5}],artifacts:['receipt'],eligibleHumans:['reviewer'],
  }}],snapshots:[{pr:{repo:'tggm803sc/tggm',number:717,head,testedBase:base,state:'open',isDraft:false,author:'builder',contributors:[]},
   currentBase:base,checks:[{name:'App Check',appId:5,head,runId:90,status:'completed',conclusion:'success',updatedAt:now}],
   reviews:[],artifacts:[{name:'receipt',head,verified:true,expired:false}],
  }],
});
test('green verified evidence surfaces human review without granting it',()=>{
 const r=buildReviewPacket(setup()), p=r.packets[0];
 assert.equal(p.state,'needs_independent_review');
 assert.equal(p.head,head);
 assert.equal(p.reviewUrl,'https://github.com/tggm803sc/tggm/pull/717');
 assert.deepEqual(p.checks,[{name:'App Check',state:'passed',url:'https://github.com/tggm803sc/tggm/actions/runs/90'}]);
 assert.equal(r.canApprove||r.canSendReviewRequest||r.canMerge||r.canPublish,false);
});
test('existing approval cannot lift the hold',()=>{
 const i=setup();i.snapshots[0].reviews=[{head,login:'reviewer',type:'User',state:'APPROVED',updatedAt:now}];
 const r=buildReviewPacket(i);
 assert.equal(r.packets[0].state,'approval_recorded_hold');assert.equal(r.releaseHold,true);
});
test('stale head and incomplete check are never ready',()=>{
 const s=setup();s.snapshots[0].pr.head='d'.repeat(40);
 assert.deepEqual(buildReviewPacket(s).packets[0].checks,[]);
 assert.equal(buildReviewPacket(s).packets[0].state,'held');
 const i=setup();i.snapshots[0].checks[0].status='in_progress';
 assert.equal(buildReviewPacket(i).packets[0].state,'held');
});
test('draft or changed dependency stays held',()=>{
 const i=setup();i.snapshots[0].pr.isDraft=true;
 assert.equal(buildReviewPacket(i).packets[0].state,'held');
 const d=setup();d.queue[0].dependencies=[{number:716,head}];
 assert.equal(buildReviewPacket(d).packets[0].state,'held');
});
test('embedded URLs and raw logs stay out of the packet',()=>{
 const i=setup();i.snapshots[0].pr.body='DO NOT LEAK';
 i.snapshots[0].checks[0].url='https://other.invalid/SECRET';
 i.snapshots[0].checks[0].log='LEAKED';
 const out=JSON.stringify(buildReviewPacket(i));
 assert.ok(!/SECRET|LEAK|other.invalid/.test(out));
});
