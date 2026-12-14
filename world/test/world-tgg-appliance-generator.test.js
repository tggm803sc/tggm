import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { generateTggFridge } from '../src/world/game/tgg-appliance-generator.js';
import { FURNITURE_CATALOG, emptyRoom, changeRoom, readRoom } from '../src/world/life/furniture-room.js';
import { filterBuildItems } from '../src/world/life/build-kits.js';
import { refreshApartmentFurniture } from '../src/world/game/apartment-furniture.js';

test('TGG fridge generator preserves metric footprint and supports original size and finish', () => {
  for(const options of [{w:.5,d:.5,h:.88,finish:'steel'}, {w:.72,d:.68,h:1.7,finish:'graphite',split:true}]){
    const model=generateTggFridge(options), bounds=new THREE.Box3().setFromObject(model);
    assert.ok(Math.abs(bounds.min.y)<.0001);
    const dims=bounds.getSize(new THREE.Vector3());
    assert.ok(dims.x<=options.w+.0001 && dims.z<=options.d+.0001 && dims.y<=options.h+.0001);
    assert.ok(model.getObjectByName('door-0'));
    assert.equal(!!model.getObjectByName('door-1'),!!options.split);
  }
  for (const bad of [{w:-1},{h:Infinity},{d:12},{finish:'unknown'},{split:'yes'}]) assert.equal(generateTggFridge(bad),null);
});

test('generated fridge is searchable, placed by Build/Buy and retained on reload', () => {
  const [fridge]=filterBuildItems(FURNITURE_CATALOG,{query:'fridge',category:'Appliances'});
  assert.equal(fridge.id,'tgg-compact-fridge');
  const save={profile:{cash:500},world:{life:{apartment:{lease:{unitId:'2b'},keys:true}}}};
  const draft={...emptyRoom(),items:[{id:'unit2b-fridge',catalogId:fridge.id,x:12.25,z:7,rotation:90}]};
  const bought=changeRoom(save,draft);
  assert.ok(bought.ok,bought.reason);assert.equal(save.profile.cash,500);assert.equal(bought.save.profile.cash,355);
  const loaded=JSON.parse(JSON.stringify(bought.save));
  assert.deepEqual(readRoom(loaded),draft);
  const scene={root:new THREE.Group(),colliders:[],furnitureSeats:[]};
  refreshApartmentFurniture(scene,loaded);
  const generated=scene.root.getObjectByName('tgg-generated-fridge');
  assert.ok(generated);
  assert.equal(generated.parent.rotation.y,Math.PI/2);
  assert.equal(scene.colliders[0].tag,'bought:unit2b-fridge');
  assert.equal(scene.furnitureSeats.length,0);
});
