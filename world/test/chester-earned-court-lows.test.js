import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave,writeSave,loadSave} from '../src/world/save.js';
import {readStreetballMerch,equipStreetballGear,unequipStreetballGear,withStreetballGearAppearance} from '../src/world/streetball-merch.js';
import {chesterParkLadder} from '../src/world/chester-park-ladder.js';
const fresh=()=>createCareerSave({profile:{id:'court-lows-contract-qa',name:'Kicks QA',careerId:'producer',cash:1466,reputation:18,xp:10}}).save;
const drop='chester-court-lows';
test('first free Court Lows stays locked before actual Court Rep threshold',()=>{
 const save=fresh();assert.equal(readStreetballMerch(save).items.find(d=>d.id===drop).unlocked,false);
 const denied=equipStreetballGear(save,drop);assert.equal(denied.ok,false);assert.equal(denied.save,save);
});
test('one prior played Quarterfinal receipt unlocks only first Court Lows and equip persists without wallet, avatar or new reward',()=>{
 const raw=fresh();
 // Same completed-match result recorded by #1385 (pure contract fixture).
 const save={...raw,world:{...raw.world,streetball:{rep:2,games:1,wins:0,badges:[],stats:{shots:13,makes:2},settled:['chester:3v3:161anfz'],chesterParkLadder:{won:0,losses:1,draws:0}}}};
 assert.deepEqual(readStreetballMerch(save).items.filter(x=>x.unlocked).map(x=>x.id),[drop]);
 const equipped=equipStreetballGear(save,drop);assert.ok(equipped.ok);
 assert.deepEqual(equipped.save.profile,save.profile);assert.deepEqual(equipped.save.progress,save.progress);
 assert.deepEqual(equipped.save.world.streetball,save.world.streetball);assert.deepEqual(chesterParkLadder(equipped.save),chesterParkLadder(save));
 assert.deepEqual(readStreetballMerch(equipped.save).equipped,{sneakers:drop,apparel:null});
 assert.equal(equipStreetballGear(equipped.save,drop).save,equipped.save);
 const avatar={drip:{sneakers:'original'}};
 assert.deepEqual(withStreetballGearAppearance(avatar,equipped.save),{...avatar,streetballGear:{sneakerColor:'#087d73',soleColor:'#dbff98',jacketColor:undefined,jacketTrim:undefined}});
 const off=unequipStreetballGear(equipped.save,'sneakers');assert.ok(off.ok);assert.deepEqual(withStreetballGearAppearance(avatar,off.save),avatar);
 assert.deepEqual(off.save.profile,save.profile);assert.deepEqual(off.save.world.streetball,save.world.streetball);
 const again=equipStreetballGear(off.save,drop);assert.ok(again.ok);
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 assert.ok(writeSave(again.save,storage).ok);const restored=loadSave(save.slot,storage).save;
 assert.equal(restored.profile.cash,1466);assert.equal(restored.profile.reputation,18);
 assert.deepEqual(readStreetballMerch(restored).equipped,{sneakers:drop,apparel:null});assert.deepEqual(chesterParkLadder(restored),chesterParkLadder(save));
});