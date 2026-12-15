import assert from 'node:assert/strict';
import test from 'node:test';
import { superviseAndDirect } from './supervise-and-direct.mjs';
const head='a'.repeat(40), base='b'.repeat(40), at='2026-12-15T20:00:00Z';
const task=(number, extra={})=>({number,head,testedBase:base,intendedPublic:true,retryWorkflow:'Browser',releasePolicy:{
  checks:[{name:'Browser',appId:1}],artifacts:['receipt'],eligibleHumans:['reviewer'],
},...extra});
const snapshot=(number)=>({
  pr:{number,head,repo:'tggm803sc/tggm',testedBase:base,state:'open',isDraft:true,author:'author',contributors:[]},
  currentBase:base, reviews:[],
  artifacts:[{name:'receipt',head,verified:true,expired:false}],
  checks:[{name:'Browser',head,appId:1,status:'completed',conclusion:'success',updatedAt:at}],
});
const holding=s=>superviseAndDirect(s);
test('Star records evidence and Superstar recommends review, not action',()=>{
  const r=holding({queue:[task(1)],snapshots:[snapshot(1)]});
  assert.deepEqual(r.star.evidence[0].reasons,['independent_exact_head_review_missing']);
  assert.equal(r.superstar.recommendation,'prepare_independent_review');
  assert.equal(r.superstar.releaseHold,true);
  for(const [k,v] of Object.entries(r.superstar)) if(k.startsWith('can')) assert.equal(v,false);
});
test('blocked dependency and paused work cannot stop a separate ready draft',()=>{
  const r=holding({queue:[task(1,{paused:true}),task(2,{dependencies:[{number:1,head}]}),task(3)],snapshots:[snapshot(1),snapshot(2),snapshot(3)]});
  assert.deepEqual(r.star.evidence.map(p=>p.reasons[0]),['paused','dependency_not_merged','independent_exact_head_review_missing']);
  assert.equal(r.superstar.number,3);
});
test('identical statuses and queue reorder do not repeat alerts',()=>{
  const q=[task(1,{paused:true}),task(2)], s=[snapshot(1),snapshot(2)];
  const prev=holding({queue:q,snapshots:s});
  const r=superviseAndDirect({queue:[...q].reverse(),snapshots:s},{previousFingerprint:prev.star.fingerprint});
  assert.equal(r.star.report,'quiet');
  assert.equal(r.star.changed,false);
});
test('a verified failed check changes evidence and suggests draft investigation',()=>{
  const s=snapshot(1), q=[task(1)];
  const prev=holding({queue:q,snapshots:[s]});
  s.checks[0].conclusion='failure';
  s.checks[0].verifiedFailureKind='test_failure';
  s.checks[0].log='SECRET';
  const r=superviseAndDirect({queue:q,snapshots:[s]},{previousFingerprint:prev.star.fingerprint});
  assert.equal(r.star.report,'review_changed_evidence');
  assert.equal(r.superstar.recommendation,'inspect_draft_blocker');
  assert.ok(!JSON.stringify(r).includes('SECRET'));
});
test('approved evidence can never remove the current release hold',()=>{
  const s=snapshot(1);
  s.reviews=[{head,login:'reviewer',type:'User',state:'APPROVED',updatedAt:at}];
  const r=holding({queue:[task(1)],snapshots:[s]});
  assert.equal(r.star.evidence[0].decision,'review_ready');
  assert.equal(r.superstar.releaseHold,true);
});
test('invalid snapshots fail closed and do not notify',()=>{
  const r=superviseAndDirect({}, {previousFingerprint:'old'});
  assert.equal(r.star.status,'invalid_snapshot');
  assert.equal(r.star.report,'quiet');
  assert.equal(r.superstar.recommendation,'wait');
});
