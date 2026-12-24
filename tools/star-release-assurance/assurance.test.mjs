import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {manifest,branch,hash,allowedPath,validateClaim,baselineReceipt,evaluateBrowser,validateProbe,
  compareProbes,qaFixtureId,auditRecovery,readiness} from './assurance.mjs';

const raw=readFileSync(new URL('./fixtures/run14-scorecard.json',import.meta.url));
const head=manifest.baseline.candidate_sha, other='a'.repeat(40);
const actual=()=>JSON.parse(raw);
const receipt=()=>baselineReceipt();
const synthetic=(mutate=()=>{})=>{const score=actual();mutate(score);const bytes=Buffer.from(JSON.stringify(score));return [bytes,{...receipt(),scorecard_sha256:hash(bytes)}];};
const check=(mutate,pattern)=>assert.throws(()=>evaluateBrowser(...synthetic(mutate),head),pattern);
const claim={worker:'star-release-assurance',branch,baseSha:head,paths:['tools/star-release-assurance/report.mjs','.github/workflows/star-release-assurance.yml']};

test('101: dedicated branch and only unique additive paths accepted',()=>assert.equal(validateClaim(claim),true));
test('101: protected branches and existing gameplay paths rejected',()=>{
  for(const b of ['main','master','codex/tgg-world-master-2027','codex/tgg-world-hosted-matrix-172-20261223']) assert.throws(()=>validateClaim({...claim,branch:b}));
  for(const p of ['game/unreal/a.cpp','world/src/world/game/a.js','tools/star-release-assurance/../bad','tools/star-release-assurance/a/../../save','tools/star-release-assurance-other/a','.github/workflows/deploy.yml','.github/workflows/star-release-assurance.yml/foo']) assert.equal(allowedPath(p),false);
});
test('102: actual Run 14 raw artifact verifies 172/172 and all four lanes',()=>{
  assert.equal(hash(raw),manifest.baseline.scorecard_sha256);
  const r=evaluateBrowser(raw,receipt(),head);
  assert.deepEqual(r.summary,{passed:172,failed:0,untested:0});
  assert.equal(r.complete,true); assert.equal(r.passPercent,100);
  for (const p of Object.values(r.byProfile)) assert.deepEqual(p,{passed:43,failed:0,untested:0});
});
test('103: strict disposable parity probe and separate engine commits',()=>{
  const web={version:1,scope:'disposable-qa',engine:'browser',commit:head,scene:'scene-family-home',revision:1,position:{x:1,y:2,z:3},objects:['bed','lamp']};
  const native={...web,engine:'unreal',commit:other,objects:['lamp','bed']};
  assert.equal(compareProbes(web,native,{browserSha:head,nativeSha:other}),true);
  assert.throws(()=>compareProbes(web,{...native,position:{x:3,y:2,z:1}},{browserSha:head,nativeSha:other}));
  assert.throws(()=>compareProbes(web,native,{browserSha:head,nativeSha:head}));
  for(const p of [{...web,scope:'career-save'},{...web,extra:true},{...web,position:{x:Infinity,y:2,z:3}},{...web,objects:['bed','bed']},{...web,objects:['../file']}]) assert.throws(()=>validateProbe(p));
});
test('104: failed and untested checks reported by name and profile',()=>{
  const [bytes,r]=synthetic(s=>{s.rows[0].status='failed';s.rows[1].status='untested';s.summary={passed:170,failed:1,untested:1};});
  const result=evaluateBrowser(bytes,{...r,conclusion:'failure'},head);
  assert.equal(result.complete,false); assert.equal(result.regressions.length,2);
  assert.deepEqual(result.regressions[0],{profile:'tv-1080p',id:'title',status:'failed'});
  assert.equal(result.passPercent,98.84);
});
test('104: duplicate row cannot conceal missing check',()=>check(s=>s.rows[1]=s.rows[0],/duplicate/));
test('104: shortened or substituted check cannot pass',()=>{
  check(s=>s.rows.pop(),/172 rows/);
  check(s=>s.rows[0].id='not-a-real-check',/unknown/);
  check(s=>s.rows[0].scene='wrong-scene',/altered/);
  check(s=>s.rows[0].tier='wrong-tier',/altered/);
});
test('104: mismatched totals, smoke-only, and incomplete report cannot pass',()=>{
  check(s=>s.summary.passed=171,/totals/);
  check(s=>s.mode='smoke',/incomplete/);
  check(s=>s.inProgress=true,/incomplete/);
  check(s=>s.setupError='crash',/incomplete/);
});
test('105: historical evidence bound to exact candidate and bytes',()=>{
  assert.throws(()=>evaluateBrowser(raw,receipt(),other),/stale/);
  assert.throws(()=>evaluateBrowser(Buffer.concat([raw,Buffer.from(' ')]),receipt(),head),/corrupt/);
  for(const r of [{...receipt(),run_id:0},{...receipt(),repository:'other/repo'},{...receipt(),artifact_id:0},{...receipt(),status:'in_progress'},{...receipt(),scorecard_sha256:receipt().zip_sha256}]) assert.throws(()=>evaluateBrowser(raw,r,head));
  assert.equal(evaluateBrowser(raw,{...receipt(),conclusion:'failure'},head).complete,false);
});
test('106: no duplicate worker, branch, or parent/child path claims',()=>{
  const competitor={worker:'cline',branch:'cline/native',paths:['game/unreal/']};
  assert.equal(validateClaim(claim,[competitor]),true);
  for(const rival of [{...competitor,branch},{...competitor,worker:claim.worker},{...competitor,paths:['tools/']},{...competitor,paths:['TOOLS/STAR-RELEASE-ASSURANCE/REPORT.MJS']}]) assert.throws(()=>validateClaim(claim,[rival]));
});
const event=(type,at,over={})=>({type,at,owner:'worker-a',fence:1,step:'build',...over});
const start=()=>event('claim',0,{leaseUntil:10});
test('107: crash takeover after lease expiry, resumes step with fresh fence',()=>{
  const out=auditRecovery([start(),event('failure',1),event('claim',10,{owner:'worker-b',fence:2,leaseUntil:20}),event('complete',11,{owner:'worker-b',fence:2,receiptSha256:'a'.repeat(64)})]);
  assert.deepEqual(out,{state:'complete',step:'build',fence:2,retries:1,owner:'worker-b'});
});
test('107: early takeover, old fence, stale owner, and restart rejected',()=>{
  for(const e of [event('claim',9,{owner:'worker-b',fence:2,leaseUntil:20}),event('claim',10,{fence:1,leaseUntil:20}),event('claim',10,{fence:2,step:'start',leaseUntil:20}),event('failure',10)]) assert.throws(()=>auditRecovery([start(),e]));
  assert.throws(()=>auditRecovery([start(),event('claim',10,{owner:'worker-b',fence:2,leaseUntil:20}),event('failure',11)]),/stale writer/);
});
test('107: retries bounded across takeovers and blocked is sticky',()=>{
  const events=[start(),event('failure',1),event('claim',10,{owner:'worker-b',fence:2,leaseUntil:20}),event('failure',11,{owner:'worker-b',fence:2})];
  assert.equal(auditRecovery(events,2).state,'blocked');
  assert.throws(()=>auditRecovery([...events,event('claim',21,{owner:'worker-c',fence:3,leaseUntil:30})],2),/terminal/);
  assert.throws(()=>auditRecovery([start(),event('complete',1)]),/digest/);
});
test('107: heartbeat only extends current live lease; monotonic timestamps',()=>{
  assert.equal(auditRecovery([start(),event('heartbeat',9,{leaseUntil:20}),event('failure',12)]).retries,1);
  assert.throws(()=>auditRecovery([start(),event('heartbeat',9,{leaseUntil:8})]));
  assert.throws(()=>auditRecovery([start(),event('failure',2),event('failure',1)]));
});
test('108: fixture IDs are generated, not caller-controlled save paths',()=>{
  assert.equal(qaFixtureId('session-1'),'tgg-qa-session-1');
  for(const p of ['../career','C:\\Users\\save','/tmp/save','save.json','x:stream','CON','nul','com1','a\\b','a/b','', 'a'.repeat(81)]) assert.throws(()=>qaFixtureId(p));
});
test('109: synthetic viewport definitions are pinned and never physical proof',()=>{
  check(s=>s.physicalDevicesTested=true,/scope/);
  check(s=>s.profiles.mobile.width=412,/profile definition/);
  check(s=>delete s.profiles.xbox,/profiles/);
  assert.equal(evaluateBrowser(raw,receipt(),head).scope,'synthetic-browser');
});
test('110: stale historic evidence does not turn current candidate green; no release authorization',()=>{
  const r=evaluateBrowser(raw,receipt(),head);
  assert.equal(readiness(other,r).gates.browser,'PENDING');
  const current=readiness(head,r);
  assert.equal(current.gates.browser,'PASS'); assert.equal(current.release,'HOLD');
  for (const gate of ['nativeGameplay','androidPhysical','tvPhysical','xboxPhysical','exit65ContinuousTravel','personalSaveIsolationRuntime']) assert.equal(current.gates[gate],'PENDING');
});
