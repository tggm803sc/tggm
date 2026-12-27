import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {buildChesterDowntownFinish,planChesterDowntownFinish} from '../src/world/game/chester-downtown-finish.js';
import {planChesterDowntown} from '../src/world/geo/chester-downtown.js';
import {buildChesterChurchEastWalk} from '../src/world/game/chester-church-east-walk.js';
import {projectChesterUV,chesterFinish} from '../src/world/game/chester-residential-materials.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';

test('exact original sidewalks and triangle order preserved; only Main/Saluda Main zebra tile UV/material changes',()=>{
 const roads=planChesterDowntown(),sites=planChesterDowntownFinish({roads}),parts=[],flags=[],expectedUV=[];
 for(const {key,crossings} of sites)for(const {road,d,walks} of crossings)for(const point of walks){
   const p=new THREE.PlaneGeometry(1.24,1.01).rotateX(-Math.PI/2).rotateY(Math.atan2(d.x,d.z)).translate(point.x,.033,point.z);
   projectChesterUV(p,1.28,.65);parts.push(p);const target=key==='main-saluda'&&road.label==='Main Street';flags.push(target);
   const position=p.getAttribute('position'),uv=p.getAttribute('uv');
   for(let i=0;i<position.count;i++)expectedUV.push(target?position.getX(i)/2.4:uv.getX(i),target?position.getZ(i)/2.4:uv.getY(i));
 }
 const original=mergeGeometries(parts),r=buildChesterDowntownFinish({roads}),mesh=r.root.getObjectByName('chester-downtown-brick-sidewalks');
 assert.ok(flags.some(Boolean)&&flags.some(v=>!v));
 assert.ok(mesh?.isMesh&&Array.isArray(mesh.material)&&mesh.material.length===2);
 for(const attr of ['position','normal'])assert.deepEqual(Array.from(mesh.geometry.getAttribute(attr).array),Array.from(original.getAttribute(attr).array),attr+' exact');
 assert.deepEqual(Array.from(mesh.geometry.index.array),Array.from(original.index.array),'exact triangle/index order');
 assert.deepEqual(Array.from(mesh.geometry.getAttribute('uv').array),Array.from(new Float32Array(expectedUV)),'only target UV projection changed');
 const groups=mesh.geometry.groups;
 assert.ok(groups.length<=3,'one contiguous target between old bricks, at most two added draw groups');
 const actual=[];for(const group of groups){assert.equal(group.start,actual.length);assert.ok(group.count>0);for(let i=0;i<group.count;i++)actual.push(group.materialIndex);}
 assert.deepEqual(actual,flags.flatMap(flag=>Array(6).fill(flag?1:0)),'all and only target tiles use concrete');
 const targetTiles=flags.filter(Boolean).length;
 assert.ok(targetTiles>=2&&targetTiles<=18,'bounded two original approach strips');
 assert.equal(mesh.material[0].map,chesterFinish('brick'));
 assert.equal(mesh.material[0].color.getHexString(),'b09683');
 const adjacent=buildChesterChurchEastWalk().root.getObjectByName('chester-church-east-pavement').material;
 assert.equal(mesh.material[1].map,adjacent.map);assert.equal(mesh.material[1].color.getHexString(),adjacent.color.getHexString());assert.equal(mesh.material[1].roughness,adjacent.roughness);
 console.log('Main/Saluda existing target tiles='+targetTiles+' original total tiles='+flags.length+' material groups='+groups.length);
});

test('historic civic brick landing and promenade retain their original material; zebra and curb remain separate',()=>{
 const block=buildConnectedChester({streetFrame:true,settings:{mobile:true,dynamicLights:0}});
 const historic=block.root.getObjectByName('chester-historic-pavers');
 assert.equal(historic.material.map,chesterFinish('brick'));
 const road=block.root.getObjectByName('chester-downtown-zebra-crosswalks'),curb=block.root.getObjectByName('chester-downtown-crosswalk-landings');
 assert.equal(road.material.color.getHexString(),'e8e2cd');assert.equal(curb.material.color.getHexString(),'998979');
 assert.equal(road.material.map,null);assert.equal(curb.material.map,null);
});
