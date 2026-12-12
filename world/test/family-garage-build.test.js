import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BUILD_PATH, PREVIEW_HREF, createGarageBuildService, parseGarageRequest } from '../src/production/family-garage-build.mjs';
import { createLocalGarageServer } from '../scripts/serve-family-garage-build.mjs';

const pin='a'.repeat(40);
const normal=JSON.stringify({scene:'family-garage',preset:'realistic-garage'});

test('accept only literal closed envelope; caller cannot select a path or command',()=>{
  assert.equal(parseGarageRequest(normal),'realistic-garage');
  assert.equal(parseGarageRequest('{"preset":"ai","scene":"family-garage"}'),'ai');
  for(const bad of ['{"scene":"other","preset":"realistic-garage"}',
    '{"scene":"family-garage","preset":"realistic-garage","path":"test.js"}',
    '{"scene":"family-garage","preset":"realistic-garage","preset":"realistic-garage"}',
    '[{"scene":"family-garage","preset":"realistic-garage"}]',normal+' extra',' '.repeat(257)+normal,
    '{"scene":"family-garage","preset":"run arbitrary text"}']) assert.equal(parseGarageRequest(bad),null);
});

const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('real stages follow runner checkpoints; cache immutable verified result',async()=>{
  let releaseTests, starts=0;
  const service=createGarageBuildService({sourceCommit:pin,build:async({checkpoint})=>{
    starts++;checkpoint('testing');
    await new Promise(resolve=>{releaseTests=resolve;});
    checkpoint('runtime');
    await tick();
    checkpoint('compiling');
    await tick();
    return '/owned/build';
  }});
  assert.equal(service.start('{"preset":"ai","scene":"family-garage"}').code,503);
  const started=service.start(normal),id=started.result.jobId;
  assert.equal(started.code,202);
  assert.equal(started.result.stage,'preparing');
  assert.equal(service.start(normal).code,409);
  await tick();
  assert.equal(starts,1);
  assert.equal(service.status(id).result.stage,'testing');
  assert.equal(service.artifact,null);
  releaseTests();
  await tick();assert.equal(service.status(id).result.stage,'runtime');
  await tick();assert.equal(service.status(id).result.stage,'compiling');
  await tick();
  const pass=service.status(id);
  assert.deepEqual(pass.result.checks,{build:'passed',tests:'passed'});
  assert.equal(pass.result.source,'curated');
  assert.equal(pass.result.sourceCommit,pin);
  assert.equal(pass.result.previewHref,PREVIEW_HREF);
  assert.equal(service.start(normal).code,200);
  assert.equal(service.cancel(id).result.state,'ready');
  assert.equal(starts,1);
});

test('failure is terminal without a preview; only explicit retry receives a fresh ID',async()=>{
  let calls=0;
  const service=createGarageBuildService({sourceCommit:pin,build:async()=>{if(++calls===1)throw Error('suite failure');return '/fixed';}});
  const id=service.start(normal).result.jobId;
  await tick();
  const failed=service.status(id);
  assert.equal(failed.result.state,'failed');
  assert.equal(failed.result.previewHref,undefined);
  assert.equal(service.artifact,null);
  assert.equal(calls,1);
  const retry=service.start(normal);
  assert.equal(retry.code,202);
  assert.notEqual(retry.result.jobId,id);
  assert.equal(service.status(id).code,404);
  await tick();
  assert.equal(service.status(retry.result.jobId).result.state,'ready');
});

test('cancellation before start runs nothing; active stage may exit but next stage never launches', async()=>{
  let starts=0, runtimeStarted=0, release;
  const service=createGarageBuildService({sourceCommit:pin,build:async({signal,checkpoint})=>{
    starts++;checkpoint('testing');
    await new Promise(resolve=>{release=resolve;});
    assert.equal(signal.aborted,true);
    checkpoint('runtime');
    runtimeStarted++;
    return '/fixed';
  }});
  const before=service.start(normal).result.jobId;
  assert.equal(service.cancel(before).code,202);
  await tick();
  assert.equal(service.status(before).result.state,'cancelled');
  assert.equal(starts,0);
  const mid=service.start(normal).result.jobId;
  await tick();
  assert.equal(starts,1);
  assert.equal(service.cancel(mid).result.stage,'cancelling');
  assert.equal(service.status(mid).result.state,'running');
  assert.equal(service.start(normal).code,409);
  assert.equal(service.artifact,null);
  release();
  await tick();
  const done=service.status(mid).result;
  assert.equal(done.state,'cancelled');
  assert.equal(done.previewHref,undefined);
  assert.equal(runtimeStarted,0);
  assert.equal(service.artifact,null);
});

test('exercise real local job endpoints with isolated fixture outputs; block cross-origin and unknown IDs',async t=>{
  const dir=await realpath(await mkdtemp(join(tmpdir(),'garage-route-test-')));
  let started=0, release;
  const server=createLocalGarageServer({studioRoot:dir,sourceCommit:pin,build:async({checkpoint})=>{
    checkpoint('testing');
    if (++started===1) await new Promise(resolve=>{release=resolve;});
    checkpoint('runtime');checkpoint('compiling');
    return dir;
  }});
  t.after(async()=>{
    release?.();
    await server.stopGarageBuild();
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    await rm(dir,{recursive:true,force:true});
  });
  await writeFile(join(dir,'index.html'),'<h1>Existing Studio fixture</h1>');
  await writeFile(join(dir,'world.html'),'<h1>Compiled artifact fixture</h1>');
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(headers={},body=normal)=>fetch(origin+BUILD_PATH,{method:'POST',headers:{
    Origin:origin,'Content-Type':'application/json',...headers},body});
  const route=id=>origin+BUILD_PATH+'/'+id;
  const get=async id=>(await fetch(route(id))).json();
  const cancel=(id,headers={},body)=>fetch(route(id),{method:'DELETE',headers:{Origin:origin,...headers},body});
  assert.match(await (await fetch(origin+'/game-studio/index.html')).text(),/Studio fixture/);
  assert.equal((await fetch(origin+PREVIEW_HREF)).status,404);
  assert.equal((await fetch(origin+BUILD_PATH)).status,405);
  assert.equal((await post({Origin:'https://not-local.invalid'})).status,403);
  assert.equal((await post({'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await post({'Content-Type':'text/plain'})).status,403);
  assert.equal((await post({},'x'.repeat(257))).status,403);
  assert.equal((await post({},'{"scene":"family-garage","preset":"ai"}')).status,503);
  assert.equal(started,0);
  const begin=await post();
  assert.equal(begin.status,202);
  const id=(await begin.json()).jobId;
  assert.equal((await get(id)).stage,'testing');
  assert.equal((await fetch(route(id),{headers:{Origin:'https://not-local.invalid'}})).status,403);
  assert.equal((await cancel(id,{Origin:'https://not-local.invalid'})).status,403);
  assert.equal((await cancel(id,{'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await cancel(id,{},'not allowed')).status,403);
  assert.equal((await cancel('a'.repeat(32))).status,404);
  const requested=await cancel(id);
  assert.equal(requested.status,202);
  assert.equal((await requested.json()).stage,'cancelling');
  assert.equal((await get(id)).state,'running');
  assert.equal((await fetch(origin+PREVIEW_HREF)).status,404);
  release();
  await tick();
  assert.equal((await get(id)).state,'cancelled');
  assert.equal((await fetch(origin+PREVIEW_HREF)).status,404);
  const retry=await post(),next=(await retry.json()).jobId;
  assert.equal(retry.status,202);
  assert.notEqual(next,id);
  assert.equal((await fetch(route(id))).status,404);
  assert.equal((await get(next)).previewHref,PREVIEW_HREF);
  assert.match(await (await fetch(origin+PREVIEW_HREF)).text(),/artifact fixture/);
  assert.equal((await fetch(origin+'/__tgg/studio/preview/%2e%2e%2fworld.html')).status,404);
  assert.equal(started,2);
});
