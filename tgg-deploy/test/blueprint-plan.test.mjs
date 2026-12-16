import test from 'node:test';
import assert from 'node:assert/strict';
import { renderBlueprint } from '../blueprint-plan.mjs';
const sha='a'.repeat(40), artifact='b'.repeat(64);
const policy={schema:'tgg.deploy.pipeline.v2',authority:'TGG',
  targets:[{id:'tgg-native-site'},{id:'tgg-project-apps'}],
  safety:{automaticCloudApply:false,automaticProductionPromotion:false}};
const job={id:'test-job',kind:'qa-workflow',template:'tgg-build-qa',repository:'tggm803sc/tggm',revision:sha};
const site={id:'game',kind:'static-service',template:'tgg-game-preview',repository:'tggm803sc/tggm',revision:sha,dependsOn:[job.id]};
const receipt=serviceId=>({serviceId,revision:sha,checksPassed:true,artifactSha256:artifact});
const plan=(services,receipts)=>renderBlueprint({schema:'tgg.deploy.blueprint.v1',services,receipts},policy);
test('targets and prerequisites come from TGG Deploy, and a green plan remains review-only',()=>{
  const p=plan([site,job],[receipt(job.id),receipt(site.id)]);
  assert.deepEqual(p.services.map(x=>x.id),[job.id,site.id]);
  assert.equal(p.services[1].target,'tgg-native-site');
  assert.equal(p.services[1].artifactSha256,artifact);
  assert.equal(p.status,'PLAN_ONLY');
  assert.equal(p.applyExecuted,false);
  assert.equal(p.productionPromoted,false);
});
test('stale job evidence holds the dependent service and the receipt is not promoted',()=>{
  const p=plan([site,job],[{...receipt(job.id),revision:'c'.repeat(40)},receipt(site.id)]);
  assert.equal(p.status,'HELD');
  assert.equal(p.services[0].blockers[0].code,'STALE_RECEIPT');
  assert.equal(p.services[1].blockers[0].code,'DEPENDENCY_HELD');
  assert.equal(p.services[1].artifactSha256,null);
});
test('missing and failed checks are different findings',()=>{
  assert.equal(plan([job],[]).services[0].blockers[0].code,'NO_RECEIPT');
  assert.equal(plan([job],[{...receipt(job.id),checksPassed:false}]).services[0].blockers[0].code,'CHECKS_FAILED');
});
test('scope forbids arbitrary commands, environments, listeners, and provider inputs',()=>{
  for (const extra of [{run:'test all'},{env:{}},{port:1234},{provider:'external'},{token:'not-a-token'}]) {
    assert.throws(()=>plan([{...job,...extra}],[]));
  }
  assert.throws(()=>plan([{...job,repository:'other/owner'}],[]));
  assert.throws(()=>plan([{...job,template:'constructor'}],[]));
});
test('unknown dependencies, cycles, and duplicate receipts reject the blueprint',()=>{
  assert.throws(()=>plan([site],[]));
  assert.throws(()=>plan([site,{...job,dependsOn:[site.id]}],[]));
  assert.throws(()=>plan([job],[receipt(job.id),receipt(job.id)]));
});
test('policy must stay review-only',()=>{
  assert.throws(()=>renderBlueprint({schema:'tgg.deploy.blueprint.v1',services:[job]},
    {...policy,safety:{...policy.safety,automaticCloudApply:true}}));
});
