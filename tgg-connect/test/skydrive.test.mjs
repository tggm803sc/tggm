import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const password='synthetic-passphrase-for-local-qa',master='synthetic-connect-master-for-local-qa-'.padEnd(48,'X');
export async function fixture({enabled=true,data,max=1024,quota=2048,host='127.0.0.1'}={}){
  const s=net.createServer();await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));const port=s.address().port;await new Promise(resolve=>s.close(resolve));
  const url='http://127.0.0.1:'+port;
  const env={...process.env,TGG_CONNECT_HOST:host,TGG_CONNECT_PORT:String(port),TGG_CONNECT_DATA:data,
    TGG_CONNECT_TOKEN:master,TGG_SKYDRIVE_PASSWORD:enabled?password:'',
    TGG_SKYDRIVE_MAX_FILE_BYTES:String(max),TGG_SKYDRIVE_QUOTA_BYTES:String(quota)};
  const server=fileURLToPath(new URL('../server.mjs',import.meta.url));
  const child=spawn(process.execPath,[server],{env,stdio:['ignore','pipe','pipe']});let logs='';
  child.stderr.on('data',c=>logs+=c);
  const stop=async()=>{if(child.exitCode===null){const end=new Promise(resolve=>child.once('exit',resolve));child.kill();await end;}};
  try{
    for(let i=0;i<100;i++){
      if(child.exitCode!==null)throw Error('exit: '+logs);
      try{if((await fetch(url+'/health')).ok)return {url,stop,child};}catch{}
      await new Promise(resolve=>setTimeout(resolve,50));
    }throw Error('start timeout '+logs);
  }catch(e){await stop();throw e;}
}
const req=(f,route,{token=password,headers={},...options}={})=>fetch(f.url+route,{...options,headers:{...headers,...(token===null?{}:{Authorization:'Bearer '+token})}});
const post=(obj)=>({method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(obj)});
const patch=(obj)=>({...post(obj),method:'PATCH'});
const dataBytes=(bytes)=>({method:'POST',body:Buffer.from(bytes),headers:{'content-type':'application/octet-stream'}});
const P='/v1/skydrive';
async function value(response,status=200){assert.equal(response.status,status,await response.clone().text());return response.json();}

test('disabled SkyDrive changes nothing and does not initialize a vault',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-sky-disabled-'));
 const f=await fixture({enabled:false,data:dir});
 try{
   assert.equal((await req(f,'/skydrive/',{token:null})).status,404);
   assert.equal((await req(f,P+'/list',{token:master})).status,404);
   assert.equal((await req(f,'/v1/adapters',{token:master})).status,200);
   assert.equal(await fs.stat(path.join(dir,'skydrive')).catch(()=>null),null);
 }finally{await f.stop();await fs.rm(dir,{recursive:true,force:true});}
});

test('local app, nested files, immutable history, scoped AI search, safe preview, restart',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-sky-test-'));let f=await fixture({data:dir});
 const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
 try{
   const html=await req(f,'/skydrive/',{token:null});assert.equal(html.status,200);assert.match(await html.text(),/TGG SkyDrive/);
   assert.equal(html.headers.get('cache-control'),'no-store');assert.match(html.headers.get('content-security-policy'),/frame-ancestors 'none'/);
   const manifest=await value(await req(f,'/skydrive/manifest.webmanifest',{token:null}));
   assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'/skydrive/');
   const worker=await req(f,'/skydrive/service-worker.js',{token:null});assert.equal(worker.status,200);
   assert.match(await worker.text(),/fetch\(event.request\)/);
   assert.equal((await req(f,P+'/list',{token:null})).status,401);
   assert.equal((await req(f,P+'/list',{token:master})).status,401);
   assert.equal((await req(f,'/v1/adapters')).status,401);
   assert.equal((await req(f,P+'/list',{headers:{Origin:'http://untrusted.invalid'}})).status,403);
   const hostileHost=await new Promise((resolve,reject)=>{
     http.get(f.url+P+'/list',{headers:{Host:'untrusted.invalid',Authorization:'Bearer '+password}},res=>{res.resume();resolve(res.statusCode);}).on('error',reject);
   });assert.equal(hostileHost,403);
   const root=await value(await req(f,P+'/list'));assert.deepEqual(root.files,[]);assert.equal(root.usage.quotaBytes,2048);
   const a=(await value(await req(f,P+'/folders',post({name:'Production',parent:'root'})),201)).folder;
   const b=(await value(await req(f,P+'/folders',post({name:'Sessions',parent:a.id})),201)).folder;
   const outside=(await value(await req(f,P+'/folders',post({name:'Outside private',parent:'root'})),201)).folder;
   assert.equal((await req(f,P+'/folders',post({name:'../escape',parent:'root'}))).status,400);
   assert.equal((await req(f,P+'/folders',post({name:'production',parent:'root'}))).status,409);
   const make=async(parent,name,bytes)=>(await value(await req(f,P+'/files?'+new URLSearchParams({folder:parent,name}),dataBytes(bytes)),201)).file;
   const initial='original local notes';
   const file=await make(b.id,'session-notes.txt',initial);
   assert.equal(file.current.sha256,sha(initial));assert.equal(file.current.preview,'text');
   const unrelated=await make(outside.id,'session-secret.txt','unrelated metadata');
   assert.equal((await req(f,P+'/files?'+new URLSearchParams({folder:b.id,name:'SESSION-NOTES.TXT'}),dataBytes('duplicate'))).status,409);
   assert.equal((await req(f,P+'/files?'+new URLSearchParams({folder:b.id,name:'../../escape'}),dataBytes('bad'))).status,400);
   const versionPath=id=>P+'/files/'+file.id+'/versions/'+id;
   const original=await req(f,versionPath(file.current.id)+'/download');assert.equal(original.status,200);assert.equal(await original.text(),initial);assert.equal(original.headers.get('x-tgg-sha256'),sha(initial));assert.equal(original.headers.get('cache-control'),'no-store');
   const latest=(await value(await req(f,P+'/files/'+file.id+'/versions?base='+file.current.id,dataBytes('new notes')),201)).file;
   assert.equal(latest.versionCount,2);
   assert.equal((await req(f,P+'/files/'+file.id+'/versions?base='+file.current.id,dataBytes('stale'))).status,409);
   assert.equal(await (await req(f,versionPath(file.current.id)+'/preview')).text(),initial);
   assert.equal(await (await req(f,versionPath(latest.current.id)+'/preview')).text(),'new notes');
   const renamed=(await value(await req(f,P+'/files/'+file.id,patch({name:'session-notes-final.txt',base:latest.current.id})))).file;
   assert.equal(renamed.name,'session-notes-final.txt');assert.equal(renamed.current.sha256,sha('new notes'));
   const history=await value(await req(f,P+'/files/'+file.id+'/versions'));assert.deepEqual(history.versions.map(v=>v.id),[latest.current.id,file.current.id]);
   const htmlFile=await make(b.id,'active.html','<script>alert(1)</script>');
   assert.equal((await req(f,P+'/files/'+htmlFile.id+'/versions/'+htmlFile.current.id+'/preview')).status,415);
   const svgFile=await make(b.id,'active.svg','<svg onload="alert(1)" />');
   assert.equal((await req(f,P+'/files/'+svgFile.id+'/versions/'+svgFile.current.id+'/preview')).status,415);
   // A synthetic signature, not an external asset: a PNG-labelled HTML body is rejected.
   const deceptive=await make(b.id,'fake.png','<html>not an image</html>');
   assert.equal((await req(f,P+'/files/'+deceptive.id+'/versions/'+deceptive.current.id+'/preview')).status,415);
   const names=await value(await req(f,P+'/search?q=session'));
   assert.equal(names.files.length,2);assert.equal(names.files.find(x=>x.id===file.id).path.at(-1).id,b.id);
   const proof=await value(await req(f,P+'/agent-grants',post({folder:a.id,minutes:15})),201);
   const agent=proof.token;
   assert.equal((await req(f,'/v1/adapters',{token:agent})).status,401);
   const scoped=await value(await req(f,P+'/list',{token:agent}));assert.equal(scoped.folder.id,a.id);assert.equal(scoped.folder.parent,null);assert.equal(scoped.usage,undefined);assert.deepEqual(scoped.breadcrumbs,[{id:a.id,name:a.name}]);
   const scopedSearch=await value(await req(f,P+'/search?q=session',{token:agent}));
   assert.deepEqual(scopedSearch.files.map(x=>x.id),[file.id]);assert.deepEqual(scopedSearch.files[0].path.map(x=>x.id),[a.id,b.id]);
   assert.equal((await req(f,P+'/list?folder=root',{token:agent})).status,403);
   assert.equal((await req(f,P+'/search?q=session&folder='+outside.id,{token:agent})).status,403);
   assert.equal((await req(f,versionPath(latest.current.id)+'/download',{token:agent})).status,403);
   assert.equal((await req(f,P+'/files/'+unrelated.id+'/versions',{token:agent})).status,403);
   assert.equal((await req(f,P+'/folders',{...post({name:'No'}),token:agent})).status,403);
   assert.equal((await req(f,P+'/agent-grants',{token:agent})).status,403);
   const list=await value(await req(f,P+'/agent-grants'));assert.equal(list.grants[0].id,proof.grant.id);assert.equal(list.grants[0].token,undefined);
   assert.equal((await req(f,P+'/agent-grants/'+proof.grant.id,{method:'DELETE'})).status,200);
   assert.equal((await req(f,P+'/list',{token:agent})).status,401);
   const nextGrant=await value(await req(f,P+'/agent-grants',post({folder:a.id,minutes:15})),201);
   assert.equal((await req(f,P+'/files?folder=root&name=oversize.bin',dataBytes(Buffer.alloc(1025)))).status,413);
   const usage=(await value(await req(f,P+'/list'))).usage.usedBytes;
   await make('root','limit-a.bin',Buffer.alloc(1024));
   assert.equal((await req(f,P+'/files?folder=root&name=quota.bin',dataBytes(Buffer.alloc(1024)))).status,413);
   assert.equal((await value(await req(f,P+'/list'))).usage.usedBytes,usage+1024);
   await f.stop();f=await fixture({data:dir});
   assert.equal((await req(f,P+'/list',{token:nextGrant.token})).status,401,'grants expire on restart');
   const revived=await value(await req(f,P+'/files/'+file.id+'/versions'));
   assert.equal(revived.file.name,'session-notes-final.txt');assert.equal(revived.versions.length,2);
   assert.equal(await (await req(f,versionPath(file.current.id)+'/download')).text(),initial);
   const index=await fs.readFile(path.join(dir,'skydrive','index.json'),'utf8');assert.doesNotMatch(index,new RegExp(password));assert.doesNotMatch(index,/tggsd_/);
   assert.equal((await fs.readdir(path.join(dir,'skydrive','objects'))).some(n=>n.endsWith('.part')),false);
 }finally{await f.stop();await fs.rm(dir,{recursive:true,force:true});}
});

test('SkyDrive refuses non-loopback host even with an unlock phrase',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-sky-host-'));
 try{await assert.rejects(fixture({data:dir,host:'0.0.0.0'}),/requires_explicit_loopback_host/);}
 finally{await fs.rm(dir,{recursive:true,force:true});}
});
