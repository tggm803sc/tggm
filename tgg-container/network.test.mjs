import {test} from 'node:test';import assert from 'node:assert/strict';import {ensureNetwork} from './network.mjs';
function fake(internal){return async(_,a)=>({stdout:a[0]==='info'?JSON.stringify({host:{security:{rootless:true},cgroupVersion:'v2'}}):JSON.stringify([{name:'tgg-workers',internal,labels:{'io.tgg.managed':'true'}}])})}
test('internal network verified',async()=>assert.equal((await ensureNetwork('workers',{platform:'linux',execute:fake(true)})).internal,true));
test('external network refused',async()=>assert.rejects(ensureNetwork('workers',{platform:'linux',execute:fake(false)}),/noninternal/));
