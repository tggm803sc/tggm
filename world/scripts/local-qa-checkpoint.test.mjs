import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareLocalQaRequest, QUEUE_RECIPE, runApprovedLocalQueue, runNextLocalQa } from './local-qa-checkpoint.mjs';

const PINS=Object.freeze({requestId:'owner-fixture-only',buildId:'a'.repeat(40),entrySha256:'b'.repeat(64),recipe:QUEUE_RECIPE,url:'http://127.0.0.1:4299/world.html'});
const moduleURL=new URL('./local-qa-checkpoint.mjs',import.meta.url).href;
const readPin=async()=>PINS.entrySha256;
function states(receipt){return receipt.rows.map(row=>row.state);}
async function temp(t){
 const path=await mkdtemp(join(tmpdir(),'tgg-checkpoint-fixture-'));
 t.after(()=>rm(path,{recursive:true,force:true}));return path;
}
const subprocessFixture=String.raw`
const [moduleURL, root, pinsJSON, flavor]=process.argv.slice(1);
const {runNextLocalQa}=await import(moduleURL);
const fs=await import('node:fs/promises');
const pins=JSON.parse(pinsJSON);
const seen=[];
const result=await runNextLocalQa(root,pins,{
 verify:async()=>pins.entrySha256,
 execute:async(task)=>{
  seen.push(task.id);
  if(flavor==='crash')await fs.writeFile(root+'/entered-running','synthetic only');
  if(flavor==='crash')await new Promise(()=>{setInterval(()=>{},10000);});
  return {code:flavor==='fail'?1:0};
 },
});
console.log(JSON.stringify({result,seen}));
`;
const child=(root,flavor)=>spawn(process.execPath,['--input-type=module','-e',subprocessFixture,moduleURL,root,JSON.stringify(PINS),flavor],{
 stdio:['ignore','pipe','pipe'],env:{},shell:false,
});
async function one(root,flavor='pass'){
 const proc=child(root,flavor);let output='',errors='';
 proc.stdout.on('data',chunk=>{output+=chunk;});proc.stderr.on('data',chunk=>{errors+=chunk;});
 const [code,signal]=await once(proc,'close');
 assert.equal(code,0,errors||signal);return JSON.parse(output);
}
const outcome=async(root,options={})=>runNextLocalQa(root,PINS,{verify:readPin,execute:()=>assert.fail('fixture should not execute a job'),...options});

test('request persists, fresh process advances only one unfinished task, terminal restart never replays',async t=>{
 const root=await temp(t);
 await assert.rejects(()=>prepareLocalQaRequest(root,PINS),{code:'owner-approval-required'});
 assert.deepEqual(states(await prepareLocalQaRequest(root,PINS,{ownerApproved:true})),['pending','pending','pending']);
 await assert.rejects(()=>prepareLocalQaRequest(root,PINS,{ownerApproved:true}),{code:'request-exists'});
 const first=await one(root),second=await one(root),third=await one(root),done=await one(root);
 assert.deepEqual(first.seen,['018-richburg-north']);
 assert.deepEqual(second.seen,['018-richburg-south']);
 assert.deepEqual(third.seen,['chester-market-keyboard']);
 assert.deepEqual(done.seen,[]);
 assert.deepEqual(states(first.result),['pass','pending','pending']);
 assert.deepEqual(states(second.result),['pass','pass','pending']);
 assert.deepEqual(states(done.result),['pass','pass','pass']);
 assert.equal(done.result.buildId,PINS.buildId);assert.equal(done.result.recipe,PINS.recipe);
 assert.equal(done.result.outcome,'pass');
});

test('terminal failure is retained and never replayed on restart',async t=>{
 const root=await temp(t);
 await prepareLocalQaRequest(root,PINS,{ownerApproved:true});
 const first=await one(root,'fail');
 assert.deepEqual(states(first.result),['fail','pending','pending']);
 await one(root);const third=await one(root);const done=await one(root);
 assert.deepEqual(states(third.result),['fail','pass','pass']);
 assert.equal(done.result.outcome,'fail');assert.deepEqual(done.seen,[]);
});

test('different build, entry, recipe and an occupied lock fail closed before any task',async t=>{
 const root=await temp(t);
 await prepareLocalQaRequest(root,PINS,{ownerApproved:true});
 await assert.rejects(()=>runNextLocalQa(root,{...PINS,buildId:'c'.repeat(40)}),{code:'stale-checkpoint'});
 await assert.rejects(()=>runNextLocalQa(root,{...PINS,recipe:'c'.repeat(64)}),{code:'unapproved-pins'});
 await assert.rejects(()=>outcome(root,{verify:async()=> 'c'.repeat(64)}),{code:'stale-entry'});
 await writeFile(join(root,'checkpoint.lock'),'fixture-other-writer');
 await assert.rejects(()=>outcome(root),{code:'checkpoint-locked'});
 const data=JSON.parse(await readFile(join(root,'checkpoint.json'),'utf8'));
 assert.deepEqual(states(data),['pending','pending','pending']);
});

test('explicit Stop leaves the started job incomplete and denies an inferred retry',async t=>{
 const root=await temp(t), ctl=new AbortController();
 await prepareLocalQaRequest(root,PINS,{ownerApproved:true});
 const stopped=await runNextLocalQa(root,PINS,{verify:readPin,signal:ctl.signal,execute:async()=>{
  ctl.abort(new Error('explicit owner Stop'));return {code:0};
 }});
 assert.equal(stopped.outcome,'incomplete');assert.deepEqual(states(stopped),['incomplete','pending','pending']);
 assert.equal(stopped.rows[0].exitCode,null);assert.equal(stopped.rows[0].reason,'user-cancelled');
 await assert.rejects(()=>outcome(root),{code:'uncertain-prior-attempt'});
});

test('process crash preserves running checkpoint and blocks on retained lease, not a silent retry',async t=>{
 const root=await temp(t);
 await prepareLocalQaRequest(root,PINS,{ownerApproved:true});
 const proc=child(root,'crash');
 const ended=once(proc,'close');
 t.after(()=>{if(proc.exitCode===null&&!proc.signalCode)proc.kill('SIGKILL');});
 const limit=Date.now()+4000;
 while(Date.now()<limit){
  try{await access(join(root,'entered-running'));break;}catch{await new Promise(r=>setTimeout(r,20));}
 }
 await access(join(root,'entered-running'));
 const whileRunning=JSON.parse(await readFile(join(root,'checkpoint.json'),'utf8'));
 assert.deepEqual(states(whileRunning),['running','pending','pending']);
 await assert.rejects(()=>outcome(root),{code:'checkpoint-locked'});
 assert.equal(proc.kill('SIGKILL'),true);
 assert.equal((await ended)[1],'SIGKILL');
 await assert.rejects(()=>outcome(root),{code:'checkpoint-locked'});
 assert.deepEqual(states(JSON.parse(await readFile(join(root,'checkpoint.json'),'utf8'))),['running','pending','pending']);
});

test('a single owner-started local drain carries the remaining recipe to terminal and stops',async t=>{
 const root=await temp(t);await prepareLocalQaRequest(root,PINS,{ownerApproved:true});
 await one(root);
 const seen=[];
 const done=await runApprovedLocalQueue(root,PINS,{verify:readPin,execute:async task=>{seen.push(task.id);return {code:0};}});
 assert.deepEqual(seen,['018-richburg-south','chester-market-keyboard']);
 assert.equal(done.outcome,'pass');
});
