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

test('cache the verified immutable artifact; serialize attempts; label AI failure honestly',async()=>{
  let releases, starts=0;
  const service=createGarageBuildService({sourceCommit:pin,build:async()=>{starts++;await new Promise(resolve=>{releases=resolve;});return '/owned/build';}});
  assert.equal((await service.request('{"preset":"ai","scene":"family-garage"}')).code,503);
  const pending=service.request(normal);
  assert.equal(starts,1);
  assert.equal((await service.request(normal)).code,409);
  assert.equal(service.artifact,null);
  releases();
  const pass=await pending;
  assert.deepEqual(pass.result.checks,{build:'passed',tests:'passed'});
  assert.equal(pass.result.source,'curated');
  assert.equal(pass.result.sourceCommit,pin);
  assert.equal(pass.result.previewHref,PREVIEW_HREF);
  assert.equal((await service.request(normal)).code,200);
  assert.equal(starts,1);
});

test('a rejected build is not a playable result, and retry is explicit',async()=>{
  let calls=0;
  const service=createGarageBuildService({sourceCommit:pin,build:async()=>{if(++calls===1)throw Error('suite failure');return '/fixed';}});
  const failed=await service.request(normal);
  assert.deepEqual({state:failed.result.state,status:failed.code,link:failed.result.previewHref},{state:'failed',status:500,link:undefined});
  assert.equal(service.artifact,null);
  assert.equal((await service.request(normal)).code,200);
});

test('exercise the real loopback Game Studio route with fixture build output only',async t=>{
  const dir=await realpath(await mkdtemp(join(tmpdir(),'garage-route-test-')));
  let started=0;
  const server=createLocalGarageServer({studioRoot:dir,sourceCommit:pin,build:async()=>{started++;return dir;}});
  t.after(async()=>{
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
  assert.match(await (await fetch(origin+'/game-studio/index.html')).text(),/Studio fixture/);
  assert.equal((await fetch(origin+PREVIEW_HREF)).status,404);
  assert.equal((await fetch(origin+BUILD_PATH)).status,405);
  assert.equal((await post({Origin:'https://not-local.invalid'})).status,403);
  assert.equal((await post({'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await post({'Content-Type':'text/plain'})).status,403);
  assert.equal((await post({},'x'.repeat(257))).status,403);
  assert.equal((await post({},'{"scene":"family-garage","preset":"ai"}')).status,503);
  assert.equal(started,0);
  const built=await post();
  assert.equal(built.status,200);
  assert.equal((await built.json()).previewHref,PREVIEW_HREF);
  assert.match(await (await fetch(origin+PREVIEW_HREF)).text(),/artifact fixture/);
  assert.equal((await fetch(origin+'/__tgg/studio/preview/%2e%2e%2fworld.html')).status,404);
  assert.equal(started,1);
});
