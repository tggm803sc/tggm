import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILES } from '../scripts/lib/playtest-scorecard.mjs';
import { mergeShards } from '../scripts/lib/merge-playtest-shards.mjs';
const profiles = Object.keys(PROFILES);
const expected = profiles.flatMap(profile=>Array.from({length:43},(_,i)=>({profile,id:String(i),tier:i<3?'smoke':'scene-bank',status:'untested'})));
const fixture = (all=true)=>Object.fromEntries(profiles.map(profile=>{
  const rows=expected.map(row=>({...row,status:row.profile===profile&&(all||row.tier==='smoke')?'passed':'untested'}));
  return [profile,{version:1,mode:all?'scene-bank':'smoke',inProgress:false,rows,summary:{passed:all?43:3,failed:0,untested:all?129:169}}];
}));
test('four complete shards produce 172 unique passes',()=>{
  const result=mergeShards(expected,fixture(),true);
  assert.equal(result.complete,true); assert.equal(result.report.summary.passed,172);
});
test('missing, duplicate, incomplete, or cross-profile rows cannot pass',()=>{
  for (const mutate of [
    s=>delete s.mobile,
    s=>s.mobile.rows.push(s.mobile.rows[0]),
    s=>s.mobile.inProgress=true,
    s=>s.mobile.rows[0].status='passed',
    s=>s.mobile.setupError='failed',
    s=>s.mobile.summary.passed=100,
  ]) { const s=fixture();mutate(s);assert.equal(mergeShards(expected,s,true).complete,false); }
});
test('a genuine failed row remains failed in merged evidence',()=>{
  const s=fixture();const r=s.mobile.rows.find(row=>row.profile==='mobile');r.status='failed';s.mobile.summary.passed--;s.mobile.summary.failed++;
  const result=mergeShards(expected,s,true);assert.equal(result.complete,false);assert.equal(result.report.summary.failed,1);
});
test('explicit smoke mode remains distinct',()=>{const result=mergeShards(expected,fixture(false),false);assert.equal(result.complete,true);assert.equal(result.report.summary.passed,12);assert.equal(result.report.summary.untested,160);});
