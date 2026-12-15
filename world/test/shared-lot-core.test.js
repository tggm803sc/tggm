import test from 'node:test';
import assert from 'node:assert/strict';
import {findLotRooms, makeLot, readLot, writeLot} from '../src/world/life/shared-lot-core.js';
test('closed edges separate indoors; opening one edge reconnects outside',()=>{
  const lot=makeLot(6,6);
  for(const n of [1,2]){
    lot.walls.push({axis:'h',x:n,z:1},{axis:'h',x:n,z:3},{axis:'v',x:1,z:n},{axis:'v',x:3,z:n});
  }
  const result=findLotRooms(lot);
  assert.equal(result.rooms,1);
  assert.equal(result.ids[1*6+1],1);
  assert.equal(result.ids[0],0);
  lot.walls.pop();
  assert.equal(findLotRooms(lot).rooms,0);
});
test('a fully walled lot can have multiple rooms and a stable JSON round-trip',()=>{
  const lot=makeLot(2,2);
  for(const n of [0,1]){
    lot.walls.push({axis:'h',x:n,z:0},{axis:'h',x:n,z:2},{axis:'v',x:0,z:n},{axis:'v',x:2,z:n},{axis:'v',x:1,z:n});
  }
  lot.floors.push({x:0,z:0,material:'wood'});
  assert.equal(findLotRooms(lot).rooms,2);
  assert.deepEqual(readLot(writeLot(lot)),readLot(lot));
});
test('rotation, reserved stand tiles, walls and unknown executable fields are bounded',()=>{
  const lot=makeLot(10,10);
  lot.objects.push({id:'chair',catalogId:'lounge-chair',x:1,z:1,turns:1});
  assert.equal(readLot(lot).objects.length,1);
  const blocked=structuredClone(lot);blocked.walls.push({axis:'v',x:1,z:2});
  assert.throws(()=>readLot(blocked));
  const overlap=structuredClone(lot);overlap.objects.push({id:'fridge',catalogId:'tgg-compact-fridge',x:0,z:1,turns:0});
  assert.throws(()=>readLot(overlap));
  assert.throws(()=>readLot({...lot,script:'do not execute'}));
  const drift=structuredClone(lot);drift.tileMetres=1;
  assert.throws(()=>readLot(drift));
});
