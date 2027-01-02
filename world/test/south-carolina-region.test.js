import test from 'node:test';
import assert from 'node:assert/strict';
import {SC_PLACES,SC_LINKS,scPlace,scConnections,scVisitAction} from '../src/world/life/south-carolina-region.js';
test('existing towns and corridor preserved, planned places cannot enter',()=>{
 assert.deepEqual(SC_PLACES.filter(p=>p.status==='playable').map(p=>p.id),['chester','charlotte']);
 assert.equal(scPlace('rock-hill').status,'corridor');assert.equal(scVisitAction('chester').kind,'corridor');assert.equal(scVisitAction('rock-hill').kind,'corridor');
 for(const p of SC_PLACES.filter(p=>p.status==='planned'))assert.equal(scVisitAction(p.id).kind,'blocked');
 assert.equal(scVisitAction('missing').kind,'blocked');
});
test('all places are connected and every route endpoint exists',()=>{
 const seen=new Set(['chester']);for(let i=0;i<SC_PLACES.length;i++)for(const e of SC_LINKS){assert(scPlace(e.a));assert(scPlace(e.b));if(seen.has(e.a))seen.add(e.b);if(seen.has(e.b))seen.add(e.a);}
 assert.equal(seen.size,SC_PLACES.length);assert.deepEqual(SC_LINKS.filter(e=>e.status==='existing').map(e=>[e.a,e.b]),[['chester','rock-hill'],['rock-hill','charlotte']]);
 assert(scConnections('charleston').some(e=>e.a==='columbia'&&e.road==='I-26 southeast'));
});
test('Charleston harbor and all six approved landmarks present',()=>{
 const p=scPlace('charleston');assert.equal(p.status,'planned');
 for(const n of ['Rainbow Row','The Battery','Port of Charleston','Waterfront Park','City Market','Ravenel Bridge','Charleston Harbor'])assert(p.landmarks.includes(n));
 assert.equal(new Set(SC_PLACES.map(x=>x.id)).size,SC_PLACES.length);
});
