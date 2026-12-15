import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectPreviewIdentity } from '../src/preview-build-identity.mjs';

const embedded={commit:'a'.repeat(40),run:'131',attempt:'2'};
const page='http://127.0.0.1:4173/isolated/game-studio/index.html?mode=test';
const previousTime=Date.parse('2026-12-15T21:00:00Z');
function reply(data, options={}) {
  return async (url,request)=>{
    assert.equal(url,'http://127.0.0.1:4173/isolated/tgg-preview-build.json');
    assert.equal(request.cache,'no-store');
    assert.equal(request.redirect,'error');
    return {ok:true,url,redirected:false,json:async()=>data,...options};
  };
}
test('same build checkout and workflow attempt yields scoped browser-only receipt',async()=>{
  const found=await inspectPreviewIdentity(embedded,page,{now:()=>previousTime,fetcher:reply({...embedded,sourceHead:'b'.repeat(40),physical:true})});
  assert.equal(found.state,'matched');
  assert.deepEqual(found.receipt.build,{checkoutSha:embedded.commit,workflow:'tgg-live-preview',runId:'131',runAttempt:'2'});
  assert.deepEqual(found.receipt.environment,{surface:'browser',input:'not-recorded',physicalDevice:'not-verified'});
  assert.equal(found.receipt.scope,'build-identity-only');
  assert.equal(found.receipt.checkedAt,'2026-12-15T21:00:00.000Z');
  assert.equal('sourceHead' in found.receipt.build,false);
});
test('a different SHA, stale run, or stale retry each fail closed',async()=>{
  for(const delta of [{commit:'b'.repeat(40)},{run:'130'},{attempt:'1'}]){
    assert.deepEqual(await inspectPreviewIdentity(embedded,page,{fetcher:reply({...embedded,...delta})}),{state:'mismatch'});
  }
});
test('missing, malformed or redirected stamp produces no receipt',async()=>{
  for(const fetcher of [reply(embedded,{ok:false}),reply({commit:embedded.commit,run:embedded.run}),reply(embedded,{redirected:true}),reply(embedded,{url:'https://outside.test/stamp'}), async()=>{throw Error('bad stamp');}]){
    assert.deepEqual(await inspectPreviewIdentity(embedded,page,{fetcher}),{state:'unavailable'});
  }
});
test('unstamped or misplaced app never fetches any URL',async()=>{
  let calls=0;
  const fetcher=async()=>{calls++;throw Error('unexpected')};
  assert.deepEqual(await inspectPreviewIdentity(null,page,{fetcher}),{state:'unstamped'});
  for(const address of ['https://example.test/world.html','file:///tmp/game-studio/index.html','https://a:b@example.test/game-studio/']){
    assert.deepEqual(await inspectPreviewIdentity(embedded,address,{fetcher}),{state:'unavailable'});
  }
  assert.equal(calls,0);
});
