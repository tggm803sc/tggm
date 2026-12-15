import test from 'node:test';
import assert from 'node:assert/strict';
import {captureMapPng,exportMapGlb} from '../src/world/game/tgg-map-render-export.js';

test('PNG captures the active camera immediately and rejects an empty render',async()=>{
 const scene={}, camera={}, calls=[];
 const renderer={render(s,c){assert.equal(s,scene);assert.equal(c,camera);calls.push('render');},
  domElement:{toBlob(fn,mime){calls.push(mime);fn(new Blob(['test'],{type:mime}));}}};
 const asset=await captureMapPng(renderer,scene,camera);
 assert.deepEqual(calls,['render','image/png']);
 assert.equal(asset.filename,'tgg-chester-render.png');
 renderer.domElement.toBlob=(fn)=>fn(null);
 await assert.rejects(captureMapPng(renderer,scene,camera),/did not return/);
});
test('GLB uses just the district geometry and disposes it on pass or failure',async()=>{
 let disposed=0;
 const district={buildings:[{id:'shop'}]}, root={userData:{dispose(){disposed++;}}};
 const create=d=>{assert.equal(d,district);return root;};
 const buffer=new ArrayBuffer(20), header=new DataView(buffer);
 header.setUint32(0,0x46546c67,true);header.setUint32(4,2,true);header.setUint32(8,20,true);
 const exporter={async parseAsync(obj,options){
  assert.equal(obj,root);assert.equal(obj.name,'TGG Chester Block');
  assert.deepEqual(options,{binary:true,onlyVisible:true});return buffer;
 }};
 const glb=await exportMapGlb(district,create,exporter);
 assert.equal(glb.filename,'tgg-chester-model.glb');
 assert.equal(glb.blob.type,'model/gltf-binary');
 header.setUint32(8,100,true);
 await assert.rejects(exportMapGlb(district,create,exporter),/valid GLB/);
 assert.equal(disposed,2);
});

import * as THREE from 'three';
import { createGeoScene } from '../src/world/game/geo-renderer.js';

test('moving one exported building carries its own glazing, with live-preview batching unchanged',()=>{
 const building=(id,x)=>({id,height:12,rings:[[[x,8],[x+12,8],[x+12,20],[x,20],[x,8]]]});
 const district={roads:[],buildings:[building('studio',16),building('neighbor',40)]};
 const root=createGeoScene(district,{attachBuildingGlazing:true}), preview=createGeoScene(district);
 try{
  const studio=root.getObjectByName('building:studio');
  const glazing=root.getObjectByName('glazing:studio');
  const neighbor=root.getObjectByName('glazing:neighbor');
  assert.equal(glazing.parent,studio);
  assert.equal(root.getObjectByName('facade-glazing'),undefined);
  const pos=n=>n.getWorldPosition(new THREE.Vector3());
  const start=pos(glazing),other=pos(neighbor);
  studio.position.x+=8;
  assert.equal(pos(glazing).x,start.x+8);
  assert.deepEqual(pos(neighbor).toArray(),other.toArray());
  assert.ok(preview.getObjectByName('facade-glazing'));
 }finally{root.userData.dispose();preview.userData.dispose();}
});
