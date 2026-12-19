import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createConsole,landmarks,plan,validatePreview} from './server.mjs';
const base='http://127.0.0.1:41880/world.html';
test('only an explicit disposable origin is allowed',()=>{
 assert.equal(validatePreview(base),base);
 for(const url of ['http://127.0.0.1:4173/world.html','http://127.0.0.1:4174/world.html','http://127.0.0.1:8088/world.html','http://127.0.0.1:3000/world.html','https://example.com/world.html','http://127.0.0.1:41880/world.html?x=1','http://user@127.0.0.1:41880/world.html'])assert.throws(()=>validatePreview(url));
});
test('priority plan has five groups and matrix is allowlisted',()=>{
 assert.equal(plan('chester','',base,'/tmp').length,5);
 assert.throws(()=>plan('matrix',';cmd',base,'/tmp'));
 assert.throws(()=>plan('shell','desktop-720p',base,'/tmp'));
 assert.deepEqual(plan('matrix','mobile',base,'/tmp')[0].args,['scripts/tgg-playtest-matrix.mjs','--base',base,'--out','/tmp','--profile','mobile']);
});
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'tgg-console-test-')),world=join(root,'world');await mkdir(join(world,'test'),{recursive:true});await mkdir(join(world,'scripts'));await writeFile(join(world,'package.json'),'{"type":"module"}');
 for(const group of landmarks)for(const f of group.files)await writeFile(join(world,f),"import test from 'node:test'; test('fixture',async()=>{await new Promise(r=>setTimeout(r,100));});");
 await writeFile(join(world,'scripts/tgg-playtest-matrix.mjs'),"import {writeFile} from 'node:fs/promises'; const out=process.argv[process.argv.indexOf('--out')+1]; const profile=process.argv[process.argv.indexOf('--profile')+1]; await writeFile(out+'/scorecard.json',JSON.stringify({version:1,inProgress:false,rows:['title','house','driving'].map(id=>({id,tier:'smoke',profile,status:'passed'}))}));");
 const app=await createConsole({world,preview:base,root:join(root,'receipts')});
 t.after(async()=>{await app.close();await rm(root,{recursive:true,force:true});});
 const html=await (await fetch(app.url)).text();const token=html.match(/name="tgg-token" content="([^"]+)/)[1];
 const post=(path,body,headers={})=>fetch(app.url+path,{method:'POST',headers:{origin:app.url,'content-type':'application/json','x-tgg-token':token,...headers},body:JSON.stringify(body)});
 const state=()=>fetch(app.url+'/api/state').then(r=>r.json());
 async function wait(){for(let i=0;i<200;i++){const s=await state();if(!s.active)return s.runs[0];await new Promise(r=>setTimeout(r,50));}throw Error('run did not finish');}
 return {app,world,post,state,wait};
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
 assert.equal((await f.post('/api/stop',{})).status,202);const x=await f.wait();assert.equal(x.phase,'cancelled');assert.equal(x.steps[0].status,'cancelled');assert.equal(x.steps[1].status,'queued');
});
