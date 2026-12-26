import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3} from 'three';
import {buildNeighbourhood} from '../src/world/game/chester.js';
import {STORES} from '../src/world/life/neighborhood.js';
import {CHESTER_CAREER_STAGES,chesterCareerPoint} from '../src/world/chester-career-route.js';
import {secondSpinDisplayMap} from '../src/world/game/chester-second-spin-art.js';
const row=STORES.find(s=>s.id==='second-spin'),scene=buildNeighbourhood({settings:{mobile:true,detail:'low',quality:'low',dynamicLights:0}});
scene.root.updateMatrixWorld(true);
const close=(a,b)=>Math.abs(a-b)<1e-5;
test('same filled original Second Spin footprint, no local entry and unchanged public cue',()=>{
 const hits=scene.colliders.filter(c=>c.tag==='records'&&c.minX===29&&c.maxX===39);
 assert.equal(hits.length,1);assert.deepEqual(hits[0],{minX:29,maxX:39,minZ:19,maxZ:27,tag:'records',maxY:4});
 const body=scene.root.getObjectByName('chester-second-spin-solid-facade'),b=new Box3().setFromObject(body);
 assert.ok(body?.isMesh&&close(b.min.x,29)&&close(b.max.x,39)&&close(b.min.z,19)&&close(b.max.z,27));
 assert.ok(body.material.map?.name==='chester-finish-clapboard'&&!body.material.transparent);
 assert.ok(!scene.doors.some(d=>d.id.includes('second-spin')),'local facade is not a new interactive room');
 const site=CHESTER_CAREER_STAGES.find(s=>s.id==='second-spin').site,point=chesterCareerPoint(site,'scene-neighborhood');
 assert.deepEqual({x:point.x,z:point.z},{x:40.3,z:18.5});
});
test('abstract original record display is opaque; existing window dimensions retained and no extra copyrighted media',()=>{
 const display=scene.root.getObjectByName('chester-second-spin-opaque-record-display');
 assert.ok(display?.isMesh);assert.equal(display.material.transparent,false);
 assert.equal(display.material.map,secondSpinDisplayMap());
 assert.equal(display.material.map.image.width,256);assert.equal(display.material.map.image.height,64);
 const b=new Box3().setFromObject(display);assert.ok(close(b.max.x-b.min.x,row.w-1.4)&&close(b.max.y-b.min.y,1.3)&&close(b.max.z-b.min.z,.08));
});
test('one original merged visual trim batch, physically scaled and outside decorative door',()=>{
 const art=scene.root.getObjectByName('chester-second-spin-facade-dressing');
 assert.ok(art?.isMesh);assert.deepEqual(art.userData.artReceipt,{id:'chester-second-spin',original:true,visualOnly:true,nonEnterable:true,pieces:9,drawMeshes:1,triangles:108});
 const b=new Box3().setFromObject(art);
 assert.ok(b.min.x>=29&&b.max.x<37.25&&b.min.z>18.89&&b.max.z<=19.01&&b.min.y>=0&&b.max.y<2.5);
 assert.equal(art.geometry.index.count/3,108);assert.equal(art.material.vertexColors,true);
});
