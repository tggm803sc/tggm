import {test} from 'node:test';import assert from 'node:assert/strict';import {planServices} from './manifest.mjs';
const service=(id,dependsOn=[])=>({id,dependsOn,image:'localhost/tgg@sha256:'+'a'.repeat(64),memoryMiB:128,cpus:1});
test('dependency order',()=>assert.deepEqual(planServices([service('bot',['hosting']),service('hosting')]).map(s=>s.id),['hosting','bot']));
test('reject cycles and missing dependencies',()=>{assert.throws(()=>planServices([service('a',['a'])]));assert.throws(()=>planServices([service('a',['b'])]))});
test('reject mutable image and privileged option',()=>{assert.throws(()=>planServices([{...service('a'),image:'node:latest'}]));assert.throws(()=>planServices([{...service('a'),privileged:true}]))});
