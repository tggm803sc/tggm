import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyRoom, readRoom, validateRoom, changeRoom, furnitureSlots, roomPreset, footprint, ROOM_FORMAT } from '../src/world/life/furniture-room.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { createApartmentBuildPreview } from '../src/world/game/apartment-build-preview.js';
import { refreshApartmentFurniture } from '../src/world/game/apartment-furniture.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { availableFurnitureSeat } from '../src/world/game/furniture-seating.js';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';
import { writeApartment } from '../src/world/life/apartments.js';

const save=(cash=1000)=>({profile:{cash,xp:5},world:{life:{apartment:{lease:{unitId:'2b'},keys:true,movedIn:['boxes']}}}});
const item={id:'chair-1',catalogId:'lounge-chair',x:12.25,z:7,rotation:180};
const room=(items=[item])=>({...emptyRoom(),items});
test('strict data-only blueprint validation rejects unknown fields, IDs, rotations, bounds, overlap',()=>{
 assert.ok(validateRoom(JSON.stringify(room())).ok);
 for(const draft of [room([{...item,script:'alert(1)'}]),room([{...item,catalogId:'unknown'}]),room([{...item,rotation:45}]),room([{...item,x:12.3}]),room([{...item,x:99}]),room([item,{...item,id:'chair-2'}]),room([item,item]),{...room(),format:'unknown'}]){
  assert.equal(validateRoom(draft).ok,false);
 }
 assert.equal(validateRoom(room(),{colliders:[footprint(item)]}).ok,false);
 assert.equal(validateRoom('not JSON').ok,false);
});
test('lease gated purchase, move and resale preserve career data and never double charge',()=>{
 const original=save();
 const purchase=changeRoom(original,room());
 assert.ok(purchase.ok);assert.equal(purchase.save.profile.cash,880);
 assert.equal(original.profile.cash,1000);assert.equal(purchase.save.profile.xp,5);
 assert.deepEqual(readRoom(JSON.parse(JSON.stringify(purchase.save))),room());
 const move=changeRoom(purchase.save,room([{...item,x:13,rotation:90}]));
 assert.ok(move.ok);assert.equal(move.cost,0);
 const again=changeRoom(move.save,readRoom(move.save));assert.equal(again.cost,0);
 const sold=changeRoom(again.save,emptyRoom());assert.equal(sold.save.profile.cash,940);
 assert.equal(changeRoom(save(10),room()).ok,false);
 assert.equal(changeRoom({profile:{cash:1000}},room()).ok,false);
});
test('rotated furniture produces correctly oriented, stable smart seat anchors',()=>{
 for(const rotation of [0,90,180,270]){
  const draft=room([{...item,rotation}]);const [slot]=furnitureSlots(draft);
  assert.equal(slot.kind,'sit');assert.equal(slot.id,'bought:chair-1:0');
  assert.ok(Math.abs(Math.hypot(slot.approachX-slot.x,slot.approachZ-slot.z)-0.895)<1e-8);
  assert.equal(slot.colliderTag,'bought:chair-1');
 }
 assert.ok(validateRoom(roomPreset('recording-lounge')).ok);
 assert.ok(validateRoom(roomPreset('studio')).ok);
});
test('apartment mounts purchase, registers solid and seat, reloads without duplicate, removes on sell',()=>{
 const scene=buildApartments({settings:{dynamicLights:0}});
 const purchase=changeRoom(save(),room(),{colliders:scene.colliders});
 assert.ok(purchase.ok,purchase.reason);
 refreshApartmentFurniture(scene,purchase.save);
 const group=scene.playerFurniture.group;
 assert.equal(group.children.length,1);
 assert.ok(scene.colliders.some(b=>b.tag==='bought:chair-1'));
 assert.ok(blockedByCapsule(scene.colliders,item.x,item.z,0));
 const slot=scene.furnitureSeats.find(s=>s.id==='bought:chair-1:0');
 assert.ok(slot);
 assert.equal(availableFurnitureSeat([slot],{x:slot.approachX,z:slot.approachZ},scene.colliders)?.id,slot.id);
 refreshApartmentFurniture(scene,JSON.parse(JSON.stringify(purchase.save)));
 assert.equal(scene.playerFurniture.group,group);
 const sold=changeRoom(purchase.save,emptyRoom());
 refreshApartmentFurniture(scene,sold.save);
 assert.equal(scene.playerFurniture.group.children.length,0);
 assert.ok(!scene.colliders.some(b=>b.tag==='bought:chair-1'));
 assert.ok(!scene.furnitureSeats.some(s=>s.id===slot.id));
});

test('real career storage commits furniture and money together and refuses stale-tab purchases',()=>{
 const values=new Map();
 const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
 const career=(id,slot)=>{
  const c=createCareerSave({profile:{id,name:id,careerId:'producer',districtId:'runway',cash:1000,xp:0,reputation:0}});
  assert.ok(c.ok);
  return writeApartment({...c.save,slot},{lease:{unitId:'2b'},keys:true},'test-lease');
 };
 assert.ok(writeSave(career('buyer','slot-1'),storage).ok);
 assert.ok(writeSave(career('other','slot-2'),storage).ok);
 const before=loadSave('slot-1',storage).save;
 const purchase=changeRoom(before,room());
 assert.ok(purchase.ok,purchase.reason);
 assert.ok(writeSave(purchase.save,storage).ok);
 const after=loadSave('slot-1',storage).save;
 assert.equal(after.profile.cash,880);
 assert.deepEqual(readRoom(after),room());
 const other=loadSave('slot-2',storage).save;
 assert.equal(other.profile.cash,1000);
 assert.deepEqual(readRoom(other),emptyRoom());
 const stale=changeRoom(before,room([{...item,id:'different'}]));
 assert.ok(stale.ok);
 const refused=writeSave(stale.save,storage);
 assert.equal(refused.ok,false);
 assert.equal(refused.stale,true);
 assert.deepEqual(readRoom(loadSave('slot-1',storage).save),room());
 assert.equal(loadSave('slot-1',storage).save.profile.cash,880);
 const sale=changeRoom(after,emptyRoom());
 assert.ok(sale.ok);
 assert.ok(writeSave(sale.save,storage).ok);
 assert.equal(loadSave('slot-1',storage).save.profile.cash,940);
 assert.deepEqual(readRoom(loadSave('slot-1',storage).save),emptyRoom());
});

test('players place, rotate and remove a physical divider in the real apartment',()=>{
 const scene=buildApartments({settings:{dynamicLights:0}});
 const divider={id:'divide-1',catalogId:'studio-room-divider',x:12.75,z:6.75,rotation:0};
 const placed=changeRoom(save(),room([divider]),{colliders:scene.colliders});
 assert.ok(placed.ok,placed.reason);
 assert.equal(placed.cost,85);
 refreshApartmentFurniture(scene,placed.save);
 const object=scene.playerFurniture.group.getObjectByName('bought:divide-1');
 assert.ok(object?.children.length>5,'visible slatted partition in the world');
 const first=footprint(divider);
 assert.equal(first.maxX-first.minX,1);
 assert.equal(first.maxZ-first.minZ,.25);
 assert.ok(blockedByCapsule(scene.colliders,divider.x,divider.z,0));
 const rotated=changeRoom(placed.save,room([{...divider,rotation:90}]),
   {colliders:scene.colliders.filter(x=>!x.tag?.startsWith('bought:'))});
 assert.ok(rotated.ok,rotated.reason);
 assert.equal(rotated.cost,0);
 const resumed=JSON.parse(JSON.stringify(rotated.save));
 refreshApartmentFurniture(scene,resumed);
 const second=scene.colliders.find(c=>c.tag==='bought:divide-1');
 assert.equal(second.maxX-second.minX,.25);
 assert.equal(second.maxZ-second.minZ,1);
 assert.equal(readRoom(resumed).items[0].rotation,90);
 const sold=changeRoom(resumed,emptyRoom());
 assert.ok(sold.ok,sold.reason);
 refreshApartmentFurniture(scene,sold.save);
 assert.ok(!scene.colliders.some(c=>c.tag==='bought:divide-1'));
});

test('actual 2B cutaway restores ceiling and furniture and never changes gameplay state',()=>{
 const scene=buildApartments({settings:{dynamicLights:0}});
 const purchase=changeRoom(save(),room(),{colliders:scene.colliders});
 assert.ok(purchase.ok,purchase.reason);
 refreshApartmentFurniture(scene,purchase.save);
 const ceiling=scene.root.getObjectByName('apartment-ceiling-unit-2b');
 const owned=scene.playerFurniture.group;
 const frozen=JSON.stringify([scene.colliders,scene.furnitureSeats,purchase.save]);
 const disposed=[];
 const preview=createApartmentBuildPreview(scene,node=>disposed.push(node));
 assert.equal(ceiling.visible,false);
 assert.equal(owned.visible,false);
 preview.render({room:room(),candidate:{...item,x:item.x+.25},valid:true,selected:item.id});
 const root=scene.root.getObjectByName('apartment-2b-build-preview');
 assert.equal(root.getObjectByName('apartment-2b-placement-footprint').material.color.getHex(),0x30e0a1);
 const model=root.getObjectByName('apartment-2b-placement-model');
 assert.ok(model);
 assert.equal(model.getObjectByName('bought:'+item.id).position.x,item.x+.25);
 assert.equal(model.getObjectByName('bought:'+item.id).rotation.y,item.rotation*Math.PI/180);
 assert.equal(root.children.filter(n=>n.getObjectByName('bought:'+item.id)).length,1);
 preview.render({room:room(),candidate:{...item,rotation:90},valid:false,selected:item.id});
 assert.equal(root.getObjectByName('apartment-2b-placement-model').getObjectByName('bought:'+item.id).rotation.y,Math.PI/2);
 assert.ok(disposed.includes(model));
 assert.equal(root.getObjectByName('apartment-2b-placement-footprint').material.color.getHex(),0xff6377);
 assert.equal(frozen,JSON.stringify([scene.colliders,scene.furnitureSeats,purchase.save]));
 preview.render({room:room(),candidate:null,valid:false,selected:null});
 assert.equal(root.getObjectByName('apartment-2b-placement-model'),undefined);
 preview.close();preview.close();
 assert.equal(ceiling.visible,true);
 assert.equal(owned.visible,true);
 assert.equal(scene.root.getObjectByName('apartment-2b-build-preview'),undefined);
 assert.equal(disposed.filter(node=>node===root).length,1);
});
