import {test} from 'node:test';import assert from 'node:assert/strict';import {probeRuntime} from './runtime.mjs';
test('non-Linux requires worker',async()=>assert.equal((await probeRuntime({platform:'win32'})).available,false));
test('rootless cgroups v2 required',async()=>{for(const rootless of [true,false]){const r=await probeRuntime({platform:'linux',execute:async()=>({stdout:JSON.stringify({host:{security:{rootless},cgroupVersion:'v2'}})})});assert.equal(r.available,rootless)}});
test('missing runtime reported',async()=>assert.equal((await probeRuntime({platform:'linux',execute:async()=>{throw Error('missing')}})).reason,'runtime_unavailable'));
