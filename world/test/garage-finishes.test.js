import assert from 'node:assert/strict';
import test from 'node:test';
import { ClampToEdgeWrapping, SRGBColorSpace } from 'three';
import { garageConcrete, garagePlaster, garageWorkbenchTop } from '../src/world/reality/garage-finishes.js';
import { HOME_GARAGE_BAY, buildFamilyHome } from '../src/world/game/family-home.js';

const room = {minX:9,maxX:14.65,minZ:-2.6,maxZ:5.6};
const at = ({ image }, u, v) => {
  const x=Math.min(image.width-1,Math.floor(u*image.width));
  const y=Math.min(image.height-1,Math.floor(v*image.height));
  return image.data[(y*image.width+x)*4];
};

test('garage finishes use small scene-owned PBR albedos with no texture requests', () => {
  const floor=garageConcrete(room);
  const walls=garagePlaster();
  const worktop=garageWorkbenchTop();
  for(const mat of [floor,walls,worktop]){
    assert.ok(mat.isMeshStandardMaterial);
    assert.equal(mat.map.colorSpace,SRGBColorSpace);
    assert.ok(mat.normalMap===null);
    assert.ok(mat.map.image.data.byteLength<=65536);
    assert.ok(mat.map.generateMipmaps);
  }
  assert.equal(floor.map.wrapS,ClampToEdgeWrapping);
  assert.deepEqual(floor.map.image.data,garageConcrete(room).map.image.data);
  const cutU=(11.82-room.minX)/(room.maxX-room.minX);
  assert.ok(at(floor.map,cutU,.72)<at(floor.map,cutU+.04,.72)-7,'the inlaid saw cut is narrower than a tile joint');
  assert.ok(at(walls.map,.38,.1)<at(walls.map,.38,.62),'skirting is readable on low profiles');
});

test('the Mobile Low house keeps the garage surfaces and its original playable collision bounds', () => {
  const home=buildFamilyHome({settings:{mobile:true,detail:'low',dynamicLights:0}});
  const floor=home.root.getObjectByName('floor-garage');
  assert.equal(floor.material.name,'Stackhouse / poured slab');
  assert.equal(floor.position.y,0);
  assert.equal(home.garage.lights,0,'visible practical fixtures do not allocate dynamic lights on low');
  assert.deepEqual(home.garage.starterPark,{x:12.2,z:2.2,heading:0});
  assert.deepEqual(home.colliders.find(box=>box.tag==='garage-workbench'),
    {minX:10.25,maxX:12.5,minZ:-2.40,maxZ:-1.66,tag:'garage-workbench'});
});


test('garage paint is baked into the original albedo and leaves the clear bay tangible', () => {
  const painted=garageConcrete(room,HOME_GARAGE_BAY);
  const unpainted=garageConcrete(room);
  const u=x=>(x-room.minX)/(room.maxX-room.minX);
  const v=z=>(room.maxZ-z)/(room.maxZ-room.minZ);
  assert.equal(painted.map.image.data.byteLength,unpainted.map.image.data.byteLength);
  assert.ok(at(painted.map,u(HOME_GARAGE_BAY.minX),v(2.7)) >
    at(unpainted.map,u(HOME_GARAGE_BAY.minX),v(2.7))+45,'paint has an opaque core for mobile mips without a second material');
  assert.equal(at(painted.map,u(12.5),v(2.8)),at(unpainted.map,u(12.5),v(2.8)),'centre stays poured slab');
  const home=buildFamilyHome({settings:{mobile:true,detail:'low',dynamicLights:0}});
  const panels=home.root.getObjectByName('garage-overhead-sectional-panels');
  assert.ok(panels.isInstancedMesh);
  assert.equal(panels.material.map,null,'sectional surface has no new texture');
  assert.ok(Math.abs(home.doors.find(door=>door.id==='chester-garage-overhead').width-3.2)<1e-8);
  assert.equal(home.garage.lights,0);
});
