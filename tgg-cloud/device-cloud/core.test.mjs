import test from 'node:test';import assert from 'node:assert/strict';import {createPool,devicesFrom} from './core.mjs';
test('only authorized connected devices',()=>assert.deepEqual(devicesFrom('List of devices attached\nemulator-5554 device\nabc unauthorized\nxyz offline'),[{id:'emulator-5554',platform:'android',kind:'emulator'}]));
test('lease exclusivity, commands, expiration and reuse',async()=>{let t=0;const calls=[];const p=createPool({now:()=>t,ttl:100,run:async a=>{calls.push(a);return a[0]==='devices'?'emulator-5554 device':Buffer.from('fake')}});const s=await p.create();await assert.rejects(p.create(),/available/);await p.act(s.id,'tap',{x:5,y:7});assert.deepEqual(calls.at(-1),['-s','emulator-5554','shell','input','tap','5','7']);await assert.rejects(p.act(s.id,'tap',{x:-1,y:2}));await assert.rejects(p.act(s.id,'open-url',{url:'file:///etc/passwd'}));t=101;assert.equal(p.list().length,0);const next=await p.create();assert.notEqual(next.id,s.id);assert.equal(p.release(next.id).released,true);await assert.rejects(p.create({platform:'ios'}),/unavailable/);});

test('renewal cannot outlive the absolute deadline',async()=>{
 let now=0;
 const p=createPool({now:()=>now,ttl:40,maxLifetime:100,
   run:async a=>a[0]==='devices'?'qa-device device':Buffer.from('frame')});
 const session=await p.create();
 assert.equal(session.deadlineAt,100);
 for(now of [30,60,90])await p.act(session.id,'screenshot');
 assert.equal(p.list()[0].expiresAt,100);
 now=100;
 await assert.rejects(p.act(session.id,'screenshot'),/session not found/);
 assert.notEqual((await p.create()).id,session.id);
});
test('expired in-flight screenshot is dropped before the device can be re-leased',async()=>{
 let now=0,finish;
 const p=createPool({now:()=>now,ttl:100,maxLifetime:60,
   run:async a=>a[0]==='devices'?'qa-device device':new Promise(resolve=>{finish=resolve})});
 const session=await p.create();
 const frame=p.act(session.id,'screenshot');
 now=60;
 await assert.rejects(p.create(),/no available device/);
 const expired=assert.rejects(frame,/session not found/);
 finish(Buffer.from('private frame'));
 await expired;
 assert.notEqual((await p.create()).id,session.id);
});
