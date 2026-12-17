import {test} from 'node:test';import assert from 'node:assert/strict';import {launchService} from './worker.mjs';
const s={id:'hosting',dependsOn:[],image:'localhost/tgg@sha256:'+'a'.repeat(64),memoryMiB:128,cpus:1};
const info=JSON.stringify({host:{security:{rootless:true},cgroupVersion:'v2'}});
test('verified local image launch returns unverified health',async()=>{const calls=[];const result=await launchService(s,{platform:'linux',execute:async(_,args)=>{calls.push(args);return {stdout:args[0]==='info'?info:args[0]==='image'?JSON.stringify([{RepoDigests:[s.image]}]):'b'.repeat(64)}}});assert.equal(result.health,'unverified');assert.equal(calls[2][0],'run')});
test('refuse missing digest before launch',async()=>{const calls=[];await assert.rejects(launchService(s,{platform:'linux',execute:async(_,args)=>{calls.push(args);return {stdout:args[0]==='info'?info:'[{}]'}}}),/digest/);assert.equal(calls.length,2)});
