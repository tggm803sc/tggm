import assert from 'node:assert/strict';
import test from 'node:test';
import {digestSpec,checkSpec} from './spec-engine.mjs';
const revision='a'.repeat(40),artifactSha256='b'.repeat(64);
const spec={id:'tgg-beta',requirements:[
  {id:'g101',kind:'gameplay',check:'garage-resume'},
  {id:'b202',kind:'build',check:'desktop-package-smoke'},
  {id:'d303',kind:'decision',check:'scope-recorded'}
]};
const opts={revision,specSha256:digestSpec(spec),artifactSha256};
const packet=()=>({spec,evidence:spec.requirements.map(r=>({...r,revision,status:'pass',
  ref:'local-fixture',...(r.kind==='build'?{artifactSha256}:{})}))});
test('exact gameplay, product artifact and decision receipts match without approval',()=>{
  const r=checkSpec(packet(),opts);
  assert.equal(r.status,'pass');assert.equal(r.approved,false);
  assert.deepEqual(r.requirements.map(x=>x.result),['matched','matched','matched']);
  assert.match(r.scope,/Does not authenticate/);
  assert.equal(digestSpec({requirements:spec.requirements,id:spec.id}),opts.specSha256);
});
test('missing gameplay and unresolved decision stay on hold',()=>{
  const p=packet();p.evidence.shift();p.evidence[1].status='not-run';
  const r=checkSpec(p,opts);
  assert.equal(r.status,'hold');
  assert.deepEqual(r.requirements.map(x=>x.result),['missing-evidence','matched','not-run']);
});
test('wrong revision, wrong artifact and wrong decision check are separately reported',()=>{
  const p=packet();p.evidence[0].revision='e'.repeat(40);
  p.evidence[1].artifactSha256='e'.repeat(64);p.evidence[2].check='other-decision';
  assert.deepEqual(checkSpec(p,opts).requirements.map(x=>x.result),
    ['revision-mismatch','artifact-mismatch','check-mismatch']);
});
test('changing the spec, missing artifact pin or failed build cannot pass',()=>{
  const p=packet();p.spec={...spec,id:'other-id'};
  assert.equal(checkSpec(p,opts).requirements[0].result,'spec-digest-mismatch');
  const q=packet();assert.equal(checkSpec(q,{...opts,artifactSha256:undefined}).requirements[1].result,'missing-artifact-pin');
  q.evidence[1].status='fail';
  assert.equal(checkSpec(q,opts).requirements[1].result,'reported-failure');
});
test('duplicate and unexpected evidence fail closed',()=>{
  const p=packet();p.evidence.push({...p.evidence[0]},{...p.evidence[0],id:'extra'});
  const r=checkSpec(p,opts);assert.equal(r.status,'hold');
  assert.equal(r.requirements[0].result,'duplicate-evidence');
  assert.deepEqual(r.reasons,['unexpected-requirement-evidence']);
});
test('does not echo untrusted optional material or accept malformed IDs',()=>{
  const p=packet();assert.ok(!JSON.stringify(checkSpec(p,opts)).includes('local-fixture'));
  p.evidence[2].ref='private/secret.txt';
  assert.throws(()=>checkSpec(p,opts),/invalid-evidence/);
  assert.throws(()=>checkSpec(packet(),{...opts,revision:'main'}),/invalid-pinned-input/);
});
