import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { writeApartment } from '../src/world/life/apartments.js';
import { PRO_ROOM_FORMAT, changeRoom, readRoom, footprint, validateRoom } from '../src/world/life/furniture-room.js';
import { createApartmentFurnitureGhost, refreshApartmentFurniture } from '../src/world/game/apartment-furniture.js';
import { buildBuyHistory } from '../src/world/ui/build-buy-history.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { Group } from 'three';
import { buildInterior } from '../src/world/game/interiors.js';
import { buildStudio } from '../src/world/game/studio.js';
import { venueById } from '../src/world/venues.js';
import { installDom } from './fixtures/headless-dom.js';

installDom();

const apartment={id:'pro-chair',catalogId:'lounge-chair',x:12.468,z:6.924,rotation:151.7,swatch:'meridian-teal'};
const studio={...apartment,id:'studio-table',catalogId:'side-table',x:4.997,z:-3.412,rotation:29.8,swatch:'amber-oak'};
const room=(unit,items)=>({format:PRO_ROOM_FORMAT,unit,items});
const career=()=>{
 const c=createCareerSave({profile:{id:'slice3',name:'Jordan',careerId:'producer',districtId:'runway',cash:1000,xp:0,reputation:0}});
 assert.ok(c.ok);
 return writeApartment({...c.save,slot:'slot-1'},{lease:{unitId:'2b'},keys:true},'fixture');
};
test('free-placement uses conservative rotated collision geometry and rejects doorway and avatar clearance',()=>{
 assert.ok(validateRoom(room('2b',[apartment])).ok);
 const b=footprint(apartment);
 assert.ok(b.maxX-b.minX>.75);
 assert.match(validateRoom(room('2b',[{...apartment,z:5.25}])).reason,/doorway/);
 assert.match(validateRoom(room('808',[{...studio,x:0,z:3}]),{unit:'808'}).reason,/doorway/);
 assert.match(validateRoom(room('2b',[apartment]),{player:{x:apartment.x,z:apartment.z}}).reason,/Jordan/);
 assert.equal(validateRoom(room('2b',[{...apartment,swatch:'unknown'}])).ok,false);
 assert.equal(validateRoom(room('808',[studio]),{unit:'2b'}).ok,false);
});
test('apartment and studio preserve separate saves, materials and cash after normal storage reload',()=>{
 const values=new Map();
 const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
 assert.ok(writeSave(career(),storage).ok);
 const a=changeRoom(loadSave('slot-1',storage).save,room('2b',[apartment]));
 assert.ok(a.ok,a.reason);
 assert.ok(writeSave(a.save,storage).ok);
 const s=changeRoom(loadSave('slot-1',storage).save,room('808',[studio]),{unit:'808'});
 assert.ok(s.ok,s.reason);
 assert.ok(writeSave(s.save,storage).ok);
 const restored=loadSave('slot-1',storage).save;
 assert.deepEqual(readRoom(restored),room('2b',[apartment]));
 assert.deepEqual(readRoom(restored,'808'),room('808',[studio]));
 assert.equal(restored.profile.cash,815);
 const recolor=changeRoom(restored,room('808',[{...studio,swatch:'chestnut-vinyl'}]),{unit:'808'});
 assert.ok(recolor.ok);assert.equal(recolor.cost,0);
 const scene={root:new Group(),colliders:[]};
 refreshApartmentFurniture(scene,recolor.save,undefined,'808');
 const mesh=scene.playerFurniture.group.children[0].children[0];
 assert.equal(mesh.material.color.getHexString(),'9c5c54');
 assert.equal(blockedByCapsule(scene.colliders,0,5.5,0),null);
 assert.equal(blockedByCapsule(scene.colliders,studio.x,studio.z,0)?.tag,'bought:studio-table');
 const preview=createApartmentFurnitureGhost(studio,true);
 assert.ok(preview.getObjectByName('doorway-clearance-footprint'));
 assert.equal(preview.userData.placementValid,true);
});
test('undo and redo track drafts without purchases and clear redo on divergent edits',()=>{
 const original=room('2b',[]),a=room('2b',[apartment]);
 const clone=room('2b',[apartment,{...apartment,id:'clone',catalogId:'side-table',x:13.45,z:7.1}]);
 const history=buildBuyHistory(original);
 assert.equal(history.canUndo,false);
 assert.deepEqual(history.stage(a),a);
 assert.deepEqual(history.stage(clone),clone);
 assert.deepEqual(history.undo(),a);
 assert.deepEqual(history.undo(),original);
 assert.deepEqual(history.redo(),a);
 assert.equal(history.canRedo,true);
 assert.deepEqual(history.stage({...a,items:[{...apartment,swatch:'amber-oak'}]}).items[0].swatch,'amber-oak');
 assert.equal(history.canRedo,false);
});

test('authored Studio 808 venue has the editor outside the active console, with an unobstructed doorway',()=>{
 const scene=buildInterior(venueById('studio-808'), {settings:{dynamicLights:0}});
 assert.deepEqual(scene.buildBuy,{x:5,z:-2.1,radius:.62});
 assert.ok(scene.grounds.some(g=>g.minX<=scene.buildBuy.x&&g.maxX>=scene.buildBuy.x&&g.minZ<=scene.buildBuy.z&&g.maxZ>=scene.buildBuy.z));
 assert.equal(buildStudio({settings:{dynamicLights:0}}).buildBuy,undefined,'legacy mission room is not a second editor');
 const purchase=changeRoom(career(),room('808',[studio]),{unit:'808',colliders:scene.colliders,player:scene.buildBuy});
 assert.ok(purchase.ok,purchase.reason);
 refreshApartmentFurniture(scene,purchase.save,undefined,'808');
 assert.equal(scene.colliders.filter(b=>b.tag==='bought:studio-table').length,1);
 for(let z=-4.25;z<=scene.doorExit.z;z+=.25)
  assert.equal(blockedByCapsule(scene.colliders,0,z,0),null,'console-to-door path at z='+z);
});
