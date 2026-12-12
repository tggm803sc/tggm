import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoomRequest, designRoom } from '../src/world/life/room-designer.js';
import { emptyRoom, validateRoom, changeRoom, FURNITURE_CATALOG, BUILD_ZONE } from '../src/world/life/furniture-room.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';

test('bounded description parser recognizes catalog requests and dollar budgets',()=>{
 const p=parseRoomRequest('Compact beat-making studio under $400');
 assert.ok(p.ok);assert.equal(p.budget,400);
 assert.deepEqual(p.items,['studio-stool','side-table']);
 assert.deepEqual(parseRoomRequest('chair and table under $200').items,['lounge-chair','side-table']);
 for(const prompt of ['', 'unknown concept', 'studio without a stool', 'studio under 200', 'studio $100 or $200', 'x'.repeat(241)])assert.equal(parseRoomRequest(prompt).ok,false,prompt);
});
test('designer returns a deterministic validated draft without changing prior objects',()=>{
 const room=emptyRoom();
 const a=designRoom('studio under $200',{room,cash:200});
 assert.ok(a.ok,a.reason);
 assert.equal(a.cost,120);
 assert.equal(a.room.items.length,2);
 assert.deepEqual(a,designRoom('studio under $200',{room,cash:200}));
 assert.ok(validateRoom(a.room).ok);
 assert.deepEqual(room,emptyRoom());
 const again=designRoom('studio',{room:a.room,cash:0});
 assert.ok(again.ok);assert.equal(again.cost,0);assert.deepEqual(again.room,a.room);
});
test('budget and obstacle failures leave original draft untouched',()=>{
 const room=emptyRoom();
 assert.equal(designRoom('sofa under $100',{room,cash:1000}).ok,false);
 assert.equal(designRoom('studio under $200',{room,cash:50}).ok,false);
 assert.equal(designRoom('chair',{room,cash:200,colliders:[{...BUILD_ZONE,tag:'blocked'}]}).ok,false);
 assert.deepEqual(room,emptyRoom());
});
test('actual apartment geometry and existing purchase authority approve generated layout',()=>{
 const scene=buildApartments({settings:{dynamicLights:0}});
 const save={profile:{cash:200},world:{life:{apartment:{lease:{unitId:'2b'},keys:true}}}};
 const a=designRoom('recording workspace under $150',{room:emptyRoom(),cash:200,colliders:scene.colliders});
 assert.ok(a.ok,a.reason);
 assert.ok(validateRoom(a.room,{colliders:scene.colliders}).ok);
 const bought=changeRoom(save,a.room,{colliders:scene.colliders});
 assert.ok(bought.ok,bought.reason);assert.equal(bought.cost,120);
 assert.equal(bought.save.profile.cash,80);assert.equal(save.profile.cash,200);
 assert.ok(a.room.items.every(i=>FURNITURE_CATALOG.some(c=>c.id===i.catalogId)));
});
