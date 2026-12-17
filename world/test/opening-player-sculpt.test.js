import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { sculptOpeningPlayer } from '../src/world/game/opening-player-sculpt.js';
import { bindOpeningSurface } from '../src/world/game/opening-character-pbr.js';

async function playerGeometry(asset) {
  const glb = await readFile(new URL('../src/world/assets/characters/identity/'+asset+'.glb',import.meta.url));
  const metadataLength = glb.readUInt32LE(12);
  const doc = JSON.parse(glb.subarray(20,20+metadataLength));
  const primitive = doc.meshes[0].primitives[0];
  function attr(id) {
    const a = doc.accessors[id], b = doc.bufferViews[a.bufferView];
    const size = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
    const type = {5121:[Uint8Array,'readUInt8'],5123:[Uint16Array,'readUInt16LE'],5125:[Uint32Array,'readUInt32LE'],5126:[Float32Array,'readFloatLE']}[a.componentType];
    const [Data, read] = type, width = Data.BYTES_PER_ELEMENT;
    const output = new Data(a.count*size);
    const base = 28 + metadataLength + (b.byteOffset??0) + (a.byteOffset??0);
    for (let i=0;i<a.count;i++) for(let j=0;j<size;j++) {
      output[i*size+j]=glb[read](base+i*(b.byteStride??size*width)+j*width);
    }
    return new THREE.BufferAttribute(output,size,a.normalized??false);
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(attr(primitive.indices));
  for(const [key, name] of Object.entries({POSITION:'position',NORMAL:'normal',JOINTS_0:'skinIndex',WEIGHTS_0:'skinWeight',TEXCOORD_0:'uv'})){
    geo.setAttribute(name,attr(primitive.attributes[key]));
  }
  return geo;
}

for (const asset of ['casual-man-rigged','casual-man-mobile']) {
  test(asset+' keeps exact joints, UVs and draw topology while refining only the face and crown',async()=>{
    const model=await playerGeometry(asset);
    const original=model.getAttribute('position');
    const finish=sculptOpeningPlayer(model);
    assert.equal(sculptOpeningPlayer(model),finish,'geometry reused for this source');
    assert.notEqual(finish,model);
    assert.equal(finish.index,model.index);
    for(const attr of ['uv','skinWeight','skinIndex'])assert.equal(finish.getAttribute(attr),model.getAttribute(attr));
    const points=finish.getAttribute('position');
    let face=0,hair=0;
    for(let i=0;i<original.count;i++){
      const x=original.getX(i), y=original.getY(i), z=original.getZ(i);
      const change=Math.hypot(x-points.getX(i),y-points.getY(i),z-points.getZ(i));
      assert.ok(change<.0035,'keep shape changes within millimetres');
      if(y<=1.58)assert.equal(change,0,'keep body, outfit, hand and foot geometry intact');
      if(change>.0004){ if(y<1.71)face++; else hair++; }
    }
    assert.ok(face>30 && hair>100,JSON.stringify({face,hair}));
    assert.ok(Math.abs(finish.boundingBox.max.y-model.boundingBox.max.y)<.0001);
  });
}

test('opening shader preserves the source hook, gates the detail, and keeps separate skin, weave and shoe responses',()=>{
  const m=new THREE.MeshStandardMaterial();
  m.onBeforeCompile=stage=>{stage.uniforms.source={value:1};};
  const look=bindOpeningSurface(m,'bespoke',false);
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',
    fragmentShader:'#include <common>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <opaque_fragment>'};
  m.onBeforeCompile(shader);
  assert.equal(shader.uniforms.source.value,1);
  assert.equal(shader.uniforms.tggOpeningDetail.value,0);
  look.setEnabled(true);
  assert.equal(shader.uniforms.tggOpeningDetail.value,4);
  look.setEnabled(false);
  assert.equal(shader.uniforms.tggOpeningDetail.value,0);
  for(const phrase of ['float twill','float bomber','float ribs','float strand','float pores','float tggEye','float tggRim','fwidth(p)']){
    assert.ok(shader.fragmentShader.includes(phrase),phrase);
  }
});
