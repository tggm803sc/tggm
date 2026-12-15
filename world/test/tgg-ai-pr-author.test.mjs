import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {test} from 'node:test';
import {GARAGE_FINISH_PATH as file,GARAGE_TESTS as checks,proposeSourceChange} from '../src/production/garage-code-worker.mjs';
import {propose,snapshot} from '../scripts/tgg-ai-pr-author.mjs';
const h=b=>createHash('sha256').update(b).digest('hex');
const j=o=>Buffer.from(JSON.stringify(o));
const repository='tggm803sc/tggm',task='finish-test',branch='dot/tgg-ai-author/tggm803sc/'+task;
const baseBranch='dot/tgg-garage-code-worker';
const now=Date.parse('2026-12-14T12:10:00Z');
const values={floorTone:130,lightPool:13,doorwayLift:8};

async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'tgg-author-'));
  t.after(()=>rm(dir,{force:true,recursive:true}));
  const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8'});
  git('init','-q');git('config','user.email','fixture@example.invalid');git('config','user.name','Fixture');
  git('remote','add','origin','https://github.com/'+repository+'.git');
  await mkdir(dirname(join(dir,file)),{recursive:true});
  const before='const tone=129+stone+float+cured-tread-drip+practical*12+doorway*7;\n';
  await writeFile(join(dir,file),before);
  git('add',file);git('commit','-qm','base');
  const base=git('rev-parse','HEAD').trim();
  await writeFile(join(dir,file),proposeSourceChange(before,JSON.stringify(values)).content);
  const patch=Buffer.from(git('diff','--no-ext-diff','--no-textconv','--',file));
  git('add',file);git('commit','-qm','candidate');
  const head=git('rev-parse','HEAD').trim();
  git('update-ref','refs/remotes/origin/'+baseBranch,base);git('update-ref','refs/remotes/origin/'+branch,head);
  const receiptBytes=j({base,model:'fixture-only',values,changed:[file],checks,status:'tested-review-only',pushed:false,published:false});
  const shared={repository,task,base,head,branch,receiptSha256:h(receiptBytes),patchSha256:h(patch),expiresAt:'2026-12-14T12:20:00Z'};
  const a={schema:'tgg.pr-author.owner.v1',owner:'tggm803sc',operation:'propose-draft-only',baseBranch,scope:[file],issuedAt:'2026-12-14T12:00:00Z',...shared};
  const e={...shared,schema:'tgg.pr-author.independent.v1',result:'passed',status:'complete',
    checks:checks.map(name=>({name,head,outcome:'passed'})),runId:'12',jobId:'34',artifactId:'56',artifactSha256:'a'.repeat(64),
    observedBase:base,observedHead:head,openPullRequests:0,issuedAt:'2026-12-14T12:05:00Z'};
  const gitSnapshot=await snapshot(dir,a);
  const input=(approval=a,evidence=e,over={})=>{
    const approvalBytes=j(approval),evidenceBytes=j(evidence);
    return {approvalBytes,approvalDigest:h(approvalBytes),evidenceBytes,evidenceDigest:h(evidenceBytes),receiptBytes,patch,gitSnapshot,now,...over};
  };
  return {a,e,input,gitSnapshot,git,dir};
}
test('actual isolated Git diff matches exact worker scope and returns draft JSON only',async t=>{
  const {input}=await fixture(t);
  const p=propose(input());assert.equal(p.request.draft,true);assert.equal(p.request.head,branch);
  assert.match(p.request.body,/AI-assisted/);assert.equal(p.wroteRemote,false);assert.equal(p.apiCalls,0);
});
test('stale approval, altered verifier digest, or nonpassing checks block',async t=>{
  const {a,e,input}=await fixture(t);
  assert.throws(()=>propose(input(a,e,{now:now+3600000})),/stale/);
  assert.throws(()=>propose(input(a,e,{evidenceDigest:'b'.repeat(64)})),/digest mismatch/);
  assert.throws(()=>propose(input(a,{...e,result:'unknown'})),/passed/);
  assert.throws(()=>propose(input(a,{...e,checks:[{name:checks[0],head:a.base,outcome:'passed'}]})));
});
test('extra scope, no diff, and mutation fields cannot be authored',async t=>{
  const {a,e,input,gitSnapshot}=await fixture(t);
  assert.throws(()=>propose(input({...a,scope:[file,'README.md']})),/scope/);
  assert.throws(()=>propose(input(a,e,{gitSnapshot:{...gitSnapshot,changed:''}})));
  assert.throws(()=>propose(input({...a,merge:true})),/unexpected/);
  assert.throws(()=>propose(input({...a,baseBranch:'main'})));
  assert.throws(()=>propose(input({...a,operation:'approve'})));
});
test('wrong owner branch, unknown uniqueness, or moved ref blocks',async t=>{
  const {a,e,input,git,dir}=await fixture(t);
  assert.throws(()=>propose(input({...a,branch:'star/other'})));
  assert.throws(()=>propose(input(a,{...e,openPullRequests:1})),/existing/);
  git('update-ref','refs/remotes/origin/'+branch,a.base);
  await assert.rejects(snapshot(dir,a),/observed head moved/);
});
test('a replaced patch, file mode, or changed parent cannot be authored',async t=>{
  const {a,e,input,gitSnapshot}=await fixture(t);
  assert.throws(()=>propose(input(a,e,{patch:Buffer.from('tampered')})));
  assert.throws(()=>propose(input(a,e,{gitSnapshot:{...gitSnapshot,headMode:'120000'}})));
  assert.throws(()=>propose(input(a,e,{gitSnapshot:{...gitSnapshot,parents:[a.base,a.head]}})),/one isolated commit/);
});
