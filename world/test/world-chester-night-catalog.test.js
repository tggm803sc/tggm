import test from 'node:test';
import assert from 'node:assert/strict';
import { CHESTER_HOUSE_SETBACK } from '../src/world/life/chester-property-layout.js';
import { Group } from 'three';
import { TGG_NIGHT_CATALOG } from '../src/world/life/tgg-night-catalog.js';
import { FAMILY_BUILD_UNIT, FAMILY_YARD_UNIT, FURNITURE_CATALOG, emptyRoom,
  availableInBuildUnit, furnitureIsSolid, footprint, furnitureSlots, readRoom, changeRoom, validateRoom } from '../src/world/life/furniture-room.js';
import { availableBuiltObjectUse, readBuiltObjectPower, useBuiltObject } from '../src/world/game/tgg-built-object-use.js';
import { refreshApartmentFurniture, noteBuiltObjectUse, updatePlacedObjects } from '../src/world/game/apartment-furniture.js';
import { nearestPreviewTile } from '../src/world/ui/furniture-build.js';

const initial=()=>({profile:{cash:10000},world:{entry:{chapterOneKit:false},life:{apartment:{lease:{unitId:'2b'},keys:true}}}});
const item=(catalogId,id='night-check',x=-6,z=5.25)=>({id,catalogId:'tgg-night-'+catalogId,x,z,rotation:0,swatch:'electric-cyan'});
const arrange=(save,unit,entry,{colliders=[]}={})=>{
 const room=emptyRoom(unit),point=nearestPreviewTile(room,entry,colliders);
 assert.ok(point,entry.catalogId+' has a spot in '+unit);
 const moved={...entry,...point};
 const changed=changeRoom(save,{...room,items:[moved]},{unit,colliders});
 assert.ok(changed.ok,changed.reason);
 return {moved,...changed};
};

test('42 original night items share the six real categories and have legal owned placements',()=>{
 assert.ok(TGG_NIGHT_CATALOG.length>=30);
 assert.equal(new Set(TGG_NIGHT_CATALOG.map(i=>i.shape)).size,TGG_NIGHT_CATALOG.length);
 assert.equal(new Set(TGG_NIGHT_CATALOG.map(i=>i.category)).size,6);
 for(const c of TGG_NIGHT_CATALOG){
  const unit=c.placement==='outdoor'?FAMILY_YARD_UNIT:FAMILY_BUILD_UNIT;
  assert.ok(availableInBuildUnit(c,unit),c.id);
  assert.ok(nearestPreviewTile(emptyRoom(unit),{id:'night-check',catalogId:c.id,x:-6,z:unit===FAMILY_YARD_UNIT?-9:5.25,rotation:0},[]),c.id);
 }
 assert.equal(furnitureIsSolid(item('rug-night')),false);
 assert.equal(furnitureIsSolid(item('studio-safe')),true);
 assert.equal(validateRoom({...emptyRoom(FAMILY_YARD_UNIT),items:[item('bbq-cart','wrong',-6,5.5)]}).ok,false);
});

test('indoor sofa cushions and yard seats are saved and live at their actual height',()=>{
 const original=initial(),a=arrange(original,FAMILY_BUILD_UNIT,item('wrap-sectional','sofa')),
  b=arrange(a.save,FAMILY_YARD_UNIT,item('garden-bench','bench',-5,-9));
 const safe=JSON.parse(JSON.stringify(b.save));
 assert.equal(readRoom(safe,FAMILY_BUILD_UNIT).items[0].id,'sofa');
 assert.equal(readRoom(safe,FAMILY_YARD_UNIT).items[0].id,'bench');
 assert.equal(safe.world.entry.chapterOneKit,false);
 assert.equal(safe.profile.cash,original.profile.cash-a.cost-b.cost);
 assert.equal(furnitureSlots(readRoom(safe,FAMILY_BUILD_UNIT)).length,2);
 assert.ok(furnitureSlots(readRoom(safe,FAMILY_YARD_UNIT)).every(s=>s.y>.44));
 const scene={root:new Group(),colliders:[],furnitureSeats:[]};
 refreshApartmentFurniture(scene,safe,null,FAMILY_BUILD_UNIT);
 refreshApartmentFurniture(scene,safe,null,FAMILY_YARD_UNIT);
 assert.equal(scene.colliders.length,2);
 assert.equal(scene.furnitureSeats.length,4);
 assert.ok(scene.root.getObjectByName('player-furniture-family-yard'));
 assert.ok(scene.root.getObjectByName('player-furniture-family-living'));
});

test('RGB light has a real reachable control and power survives Continue only for that item/room',()=>{
 const a=arrange(initial(),FAMILY_BUILD_UNIT,item('rgb-totem','rgb'));
 const room=readRoom(a.save,FAMILY_BUILD_UNIT);
 const solids=room.items.map(footprint);
 const entry=room.items[0];
 const used=availableBuiltObjectUse(room,{x:entry.x,z:entry.z+.72},solids);
 assert.equal(used.kind,'lights');
 assert.equal(useBuiltObject(a.save,{...used,itemId:'not-owned'}).ok,false);
 const power=useBuiltObject(a.save,used,{at:3000});
 assert.equal(power.power,true);
 const resumed=JSON.parse(JSON.stringify(power.save));
 assert.equal(readBuiltObjectPower(resumed,FAMILY_BUILD_UNIT,entry),true);
 assert.equal(readBuiltObjectPower(resumed,FAMILY_YARD_UNIT,entry),false);
 const scene={root:new Group(),colliders:[],furnitureSeats:[]};
 refreshApartmentFurniture(scene,resumed,null,FAMILY_BUILD_UNIT);
 const model=scene.playerFurniture.group.getObjectByName('bought:rgb');
 const powered=[];
 model.traverse(node=>{if(node.userData.nightEmitter)powered.push(node.material);});
 assert.ok(powered.length>0);
 assert.ok(powered.some(m=>m.emissiveIntensity>0||m.color?.getHex()===m.userData.tggPowerTint));
 const off=useBuiltObject(resumed,used,{at:3100});
 assert.equal(off.power,false);
 assert.equal(noteBuiltObjectUse(scene,used,{power:off.power,now:3.1}),true);
 updatePlacedObjects(scene,5);
 assert.equal(readBuiltObjectPower(off.save,FAMILY_BUILD_UNIT,entry),false);
 assert.equal(off.save.profile.cash,a.save.profile.cash);
 assert.equal(FURNITURE_CATALOG.some(d=>d.id==='tgg-night-studio-safe'&&d.use==='store'),true);
});

test('a saved yard keeps house-local coordinates while town furniture, solids and seat approaches follow the setback',()=>{
 const a=arrange(initial(),FAMILY_YARD_UNIT,item('garden-bench','bench',-5,-9));
 const saved=JSON.parse(JSON.stringify(a.save));
 const home={root:new Group(),colliders:[],furnitureSeats:[]};
 const town={root:new Group(),colliders:[],furnitureSeats:[],familyPlotOffsetZ:-CHESTER_HOUSE_SETBACK};
 for(const scene of [home,town])refreshApartmentFurniture(scene,saved,null,FAMILY_YARD_UNIT);
 const group=scene=>scene.playerFurnitureByUnit[FAMILY_YARD_UNIT].group;
 assert.equal(group(town).position.z, -CHESTER_HOUSE_SETBACK);
 assert.equal(group(home).children[0].position.z,group(town).children[0].position.z);
 assert.equal(town.colliders[0].minZ,home.colliders[0].minZ-CHESTER_HOUSE_SETBACK);
 assert.equal(town.furnitureSeats[0].approachZ,home.furnitureSeats[0].approachZ-CHESTER_HOUSE_SETBACK);
 assert.equal(readRoom(saved,FAMILY_YARD_UNIT).items[0].z,a.moved.z);
});
