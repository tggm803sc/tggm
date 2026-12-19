import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {permittedRequest} from './preview-worker.mjs';
import {spawn} from 'node:child_process';
import {initFixtureRepository} from './test-fixture.mjs';
import {createConsole,landmarks,plan,validatePreview,acquireLane,timeline} from './server.mjs';
const base='http://127.0.0.1:41880/world.html',build='1'.repeat(40);
test('only an explicit disposable origin is allowed',()=>{
 assert.equal(validatePreview(base),base);
 for(const url of ['http://127.0.0.1:4173/world.html','http://127.0.0.1:4174/world.html','http://127.0.0.1:8088/world.html','http://127.0.0.1:3000/world.html','https://example.com/world.html','http://127.0.0.1:41880/world.html?x=1','http://user@127.0.0.1:41880/world.html'])assert.throws(()=>validatePreview(url));
});
test('priority plan has five groups and matrix is allowlisted',()=>{
 assert.equal(plan('chester','',base,'/tmp').length,5);
 assert.throws(()=>plan('matrix',';cmd',base,'/tmp'));
 assert.throws(()=>plan('shell','desktop-720p',base,'/tmp'));
 assert.deepEqual(plan('landmark-browser',null,base,'/tmp','/world').map(s=>s.id),['annex-browser','walnut-browser']);
 assert.deepEqual(plan('matrix','mobile',base,'/tmp')[0].args,['scripts/tgg-playtest-matrix.mjs','--base',base,'--out','/tmp','--profile','mobile']);
});
async function fixture(t,{viewerFixture=false,enableLocalCoder=false,coderDependencies={}}={}){
 const root=await mkdtemp(join(tmpdir(),'tgg-console-test-')),world=join(root,'world');await initFixtureRepository(world);await mkdir(join(world,'test'),{recursive:true});await mkdir(join(world,'scripts'));await writeFile(join(world,'package.json'),'{"type":"module"}');
 for(const group of landmarks)for(const f of group.files)await writeFile(join(world,f),"import test from 'node:test'; test('fixture',async()=>{await new Promise(r=>setTimeout(r,100));});");
 await writeFile(join(world,'scripts/tgg-playtest-matrix.mjs'),"import {writeFile} from 'node:fs/promises'; const out=process.argv[process.argv.indexOf('--out')+1]; const profile=process.argv[process.argv.indexOf('--profile')+1]; await writeFile(out+'/scorecard.json',JSON.stringify({version:1,inProgress:false,rows:['title','house','driving'].map(id=>({id,tier:'smoke',profile,status:'passed'}))}));");
 let runner=spawn;
 if(viewerFixture){
  const worker=join(root,'fixture-viewer.mjs');
  await writeFile(worker,`import {writeFile} from 'node:fs/promises'; import {join} from 'node:path';
const out=process.argv[2];await writeFile(join(out,'live-1.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=','base64'));
process.send({type:'viewer-ready'});process.send({type:'viewer-frame',frame:1,filename:'live-1.png',at:new Date().toISOString(),cadence:null});
process.on('message',m=>{if(m.type==='stop')process.disconnect();if(m.type==='viewer-pause'||m.type==='viewer-resume')process.send({type:'viewer-state',paused:m.type==='viewer-pause'});});`);
  runner=(exe,args,opts)=>spawn(exe,args[0].endsWith('preview-worker.mjs')?[worker,args[3]]:args,opts);
 }
 const stateDir=join(root,'board');await mkdir(stateDir);
 const app=await createConsole({world,preview:base,root:join(root,'receipts'),stateDir,revision:()=>build,runner,enableLocalCoder,coderDependencies});
 t.after(async()=>{await app.close();await rm(root,{recursive:true,force:true});});
 const html=await (await fetch(app.url)).text();const token=html.match(/name="tgg-token" content="([^"]+)/)[1];
 const post=(path,body,headers={})=>fetch(app.url+path,{method:'POST',headers:{origin:app.url,'content-type':'application/json','x-tgg-token':token,...headers},body:JSON.stringify(body)});
 const state=()=>fetch(app.url+'/api/state').then(r=>r.json());
 async function wait(){for(let i=0;i<200;i++){const s=await state();if(!s.active)return s.runs[0];await new Promise(r=>setTimeout(r,50));}throw Error('run did not finish');}
 return {app,world,post,state,wait,root,stateDir};
}
test('actual subprocess test groups, single lane, failure receipts and cross-origin rejection',async t=>{
 const f=await fixture(t);
 assert.equal((await f.post('/api/run',{kind:'chester'},{origin:'http://example.com'})).status,403);
 assert.equal((await f.post('/api/run',{kind:'chester'},{'x-tgg-token':'invalid'})).status,403);
 assert.equal((await f.post('/api/run',{kind:'shell'})).status,400);
 await writeFile(join(f.world,landmarks[3].files[0]),"import test from 'node:test'; test('failure fixture',()=>{throw Error('planted failure')});");
 assert.equal((await f.post('/api/run',{kind:'chester'})).status,202);
 assert.equal((await f.post('/api/run',{kind:'chester'})).status,409);
 const report=await f.wait();assert.equal(report.phase,'failed');assert.equal(report.steps.filter(x=>x.status==='passed').length,4);assert.equal(report.steps[3].status,'failed');assert.match(report.log,/planted failure/);
});
test('matrix imports exact report and refuses false green without evidence',async t=>{
 const f=await fixture(t);assert.equal((await f.post('/api/run',{kind:'matrix',profile:'mobile'})).status,202);
 const x=await f.wait();assert.equal(x.phase,'passed');assert.equal(x.scorecard.rows.length,3);
 assert.equal((await fetch(f.app.url+'/evidence/'+x.id+'/scorecard.json')).status,200);
 await writeFile(join(f.world,'scripts/tgg-playtest-matrix.mjs'),'process.exit(0)');
 await f.post('/api/run',{kind:'matrix',profile:'mobile'});assert.equal((await f.wait()).phase,'failed');
});
test('stop cancels the running test lane without starting queued checks',async t=>{
 const f=await fixture(t);await writeFile(join(f.world,landmarks[0].files[0]),"setInterval(()=>{},1000);");
 await f.post('/api/run',{kind:'chester'});await new Promise(r=>setTimeout(r,100));
 assert.equal((await f.post('/api/stop',{runId:(await f.state()).active})).status,202);const x=await f.wait();assert.equal(x.phase,'cancelled');assert.equal(x.steps[0].status,'cancelled');assert.equal(x.steps[1].status,'queued');
});

test('preview network policy excludes live ports, external requests and private music',()=>{
 assert.equal(permittedRequest(base,base,true),true);
 assert.equal(permittedRequest('http://127.0.0.1:41880/assets/road.png',base),true);
 for(const target of ['http://127.0.0.1:4173/world.html','https://example.com/file','http://127.0.0.1:41880/music/track.mp3','http://127.0.0.1:41880/%6dusic/song','http://127.0.0.1:41880/track.wav','http://127.0.0.1:41880/music%2fsong'])assert.equal(permittedRequest(target,base),false,target);
 assert.equal(permittedRequest('http://127.0.0.1:41880/other.html',base,true),false);
});
test('shared lock is atomic across console instances, and only its owner releases it',async t=>{
 const f=await fixture(t);
 const other=await createConsole({world:f.world,preview:base,root:join(f.root,'other'),stateDir:f.stateDir,revision:()=>build});
 t.after(()=>other.close());
 const token=(await (await fetch(other.url)).text()).match(/name="tgg-token" content="([^"]+)/)[1];
 const otherPost=()=>fetch(other.url+'/api/run',{method:'POST',headers:{origin:other.url,'content-type':'application/json','x-tgg-token':token},body:JSON.stringify({kind:'chester'})});
 await writeFile(join(f.world,landmarks[0].files[0]),"setInterval(()=>{},1000);");
 await f.post('/api/run',{kind:'chester'});
 assert.equal((await otherPost()).status,409);
 const id=(await f.state()).active;
 assert.equal((await f.post('/api/take-back',{runId:'stale'})).status,409);
 assert.equal((await f.post('/api/take-back',{runId:id})).status,202);
 await f.wait();
 assert.equal((await f.state()).laneLocked,false);
 const release=await acquireLane(f.stateDir,{owner:'superstar',build});
 assert.equal((await otherPost()).status,409);await release();
});
test('autonomous route results and bug receipts are derived from actual test subprocess outcomes',async t=>{
 const f=await fixture(t);
 await writeFile(join(f.world,landmarks[3].files[0]),"import test from 'node:test'; test('failure fixture',()=>{throw Error('planted failure')});");
 assert.equal((await f.post('/api/run',{kind:'autonomous',profile:'desktop-720p'})).status,202);
 const r=await f.wait();assert.equal(r.phase,'failed');assert.equal(r.timeline.length,6);
 assert.deepEqual(r.timeline.map(s=>s.status),['passed','passed','passed','failed','passed','passed']);
 const state=await f.state();assert.ok(state.bugs.some(b=>b.runId===r.id&&b.title.includes('3v3 Basketball Court')));
 assert.equal(state.nativeF8,'unavailable');
 assert.equal((await f.post('/api/bug',{runId:'not-real',title:'bad'})).status,400);
 const resp=await f.post('/api/bug',{runId:r.id,title:'Manual observation',details:'Fixture note',repro:'Fixture steps',evidence:'../../secret.png'});
 assert.equal(resp.status,201);const bug=await resp.json();assert.equal(bug.evidence,null);
 assert.equal((await fetch(f.app.url+'/evidence/'+r.id+'/bug-'+bug.id+'.json')).status,200);
 assert.equal((await fetch(f.app.url+'/evidence/'+r.id+'/run-report.json')).status,200);
});
test('viewer capture and pause require an actual active worker; offline actions fail closed',async t=>{
 const f=await fixture(t);
 assert.equal((await f.post('/api/capture',{runId:'fake'})).status,409);
 assert.equal((await f.post('/api/viewer-pause',{runId:'fake'})).status,409);
 assert.equal((await f.post('/api/run',{kind:'native-f8',profile:'desktop-720p'})).status,400);
});

test('owned viewer IPC carries an actual fixture image, capture receipt, pause acknowledgement and revocation',async t=>{
 const f=await fixture(t,{viewerFixture:true});
 const response=await f.post('/api/run',{kind:'viewer'});assert.equal(response.status,202);const {id}=await response.json();
 async function until(predicate){for(let i=0;i<80;i++){const state=await f.state(),r=state.runs.find(x=>x.id===id);if(predicate(r,state))return r;await new Promise(r=>setTimeout(r,30));}throw Error('fixture IPC timeout');}
 const r=await until(r=>r?.viewer?.ready&&r.viewer.frame);
 assert.equal(r.viewer.frame.cadence,null); // No fabricated FPS
 assert.equal((await fetch(f.app.url+'/evidence/'+id+'/'+r.viewer.frame.filename)).headers.get('content-type'),'image/png');
 const capture=await f.post('/api/capture',{runId:id});assert.equal(capture.status,201);const c=await capture.json();assert.match(c.filename,/^capture-/);
 assert.equal((await f.post('/api/viewer-pause',{runId:id})).status,202);await until(r=>r.viewer.paused);
 assert.equal((await f.post('/api/viewer-resume',{runId:id})).status,202);await until(r=>!r.viewer.paused);
 const bug=await f.post('/api/bug',{runId:id,title:'Fixture evidence',evidence:c.filename});assert.equal(bug.status,201);assert.equal((await bug.json()).evidence,c.filename);
 assert.equal((await f.post('/api/take-back',{runId:id})).status,202);
 const stopped=await f.wait();assert.equal(stopped.phase,'cancelled');assert.equal(stopped.viewer.ready,false);
 assert.equal((await f.post('/api/capture',{runId:id})).status,409);
});

import {claimLane} from '../local-coder/tgg-coder.mjs';
const localModel='qwen2.5-coder:7b';
const validSmoke=()=>({type:'local-smoke',model:localModel,at:new Date().toISOString(),promptTokens:73,generatedTokens:7,requestedContext:8192,observedContext:8192,gpuNames:['Fixture GPU'],vramBytes:1234,totalBytes:1234,gpuOffload:'full',exactSmokeReply:true,finishReason:'stop',private:'must-not-return'});
test('local coder stays disabled by default; no inference or status action',async t=>{
 const f=await fixture(t);assert.equal((await f.state()).coder.enabled,false);
 assert.equal((await f.post('/api/coder-status',{model:localModel})).status,403);
 assert.equal((await f.post('/api/coder-verify',{model:localModel,confirmIdle:true})).status,403);
});
test('explicit local coder uses same GPU lane, rejects arbitrary requests and writes only structured receipt',async t=>{
 let requests=0,done;const held=new Promise(r=>{done=r;});let ready;const claimed=new Promise(r=>{ready=r;});let f;
 const coderDependencies={localStatus:async()=>({ollama:'fixture',installed:[{model:localModel,architectureContext:32768,private:'hidden'}],loaded:[],private:'hidden'}),localInfer:async ({dir,model,confirmIdle,verify})=>{
  assert.equal(model,localModel);assert.equal(confirmIdle,true);assert.equal(verify,true);requests++;const lane=await claimLane(dir,model);ready();await held;assert.equal(await lane.release(),true);return validSmoke();
 }};
 f=await fixture(t,{enableLocalCoder:true,coderDependencies});
 assert.equal((await f.post('/api/coder-status',{model:localModel})).status,200);assert.equal(JSON.stringify((await f.state()).coder.inventory).includes('hidden'),false);
 assert.equal((await f.post('/api/coder-verify',{model:localModel,confirmIdle:true},{origin:'https://malicious.invalid'})).status,403);
 for(const body of [{model:'unknown:cloud',confirmIdle:true},{model:localModel,confirmIdle:false},{model:localModel,confirmIdle:true,prompt:'arbitrary'}])assert.equal((await f.post('/api/coder-verify',body)).status,400);
 assert.equal(requests,0);
 const release=await acquireLane(f.stateDir,{owner:'superstar',build});assert.equal((await f.post('/api/coder-verify',{model:localModel,confirmIdle:true})).status,409);await release();
 assert.equal((await f.post('/api/coder-verify',{model:localModel,confirmIdle:true})).status,202);await claimed;
 let state;try{state=await f.state();assert.equal(state.coder.phase,'running');assert.equal(state.board.gpu.owner,'tgg-coder-local');assert.equal(state.board.gpu.build,null);assert.equal(state.laneLocked,true);
 assert.equal((await f.post('/api/run',{kind:'chester'})).status,409);assert.equal((await f.post('/api/coder-verify',{model:localModel,confirmIdle:true})).status,409);
 }finally{done();}for(let i=0;i<100;i++){state=await f.state();if(state.coder.phase!=='running')break;await new Promise(r=>setTimeout(r,10));}
 assert.equal(state.coder.phase,'verified');assert.equal(state.laneLocked,false);assert.equal(state.coder.receipt.promptTokens,73);assert.equal('private' in state.coder.receipt,false);
 const receiptFiles=(await readdir(f.app.root)).filter(x=>x.startsWith('local-coder-'));assert.equal(receiptFiles.length,1);assert.deepEqual(JSON.parse(await readFile(join(f.app.root,receiptFiles[0]),'utf8')),state.coder.receipt);assert.equal(requests,1);
});
test('incomplete or failed local inference never produces a verified receipt',async t=>{
 const f=await fixture(t,{enableLocalCoder:true,coderDependencies:{localInfer:async()=>({...validSmoke(),exactSmokeReply:false})}});
 await f.post('/api/coder-verify',{model:localModel,confirmIdle:true});let state;
 for(let i=0;i<100;i++){state=await f.state();if(state.coder.phase!=='running')break;await new Promise(r=>setTimeout(r,10));}
 assert.equal(state.coder.phase,'blocked');assert.equal(state.coder.receipt,null);
});

test('inconsistent GPU allocation is rejected instead of showing full offload',async t=>{
 const f=await fixture(t,{enableLocalCoder:true,coderDependencies:{localInfer:async()=>({...validSmoke(),vramBytes:0})}});
 await f.post('/api/coder-verify',{model:localModel,confirmIdle:true});let state;
 for(let i=0;i<100;i++){state=await f.state();if(state.coder.phase!=='running')break;await new Promise(r=>setTimeout(r,10));}
 assert.equal(state.coder.phase,'blocked');assert.equal(state.coder.receipt,null);
});

test('nested TEMP Git checkout cannot confuse the isolated fixture boundary or weaken production guard',async t=>{
 const root=await mkdtemp(join(tmpdir(),'tgg-console-ancestor-git-'));let app;
 t.after(async()=>{await app?.close();await rm(root,{recursive:true,force:true});});
 // Deliberately reproduce a Git checkout surrounding TEMP, then make a nested
 // synthetic repository exactly as the Windows browser fixtures now do.
 await initFixtureRepository(root);const world=join(root,'world');await initFixtureRepository(world);
 await writeFile(join(world,'package.json'),'{"type":"module"}');const stateDir=join(root,'board');await mkdir(stateDir);
 app=await createConsole({world,preview:base,stateDir,root:join(root,'evidence'),revision:()=>build});
 assert.equal((await fetch(app.url+'/api/state')).status,200);
 const inside=join(world,'..private');await mkdir(inside);
 await assert.rejects(createConsole({world,preview:base,stateDir:inside,root:join(root,'reject-evidence'),revision:()=>build}),/outside the World checkout/);
 await assert.rejects(createConsole({world,preview:base,stateDir:root,root:join(root,'reject-parent'),revision:()=>build}),/outside the World checkout/);
});
