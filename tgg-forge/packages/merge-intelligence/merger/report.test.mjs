import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {inspectMerger,pins} from './report.mjs';
const c='c'.repeat(40), stale='d'.repeat(40);
function snapshot(){
  const inputs=Object.fromEntries(Object.entries(pins.pins).map(([n,p])=>[n,p.sha]));
  const check=(name,headSha,run)=>({name,headSha,baseSha:inputs.trunk,status:'pass',run});
  const components=Object.fromEntries(['stack','seat','sign'].map(k=>[k,{baseSha:inputs.trunk,
    checks:[check(pins.pins[k].check.name,inputs[k],pins.pins[k].check.run)]}]));
  return {schema:'tgg.merger.snapshot.v1',repository:pins.repository,live:{...inputs,combined:c},components,
    combination:{headSha:c,inputs,ancestry:true,exactBlobs:true,conflicts:false,checks:pins.combinedChecks.map(n=>check(n,c))}};
}
test('exact successful draft combination is compatible but cannot authorize release',()=>{
  const r=inspectMerger(snapshot());assert.equal(r.status,'compatible_for_exact_inputs');assert.equal(r.advisoryOnly,true);
  assert.equal(r.releaseAuthorized,false);assert.equal(r.independentReviewRequired,true);
  assert.ok(r.components.every(c=>c.releaseBlockers.includes('draft')&&c.releaseBlockers.includes('review_unknown')));
});
test('each changed trunk/stack/seat/sign pin or combined head invalidates previous evidence',()=>{
  for(const part of ['trunk','stack','seat','sign','combined']){
    const v=snapshot();v.live[part]=stale;
    assert.equal(inspectMerger(v).status,'blocked',part);
    if(part!=='combined'){const m=snapshot();m.combination.inputs[part]=stale;assert.equal(inspectMerger(m).status,'blocked',part);}
  }
});
test('conflict, missing conflict check, missing ancestry and blob mismatch all fail closed',()=>{
  for(const [k,v] of [['conflicts',true],['conflicts',undefined],['ancestry',false],['exactBlobs',false]]){
    const s=snapshot();s.combination[k]=v;assert.equal(inspectMerger(s).status,'blocked');
  }
});
test('each unsuccessful, stale, ambiguous or absent exact check blocks the result',()=>{
  for(const g of ['component','combined']){
    const mutate=fn=>{const s=snapshot();const checks=g==='component'?s.components.seat.checks:s.combination.checks;fn(checks);assert.equal(inspectMerger(s).status,'blocked',g);};
    for(const status of ['fail','pending','skipped','neutral','cancelled'])mutate(c=>{c[0].status=status;});
    mutate(c=>{c[0].headSha=stale;});mutate(c=>{c[0].baseSha=stale;});mutate(c=>c.shift());mutate(c=>c.push({...c[0]}));
  }
});
test('CLI emits a stable advisory receipt and rejects release switches',()=>{
  const run=(s,...opts)=>spawnSync(process.execPath,[fileURLToPath(new URL('./cli.mjs',import.meta.url)),...opts],{input:JSON.stringify(s),encoding:'utf8'});
  assert.equal(JSON.parse(run(snapshot(),'--json').stdout).releaseAuthorized,false);
  const stale=snapshot();stale.live.stack=null;
  assert.equal(run(stale).status,2);assert.equal(run(snapshot(),'--merge').status,1);
  assert.equal(run(snapshot(),'--approve').status,1);
});
