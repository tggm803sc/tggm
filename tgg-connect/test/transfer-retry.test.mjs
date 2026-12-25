import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchTransferWithRetry,retryEligible,waitForRelay} from '../client.mjs';

const id='12345678-1234-4234-9234-123456789abc';
const base='https://connect.example.test/v1/transfers/'+id;
const fake=steps=>{const calls=[],waits=[];return {calls,waits,controls:{
  fetchImpl:async(url,options)=>{calls.push({url:String(url),method:options.method,body:options.body&&Buffer.from(options.body),redirect:options.redirect,signal:options.signal});const next=steps.shift();if(next instanceof Error)throw next;return next;},
  wait:async ms=>waits.push(ms)
}}};
const OK=()=>Response.json({ok:true});
test('safe status retries network drop and 503',async()=>{const f=fake([new TypeError('network offline'),new Response('',{status:503}),OK()]);assert.equal((await fetchTransferWithRetry(base,{},f.controls)).status,200);assert.equal(f.calls.length,3);assert.deepEqual(f.waits,[500,1500]);});
test('identical binary chunk retries with bounded attempts',async()=>{const b=Buffer.from('approved bytes'),f=fake([new Response('',{status:502}),OK()]);assert.equal((await fetchTransferWithRetry(base+'/chunks/1',{method:'PUT',body:b},f.controls)).status,200);assert.deepEqual(f.calls.map(x=>x.body),[b,b]);assert.ok(f.calls.every(c=>c.redirect==='error'&&c.signal));});
test('access denied never retries',async()=>{for(const status of [401,403,409,422]){const f=fake([new Response('',{status}),OK()]);assert.equal((await fetchTransferWithRetry(base,{},f.controls)).status,status);assert.equal(f.calls.length,1);}});
test('new upload and finalize POST never replay',async()=>{for(const url of [base.slice(0,-37),base+'/finalize']){const f=fake([new TypeError('lost response'),OK()]);await assert.rejects(fetchTransferWithRetry(url,{method:'POST'},f.controls));assert.equal(f.calls.length,1);}});
test('streaming download and caller-controlled abort do not replay',async()=>{for(const [url,opts] of [[base+'/download',{}],[base,{signal:new AbortController().signal}],[base+'/chunks/1',{method:'PUT',body:'not a buffer'}]]){const f=fake([new TypeError('offline'),OK()]);await assert.rejects(fetchTransferWithRetry(url,opts,f.controls));assert.equal(f.calls.length,1);}});
test('retry-after beyond five seconds stops safely',async()=>{const f=fake([new Response('',{status:429,headers:{'retry-after':'60'}}),OK()]);assert.equal((await fetchTransferWithRetry(base,{},f.controls)).status,429);assert.equal(f.calls.length,1);});
test('short retry-after is honored',async()=>{const f=fake([new Response('',{status:429,headers:{'retry-after':'2'}}),OK()]);assert.equal((await fetchTransferWithRetry(base,{},f.controls)).status,200);assert.deepEqual(f.waits,[2000]);});
test('three transient timeouts stop; no unbounded retry',async()=>{const f=fake([new DOMException('timeout','TimeoutError'),new DOMException('timeout','TimeoutError'),new DOMException('timeout','TimeoutError'),OK()]);await assert.rejects(fetchTransferWithRetry(base,{},f.controls));assert.equal(f.calls.length,3);});
test('only exact transfer routes qualify',()=>{assert.equal(retryEligible('PUT','/v1/transfers/'+id+'/chunks/2'),true);assert.equal(retryEligible('GET','/v1/transfers/'+id),true);assert.equal(retryEligible('POST','/v1/transfers/'+id+'/finalize'),false);assert.equal(retryEligible('GET','/v1/transfers/'+id+'/download'),false);assert.equal(retryEligible('PUT','/v1/tasks/anything'),false);});

test('health waits for network and verifies service without claiming Dot access',async()=>{const f=fake([new TypeError('offline'),Response.json({ok:true,service:'tgg-connect',auth_required:true})]);const r=await waitForRelay({baseUrl:base,attempts:3},f.controls);assert.deepEqual(r,{ok:true,status:'CONNECT_TRANSPORT_REACHABLE',attempts:2,dotAccess:'NOT_VERIFIED'});assert.deepEqual(f.waits,[2000]);assert.equal(f.calls[0].url,'https://connect.example.test/health');});
test('health rejects wrong service and auth without retry',async()=>{for(const [response,expected] of [[Response.json({ok:true,service:'other'}),'UNEXPECTED_RELAY'],[new Response('',{status:403}),'ACCESS_DENIED']]){const f=fake([response]);const r=await waitForRelay({baseUrl:base},f.controls);assert.equal(r.status,expected);assert.equal(f.calls.length,1);}});
test('health offline watch is bounded',async()=>{const f=fake(Array.from({length:6},()=>new TypeError('offline')));const r=await waitForRelay({baseUrl:base},f.controls);assert.equal(r.status,'RELAY_OFFLINE');assert.equal(f.calls.length,6);assert.equal(f.waits.length,5);});
test('health rejects credentialed URL and unbounded attempts',async()=>{await assert.rejects(waitForRelay({baseUrl:'https://user:secret@cloud.example.test'}));await assert.rejects(waitForRelay({baseUrl:base,attempts:7}));});
