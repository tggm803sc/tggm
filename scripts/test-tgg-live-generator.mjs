import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {renderBoard} from '../tgg-higgsfield/live-generator.mjs';

const root=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-live-generator-'));
const ports=[];
async function port(){
  const reservation=net.createServer().listen(0,'127.0.0.1');
  await once(reservation,'listening');
  const p=reservation.address().port;
  ports.push(reservation);
  return p;
}
const [projectPort,higgsPort,offlinePort]=await Promise.all([port(),port(),port()]);
for(const reservation of ports) await new Promise(resolve=>reservation.close(resolve));
const studio='http://127.0.0.1:'+higgsPort,projects='http://127.0.0.1:'+projectPort;
const env={...process.env,TGG_HIGGSFIELD_LIVE_GENERATOR:'1',TGG_HIGGSFIELD_HOST:'127.0.0.1',
  TGG_HIGGSFIELD_PORT:String(higgsPort),TGG_PROJECTS_PORT:String(projectPort),TGG_PROJECTS_HOST:'127.0.0.1',
  TGG_HIGGSFIELD_URL:studio,TGG_PROJECTS_URL:projects,TGG_HIGGSFIELD_ROOT:path.join(root,'higgsfield'),
  TGG_PROJECTS_ROOT:path.join(root,'projects'),TGG_HIGGSFIELD_PROVIDER_MODE:'local-engine',
  TGG_CREATIVE_ENGINE_URL:'http://127.0.0.1:'+offlinePort,TGG_SOURCE_URL:'http://127.0.0.1:'+offlinePort};
const children=[];
function run(...args){
  const child=spawn(process.execPath,args,{env,stdio:'inherit'});
  children.push(child);
  return child;
}
async function json(url,options={},code=200){
  const response=await fetch(url,options);
  assert.equal(response.status,code,url);
  return response.json();
}
function payload(data,method='POST'){
  return {method,headers:{'content-type':'application/json'},body:JSON.stringify(data)};
}
async function ready(url){
  for(let i=0;i<80;i++){
    try{return await json(url);}catch{await new Promise(r=>setTimeout(r,50));}
  }
  throw new Error('Server not ready: '+url);
}
try{
  const projectsServer=run('tgg-projects/server.mjs');
  run('tgg-higgsfield/server.mjs');
  await ready(projects+'/health');
  assert.equal((await ready(studio+'/health')).creative_engine_online,false);
  assert.match(await (await fetch(studio+'/live-generator')).text(),/TGG Live Generator/);
  const brief='Warm rainy city street. <script>should-not-echo</script>';
  const project_id='chester-lighting-proof';
  assert.equal((await fetch(studio+'/live-generator/jobs',{...payload({project_id,brief}),headers:{origin:'https://example.invalid','content-type':'application/json'}})).status,404);
  await json(studio+'/live-generator/jobs',payload({project_id,brief,source_image:'https://example.invalid'}),400);
  const {job}=await json(studio+'/live-generator/jobs',payload({project_id,brief}),202);
  assert.equal(job.status,'queued');
  assert.equal((await fetch(studio+'/live-generator/jobs/'+job.id+'/board.svg')).status,404);
  const before=(await json(studio+'/v1/jobs/'+job.id,payload({phase:'start'},'PATCH'))).job;
  assert.equal(before.status,'running');
  assert.equal(before.progress,35);
  const [exitCode]=await once(run('tgg-higgsfield/worker.mjs','--once'),'exit');
  assert.equal(exitCode,0);
  const complete=(await json(studio+'/live-generator/jobs/'+job.id)).job;
  assert.equal(complete.status,'completed');
  assert.equal(complete.publication,'not_published');
  assert.equal(complete.review,'pending');
  assert.doesNotMatch(JSON.stringify(complete),/should-not-echo/);
  const asset=(await json(projects+'/v1/assets/'+complete.assetId)).asset;
  assert.equal(asset.project_id,project_id);
  assert.equal(asset.status,'pending-review');
  assert.equal(asset.source_id,job.id);
  assert.doesNotMatch(JSON.stringify(asset.metadata),/should-not-echo/);
  const response=await fetch(studio+'/live-generator/jobs/'+job.id+'/board.svg');
  assert.match(response.headers.get('content-type'),/image\/svg\+xml/);
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.match(bytes.toString(),/Urban streetscape/);
  assert.match(bytes.toString(),/warm · wet/);
  assert.doesNotMatch(bytes.toString(),/should-not-echo|<script/);
  assert.equal(bytes.toString('base64'),asset.outputs[0].dataBase64);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.outputs[0].sha256);
  assert.notEqual(renderBoard('Moonlit dry courtyard.').sha256,asset.outputs[0].sha256);
  assert.equal((await json(projects+'/v1/projects/'+project_id+'/assets')).assets.length,1);
  const stopped=once(projectsServer,'exit');
  projectsServer.kill();
  await stopped;
  const missing=(await json(studio+'/live-generator/jobs',payload({project_id,brief}),202)).job;
  await once(run('tgg-higgsfield/worker.mjs','--once'),'exit');
  const failed=(await json(studio+'/live-generator/jobs/'+missing.id)).job;
  assert.equal(failed.status,'failed');
  assert.equal(failed.assetId,null);
  assert.equal((await fetch(studio+'/live-generator/jobs/'+missing.id+'/board.svg')).status,404);
  console.log('PASS: real servers, worker, status, original SVG bytes, Projects persistence/manual review, cross-origin denial and Projects-down failure closed; external engine offline.');
}finally{
  await Promise.all(children.filter(child=>child.exitCode===null&&child.signalCode===null).map(async child=>{
    const exited=once(child,'exit'); child.kill(); await exited;
  }));
  await fs.rm(root,{recursive:true,force:true});
}
