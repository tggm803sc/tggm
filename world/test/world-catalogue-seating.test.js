import test from 'node:test';
import assert from 'node:assert/strict';
import {
 FAMILY_BUILD_UNIT, FAMILY_YARD_UNIT, FURNITURE_CATALOG, catalogFurniture, canReachYardBuild,
 emptyRoom, footprint, furnitureSeatModel, furnitureSlots, validateRoom, yardBuildAreaAt,
} from '../src/world/life/furniture-room.js';
import {
 advanceFurnitureSeat, availableFurnitureSeat, beginFurnitureSeat, furnitureSeatApproaches,
 nearestFurnitureApproach, requestFurnitureStand,
} from '../src/world/game/furniture-seating.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { seatedFurnitureActions } from '../src/world/game/furniture-seat-context.js';
import { TGG_PROCEDURAL_ITEMS } from '../src/world/life/tgg-procedural-catalog.js';

const variant=(form)=>TGG_PROCEDURAL_ITEMS.find(item=>item.form===form)?.id;
const at=(id,catalogId,x,z,rotation=0)=>({id,catalogId,x,z,rotation});

test('all generated variants preserve catalog identity and support their authored sitting/rest function',()=>{
 assert.equal(TGG_PROCEDURAL_ITEMS.length,5000);
 for(const item of TGG_PROCEDURAL_ITEMS){
  assert.equal(catalogFurniture(item.id),item);
  const slots=furnitureSeatModel(item);
  if(item.use==='bed')assert.equal(slots?.[0]?.kind,'sleep',item.id);
  else if(item.seatY)assert.ok(slots?.every(slot=>slot.kind==='sit')&&slots.length,item.id);
  else assert.equal(slots,null,item.id);
 }
 assert.equal(furnitureSeatModel(catalogFurniture('tgg-dining-booth-seat')).length,2);
 assert.equal(furnitureSeatModel(catalogFurniture(variant('picnic-bench'))).length,2);
 assert.equal(furnitureSeatModel(catalogFurniture(variant('settee'))).length,2);
 assert.equal(furnitureSeatModel(catalogFurniture(variant('vocal-suite'))),null);
 assert.ok(FURNITURE_CATALOG.some(item=>item.id==='tgg-build-booth'));
});

test('rotated approach falls back to clear direction and stand retains capsule origin',()=>{
 const item=at('seat','studio-stool',0,0,30);
 const collider=footprint(item);
 const [seat]=furnitureSlots({unit:'2b',items:[item]});
 const [front,side]=furnitureSeatApproaches(seat);
 const wall={minX:front.x-.25,maxX:front.x+.25,minZ:front.z-.25,maxZ:front.z+.25,tag:'front-wall'};
 const obstacles=[collider,wall];
 assert.equal(availableFurnitureSeat([seat],front,obstacles,.01),null);
 const selected=nearestFurnitureApproach([seat],side,obstacles);
 assert.equal(selected.approachX,side.x);
 assert.equal(selected.approachZ,side.z);
 assert.equal(nearestFurnitureApproach([seat],side,obstacles,{occupiedSeatIds:new Set([seat.id])}),null);
 const arrived=availableFurnitureSeat([seat],side,obstacles,.01);
 assert.equal(arrived.id,seat.id);
 const pose={...side,heading:0,y:0};
 const sat=advanceFurnitureSeat(beginFurnitureSeat(arrived,pose),1);
 assert.equal(sat.phase,'seated');
 assert.deepEqual(sat.origin,pose);
 assert.equal(advanceFurnitureSeat(requestFurnitureStand(sat),1),null);
});

test('front-lawn pocket accepts owned outdoor items without opening the driveway or porch path',()=>{
 const room={...emptyRoom(FAMILY_YARD_UNIT),items:[at('picnic',variant('picnic-bench'),5.5,18,45)]};
 assert.equal(yardBuildAreaAt(2.25,23.52)?.id,'front-lawn');
 assert.equal(canReachYardBuild(0,16),false);
 assert.equal(validateRoom(room).ok,true);
 const [a,b]=furnitureSlots(room);
 assert.equal(a.unit,FAMILY_YARD_UNIT);
 assert.equal(a.approachY,0);
 assert.notEqual(a.z,b.z);
 assert.equal(validateRoom({...room,items:[{...room.items[0],x:1}]}).ok,false);
 assert.equal(validateRoom({...room,items:[{...room.items[0],catalogId:'tgg-build-fridge'}]}).ok,false);
});

test('seated context requires permission, real purchased gear and line of reach',()=>{
 const unit=FAMILY_BUILD_UNIT;
 const drinks=at('water',variant('water-station'),-.65,.50);
 const gear=at('mpc',variant('drum-pads'),.40,.85);
 const room={unit,items:[drinks,gear]};
 const seat={x:0,z:0,y:.45,heading:0};
 const breakfast={id:'family-breakfast',role:'dining',x:0,z:1.15};
 const people=[{id:'mia',name:'Mia',x:.95,z:.3}];
 const context={seat,room,people,authored:[breakfast]};
 assert.deepEqual(seatedFurnitureActions(context),[]);
 const permissions={familyMeal:true,notebook:true,gear:true,drink:true,talk:true};
 const actions=seatedFurnitureActions({...context,permissions});
 assert.deepEqual(actions.map(action=>action.kind),['eat','drink','notebook','gear','talk']);
 assert.deepEqual(actions.find(action=>action.kind==='gear').use,{kind:'mix',unit,itemId:'mpc',catalogId:gear.catalogId});
 const wall={minX:-.40,maxX:.40,minZ:.4,maxZ:.6,tag:'wall'};
 assert.equal(seatedFurnitureActions({...context,permissions,colliders:[wall]}).some(action=>action.kind==='eat'),false);
 assert.equal(seatedFurnitureActions({...context,permissions,seat:{...seat,kind:'sleep'}}).length,0);
});

test('all three authored family kitchen chairs have solid models, clean entry and a real breakfast fixture',()=>{
 const home=buildFamilyHome({settings:{dynamicLights:0}});
 const seats=home.furnitureSeats.filter(seat=>seat.id.startsWith('home-dining-'));
 assert.equal(seats.length,3);
 for(const seat of seats){
  const origin={x:seat.approachX,y:0,z:seat.approachZ,heading:seat.heading};
  const collider=home.colliders.find(b=>b.tag===seat.colliderTag);
  assert.ok(collider,seat.id);
  assert.ok(blockedByCapsule([collider],seat.x,seat.z,origin.y));
  const chosen=nearestFurnitureApproach([seat],origin,home.colliders);
  assert.equal(chosen?.id,seat.id);
  const sat=advanceFurnitureSeat(beginFurnitureSeat(chosen,origin),1);
  assert.equal(sat.phase,'seated');
  const actions=seatedFurnitureActions({seat,room:{unit:FAMILY_BUILD_UNIT,items:[]},colliders:home.colliders,
   authored:home.seatedFixtures,permissions:{familyMeal:true}});
  assert.equal(actions[0]?.fixtureId,'family-breakfast');
  assert.deepEqual(requestFurnitureStand(sat).origin,origin);
 }
});
