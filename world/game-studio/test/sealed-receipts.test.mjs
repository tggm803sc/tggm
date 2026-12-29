import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,webcrypto} from 'node:crypto';
import {createServer} from 'node:http';
import {SEALED_FILES,SEALED_MANIFEST,SEALED_ROUTE,SEALED_HEADER,SEALED_VALUE,parseSealedManifest,parseSealedResponse,readSealedReceipts} from '../src/sealed-receipts-domain.mjs';
import {createSealedReviewProvider,sendSealedReceiptResponse} from '../../scripts/sealed-review-receipts.mjs';
const sha=c=>c.repeat(40),hash=x=>createHash('sha256').update(x).digest('hex'),now=()=>Date.now();
const item=(id,state,proof=null)=>({id,kind:'walkthrough',title:'Synthetic independent '+id,state,evidence:'Fixture only; not an uninterrupted route.',proof});
async function fixture(){
 const root=await mkdtemp(join(tmpdir(),'sealed-review-fixture-')),dir=join(root,'evidence');await mkdir(dir);
 const build=JSON.stringify({sourcePR:77,commit:sha('b'),runtimeBuiltFrom:sha('c'),mode:'family-house-qa',qaSaveKey:'tgg-world:qa:family-house:saves:v1',regularSaveKey:'tgg-world:saves:v1',noInstall:true,separatePreview:true});
 const upper=JSON.stringify({schema:'tgg.game-studio.review-feed.v1',sha:sha('a'),pr:77,updatedAt:new Date(now()-5000).toISOString(),items:[item('upper','blocked')]});
 const lower=JSON.stringify({schema:'tgg.game-studio.review-feed.v1',sha:sha('b'),pr:77,updatedAt:new Date(now()-2000).toISOString(),items:[item('lower','passed',{renderedFrames:10,saveIsolation:true,route:'Independent lower fixture'})]});
 const files={upper,lower};
 const manifest={schema:SEALED_MANIFEST,sourcePR:77,packageCommit:sha('b'),runtimeBuiltFrom:sha('c'),packageSha256:'f'.repeat(64),buildSha256:hash(build),buildBytes:Buffer.byteLength(build),receipts:Object.entries(files).map(([id,raw])=>({id,sha:id==='upper'?sha('a'):sha('b'),sha256:hash(raw),bytes:Buffer.byteLength(raw)}))};
 const raw=JSON.stringify(manifest);
 await writeFile(join(root,'BUILD.json'),build);
 await writeFile(join(dir,'review-receipts-manifest.json'),raw);
 for(const [id,body] of Object.entries(files))await writeFile(join(dir,SEALED_FILES[id]),body);
 return {root,dir,files,manifest,raw,provider:createSealedReviewProvider({packageRoot:root,manifestSha256:hash(raw)})};
}
test('cross-revision upper/lower separate, sealed hashes and exact HTTP + browser validation',async()=>{
 const f=await fixture();
 const server=createServer((req,res)=>sendSealedReceiptResponse(req,res,{provider:f.provider,origin:'http://127.0.0.1:47831'}));
 try{
  const result=await f.provider.snapshot();assert.equal(result.receipts.length,2);
  const raw=JSON.stringify(result),parsed=parseSealedResponse(raw);
  assert.equal(parsed.snapshots[0].sha,sha('a'));assert.equal(parsed.snapshots[0].rows[0].state,'blocked');
  assert.equal(parsed.snapshots[1].sha,sha('b'));assert.equal(parsed.snapshots[1].rows[0].state,'passed');
  assert.notEqual(parsed.snapshots[0].source,parsed.snapshots[1].source);
  const fetcher=async(path,opt)=>{assert.equal(path,SEALED_ROUTE);assert.equal(opt.credentials,'omit');assert.equal(opt.redirect,'error');assert.equal(opt.headers[SEALED_HEADER],SEALED_VALUE);return new Response(raw,{headers:{'content-type':'application/json','content-length':Buffer.byteLength(raw)}})};
  assert.equal((await readSealedReceipts('http://127.0.0.1:47831',{subtle:webcrypto.subtle,fetcher})).snapshots.length,2);
  await assert.rejects(()=>readSealedReceipts('https://example.test',{subtle:webcrypto.subtle,fetcher}));
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const url='http://127.0.0.1:'+server.address().port;
  const headers={'sec-fetch-site':'same-origin',[SEALED_HEADER]:SEALED_VALUE};
  const r=await fetch(url+SEALED_ROUTE,{headers});assert.equal(r.status,200);assert.equal((await r.json()).receipts.length,2);
  assert.equal((await fetch(url+SEALED_ROUTE+'?file=unrelated',{headers})).status,403);
  assert.equal((await fetch(url+SEALED_ROUTE,{headers:{...headers,origin:'https://example.test'}})).status,403);
  assert.equal((await fetch(url+SEALED_ROUTE,{headers:{...headers,'sec-fetch-site':'cross-site'}})).status,403);
  assert.equal((await fetch(url+SEALED_ROUTE,{headers:{...headers,cookie:'fixture=1'}})).status,403);
  assert.equal((await fetch(url+SEALED_ROUTE,{method:'POST',headers})).status,403);
  assert.equal((await fetch(url+SEALED_ROUTE)).status,403);
  // A changed receipt never silently replaces the pinned evidence.
  await writeFile(join(f.dir,SEALED_FILES.upper),f.files.upper.replace('blocked','running'));
  assert.equal((await fetch(url+SEALED_ROUTE,{headers})).status,409);
 }finally{if(server.listening)await new Promise(resolve=>server.close(resolve));await rm(f.root,{recursive:true,force:true});}
});
test('manifest rejects arbitrary path, duplicate/missing slot; pinned metadata drift and symlink held',async()=>{
 const f=await fixture();
 try{
  assert.equal(parseSealedManifest(JSON.stringify({...f.manifest,path:'unrelated'})),null);
  assert.equal(parseSealedManifest(JSON.stringify({...f.manifest,receipts:[f.manifest.receipts[0],f.manifest.receipts[0]]})),null);
  assert.equal(parseSealedManifest(JSON.stringify({...f.manifest,receipts:[{...f.manifest.receipts[0],filename:'../private'},f.manifest.receipts[1]]})),null);
  await writeFile(join(f.root,'BUILD.json'),'{}');await assert.rejects(()=>f.provider.snapshot(),/metadata/);
  // Refuse link before reading targets. Windows symlink creation may require developer mode, so this test is run in hosted Linux.
  if(process.platform!=='win32'){
   await writeFile(join(f.root,'BUILD.json'),JSON.stringify({sourcePR:77,commit:sha('b'),runtimeBuiltFrom:sha('c'),mode:'family-house-qa',qaSaveKey:'tgg-world:qa:family-house:saves:v1',regularSaveKey:'tgg-world:saves:v1',noInstall:true,separatePreview:true}));
   await rm(join(f.dir,SEALED_FILES.lower));await writeFile(join(f.root,'nonreceipt.json'),f.files.lower);
   await symlink(join(f.root,'nonreceipt.json'),join(f.dir,SEALED_FILES.lower));
   await assert.rejects(()=>f.provider.snapshot(),/metadata/);
  }
  await writeFile(join(f.dir,'review-receipts-manifest.json'),f.raw+' ');await assert.rejects(()=>f.provider.snapshot(),/digest/);
 }finally{await rm(f.root,{recursive:true,force:true});}
});
test('client rejects contradictory digest even with structurally valid exact envelope',async()=>{
 const f=await fixture();
 try{
  const value=await f.provider.snapshot();value.receipts[0].sha256='0'.repeat(64);
  const raw=JSON.stringify(value);
  await assert.rejects(()=>readSealedReceipts('http://127.0.0.1:47831',{subtle:webcrypto.subtle,fetcher:async()=>new Response(raw,{headers:{'content-type':'application/json','content-length':Buffer.byteLength(raw)}})}),/digest/);
 }finally{await rm(f.root,{recursive:true,force:true});}
});
