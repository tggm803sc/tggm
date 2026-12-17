import { CHESTER_HOUSE_SETBACK, familyToChester } from '../src/world/life/chester-property-layout.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {noteBuiltObjectUse,updatePlacedObjects,refreshApartmentFurniture,
 createApartmentFurnitureGhost,setApartmentFurnitureGhostValidity} from '../src/world/game/apartment-furniture.js';
import {useBuiltObject} from '../src/world/game/tgg-built-object-use.js';
import {FAMILY_BUILD_UNIT,FAMILY_YARD_UNIT,changeRoom,emptyRoom,readRoom} from '../src/world/life/furniture-room.js';

const scene=(name='scene-family-home')=>{const root=new THREE.Group();root.name=name;return {root,colliders:[],furnitureSeats:[]};};
const floor=FAMILY_BUILD_UNIT,yard=FAMILY_YARD_UNIT;
const item=(id,catalogId,x=-2.125,z=6.12,rotation=0)=>({id,catalogId,x,z,rotation});
function buy(s,i,u=floor){
 const b=changeRoom(s,{...emptyRoom(u),items:Array.isArray(i)?i:[i]},{unit:u});
 assert.ok(b.ok,b.reason);return b.save;
}
function tick(s,count,low=false,start=0){
 for(let i=0;i<count;i++)updatePlacedObjects(s,start+i/60,1/60,low);
}

test('mounted actual upstream floor lamp fades, persists its on/off toggle, and ghosts retint without new material',()=>{
 const i=item('lamp','warm-floor-lamp'),s=scene();
 const save=buy({profile:{cash:1600}},i);
 refreshApartmentFurniture(s,save,undefined,floor);
 const m=s.root.getObjectByName('bought:lamp').children.find(n=>n.userData.nightEmitter).material;
 const selected={kind:'lights',unit:floor,itemId:i.id,catalogId:i.catalogId};
 const on=useBuiltObject(save,selected,{at:1});
 assert.ok(on.ok&&on.power);
 assert.ok(noteBuiltObjectUse(s,selected,{power:on.power,now:1}));
 assert.equal(m.emissiveIntensity,0);
 tick(s,1);assert.ok(m.emissiveIntensity>0&&m.emissiveIntensity<.6);
 tick(s,80);assert.ok(m.emissiveIntensity>1.5);
 const continued=scene();refreshApartmentFurniture(continued,JSON.parse(JSON.stringify(on.save)),undefined,floor);
 assert.ok(continued.root.getObjectByName('bought:lamp').children.find(n=>n.userData.nightEmitter).material.emissiveIntensity>1.5);
 const ghost=createApartmentFurnitureGhost(i,false,floor),old=ghost.getObjectByName('doorway-clearance-footprint').material;
 setApartmentFurnitureGhostValidity(ghost,true);
 assert.equal(ghost.getObjectByName('doorway-clearance-footprint').material,old);
 assert.equal(old.color.getHex(),0x67efac);assert.ok(ghost.getObjectByName('build-footprint-counter-rotation'));
});
test('the upstream 75-inch cinema display animates while the alternate low-motion TV frame is static',()=>{
 const i=item('tv','tgg-night-wide-tv'),s=scene();
 refreshApartmentFurniture(s,buy({profile:{cash:1600}},i),undefined,floor);
 const mat=s.root.getObjectByName('build-power-display').material;
 const shader={uniforms:{},vertexShader:'#include <common>\n#include <uv_vertex>',
  fragmentShader:'#include <common>\n#include <emissivemap_fragment>'};
 mat.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/tggTvPower/);
 assert.ok(noteBuiltObjectUse(s,{unit:floor,kind:'watch',itemId:i.id,catalogId:i.catalogId},{now:0}));
 tick(s,89);assert.equal(shader.uniforms.tggTvPower.value,1);assert.ok(shader.uniforms.tggTvClock.value>1);
 tick(s,180,true,2);assert.equal(shader.uniforms.tggTvClock.value,0);
 tick(s,1400,false,5);assert.equal(shader.uniforms.tggTvPower.value,0);
});
test('fan builds a real blade rotor but Mobile Low holds its transform',()=>{
 const i=item('fan','tgg-build-fan',-8,-4.95),s=scene();
 refreshApartmentFurniture(s,buy({profile:{cash:1600}},i),undefined,floor);
 const rotor=s.root.getObjectByName('build-power-rotor');assert.equal(rotor.children.length,5);
 assert.ok(noteBuiltObjectUse(s,{unit:floor,kind:'lights',itemId:i.id,catalogId:i.catalogId},{power:true,now:0}));
 tick(s,80);assert.notEqual(rotor.rotation.y,0);
 const angle=rotor.rotation.y;tick(s,90,true,4);assert.equal(rotor.rotation.y,angle);
});
test('street yard mounts saved front, drive-edge and rear props once; world checks keep blocked front prop out without deleting it',()=>{
 const items=[item('front','tgg-night-garden-bench',5.25,18),item('rear','tgg-night-bbq-cart',-5,-9.5),
  item('edge','tgg-night-bistro-table',-8.35,8.5)];
 const save=buy({profile:{cash:3000}},items,yard),street=scene('scene-neighborhood');
 refreshApartmentFurniture(street,save,undefined,yard);
 const layout=street.playerFurnitureByUnit[yard];
 const expected=familyToChester(items[0]).z;
 assert.equal(layout.group.position.z,-CHESTER_HOUSE_SETBACK);
 assert.equal(layout.group.children.length,3);
 const front=layout.group.getObjectByName('bought:front');
 assert.equal(front.getWorldPosition(new THREE.Vector3()).z,expected);
 assert.ok(street.colliders.some(b=>b.tag==='bought:front'&&b.minZ>expected-.4&&b.maxZ<expected+.4));
 const frontSeat=layout.seats[0];
 assert.equal(frontSeat.z,expected);assert.equal(frontSeat.approaches[0].z,frontSeat.approachZ);
 const blocking=scene('scene-neighborhood');blocking.colliders.push({minX:4,maxX:7,minZ:expected-1,maxZ:expected+1,tag:'test-obstacle'});
 refreshApartmentFurniture(blocking,save,undefined,yard);
 assert.equal(blocking.playerFurnitureByUnit[yard].group.children.length,2);
 assert.equal(readRoom(save,yard).items.length,3);
});
