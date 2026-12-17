import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { refreshApartmentFurniture } from '../src/world/game/apartment-furniture.js';
import { FAMILY_BUILD_UNIT, PRO_ROOM_FORMAT, changeRoom, readRoom, validateRoom } from '../src/world/life/furniture-room.js';
import { nearestPreviewTile } from '../src/world/ui/furniture-build.js';
import { moveCapsule } from '../src/world/game/foot-physics.js';
const family=()=>buildFamilyHome({settings:{detail:'low',dynamicLights:0}});
const input={profile:{cash:2000},world:{entry:{movingDay:{done:['wake']}},life:{apartment:{lease:{unitId:'2b'},keys:true}}}};
const layout=(catalogId='warm-floor-lamp')=>({format:PRO_ROOM_FORMAT,unit:FAMILY_BUILD_UNIT,items:[{id:'family-proof',catalogId,x:-2.25,z:6.25,rotation:180,swatch:'amber-oak'}]});
test('family catalog shapes build in the living room with actual colliders and preserve the 2B lease',()=>{
 const scene=family(), apt=buildApartments({settings:{detail:'low',dynamicLights:0}});
 const apartment={...layout('lounge-chair'),unit:'2b',items:[{id:'apt-proof',catalogId:'lounge-chair',x:12.25,z:7,rotation:180}]};
 const aptBuy=changeRoom(input,apartment,{unit:'2b',colliders:apt.colliders});
 assert.ok(aptBuy.ok,aptBuy.reason);
 for(const id of ['two-seat-sofa','flat-screen-tv','woven-area-rug','warm-floor-lamp','studio-monitor-stand','framed-floor-art','tgg-compact-fridge','kit-modern-plant-1']){
  const room=layout(id); const tile=nearestPreviewTile({...room,items:[]},room.items[0],scene.colliders);
  assert.ok(tile,id);
  const bought=changeRoom(aptBuy.save,room,{unit:FAMILY_BUILD_UNIT,colliders:scene.colliders});
  assert.ok(bought.ok,bought.reason);
  assert.deepEqual(bought.save.world.entry,input.world.entry);
  assert.deepEqual(readRoom(bought.save,'2b'),aptBuy.room);
  assert.equal(readRoom(JSON.parse(JSON.stringify(bought.save)),FAMILY_BUILD_UNIT).items[0].swatch,'amber-oak');
  assert.equal(validateRoom(room,{unit:'2b'}).ok,false);
 }
 const bought=changeRoom(aptBuy.save,layout('two-seat-sofa'),{unit:FAMILY_BUILD_UNIT,colliders:scene.colliders});
 refreshApartmentFurniture(scene,bought.save,()=>{},FAMILY_BUILD_UNIT);
 refreshApartmentFurniture(apt,bought.save,()=>{},'2b');
 assert.ok(scene.root.getObjectByName('bought:family-proof'));
 assert.ok(!apt.root.getObjectByName('bought:family-proof'));
 assert.ok(apt.root.getObjectByName('bought:apt-proof'));
 assert.ok(scene.colliders.some(b=>b.tag==='bought:family-proof'));
 for(const [x,z,x2,z2] of [[0,4,0,6.3],[.3,5.7,2.4,5.7]]){
   const stepped=moveCapsule({x,z,y:0},x2-x,z2-z,scene.colliders);
   assert.ok(!stepped.blocked);
 }
 assert.equal(scene.furnitureSeats.filter(s=>s.id.startsWith('bought:family-proof')).length,2);
});

test('safe family room edges reject the doorway and finish swatches survive the same save',()=>{
 const scene=family(), apt=buildApartments({settings:{detail:'low',dynamicLights:0}});
 const room={...layout('warm-floor-lamp'),finishes:{wall:'sage',floor:'oak'}};
 const blocked={...room,items:[{...room.items[0],x:0,z:5.85}]};
 assert.equal(changeRoom(input,blocked,{unit:FAMILY_BUILD_UNIT,colliders:scene.colliders}).ok,false);
 assert.equal(validateRoom({...room,finishes:{floor:'unknown-shader'}},{unit:FAMILY_BUILD_UNIT}).ok,false);
 const result=changeRoom(input,room,{unit:FAMILY_BUILD_UNIT,colliders:scene.colliders});
 assert.ok(result.ok,result.reason);
 const save=JSON.parse(JSON.stringify(result.save));
 assert.deepEqual(readRoom(save,FAMILY_BUILD_UNIT).finishes,room.finishes);
 assert.equal(readRoom(save,'2b').finishes,undefined);
 const original=scene.root.getObjectByName('floor-living').material;
 refreshApartmentFurniture(scene,save,()=>{},FAMILY_BUILD_UNIT);
 assert.match(scene.root.getObjectByName('floor-living').material.name,/tgg-build-surface-oak/);
 const wall=[];scene.root.traverse(node=>{if(node.userData.buildSurface==='wall')wall.push(node.material.name);});
 assert.ok(wall.some(n=>n==='tgg-build-surface-sage'));
 assert.notEqual(apt.root.getObjectByName('unit-2b').material.name,'tgg-build-surface-oak');
 const reverted=changeRoom(save,{...room,finishes:{wall:'original',floor:'original'}},{unit:FAMILY_BUILD_UNIT,colliders:family().colliders});
 assert.ok(reverted.ok,reverted.reason);
 refreshApartmentFurniture(scene,reverted.save,()=>{},FAMILY_BUILD_UNIT);
 assert.equal(scene.root.getObjectByName('floor-living').material,original);
});
