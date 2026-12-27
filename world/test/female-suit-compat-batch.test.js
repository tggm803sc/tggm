import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { canonicalSkinTransform,batchFemaleSuitForReview,privateCanonicalGeometry } from '../src/world/game/female-suit-compat-batch.js';
const bytes=readFileSync(new URL('../src/world/assets/characters/cast/female-suit.glb',import.meta.url));
test('exact licensed female source is unchanged, ten primitives / 6482 triangles / four 62-joint ordered skins',()=>{
 const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 assert.equal(hash,'86b2db9b4cc9e03fdc05f673706dccda9bea1a7b');
 const glb=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
 assert.equal(glb.meshes.flatMap(m=>m.primitives).length,10);
 assert.equal(glb.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+glb.accessors[p.indices].count/3,0),6482);
 assert.equal(glb.skins.length,4);for(const skin of glb.skins){assert.equal(skin.joints.length,62);assert.deepEqual(skin.joints,glb.skins[0].joints);}
});
function fixture(){
 const bones=Array.from({length:62},()=>new THREE.Bone());
 const inverse=bones.map((_,i)=>new THREE.Matrix4().makeTranslation(i*.001,i*.005,0));
 const t=new THREE.Matrix4().makeScale(.2,.2,.2);t.setPosition(.1,-.5,.2);
 const obj=matrices=>({isSkinnedMesh:true,skeleton:{bones,boneInverses:matrices},matrixWorld:new THREE.Matrix4(),bindMatrix:new THREE.Matrix4(),bindMatrixInverse:new THREE.Matrix4(),bindMode:'attached'});
 return {a:obj(inverse),b:obj(inverse.map(m=>m.clone().multiply(t))),t};
}
test('uniform bind conversion is identical across every ordered live joint',()=>{
 const {a,b,t}=fixture(),got=canonicalSkinTransform(a,b);
 assert.ok(got.maxResidual<=1e-12);assert.ok(got.matrix.elements.every((v,i)=>Math.abs(v-t.elements[i])<1e-12));
});
test('mismatched joint identity, world binding and one inconsistent inverse bind are rejected',()=>{
 let {a,b}=fixture();b.skeleton.bones=[...b.skeleton.bones];b.skeleton.bones[3]=new THREE.Bone();
 assert.throws(()=>canonicalSkinTransform(a,b),/shared ordered live bones/);
 ({a,b}=fixture());b.matrixWorld.makeTranslation(1,0,0);assert.throws(()=>canonicalSkinTransform(a,b),/same world/);
 ({a,b}=fixture());b.skeleton.boneInverses[40].elements[12]+=.1;assert.throws(()=>canonicalSkinTransform(a,b),/all-joint inverse bind/);
 assert.throws(()=>batchFemaleSuitForReview({outfit:'male-suit'}),/female-suit outfit/);
});

test('private deinterleave preserves raw normalized skin bytes and decodes float position without source writes',()=>{
 const g=new THREE.BufferGeometry(),position=new THREE.InterleavedBuffer(new Int16Array([16384,0,-16384,99,32767,-32767,0,77]),4);
 const weight=new THREE.InterleavedBuffer(new Uint8Array([128,127,0,0,9,64,191,0,0,8]),5);
 g.setAttribute('position',new THREE.InterleavedBufferAttribute(position,3,0,true));
 g.setAttribute('normal',new THREE.InterleavedBufferAttribute(position,3,0,true));
 g.setAttribute('skinWeight',new THREE.InterleavedBufferAttribute(weight,4,0,true));
 g.setAttribute('skinIndex',new THREE.InterleavedBufferAttribute(weight,4,0,false));g.setIndex([0,1,0]);
 const x=privateCanonicalGeometry(g);
 assert.ok(x.attributes.position.array instanceof Float32Array);
 assert.equal(x.attributes.position.normalized,false);
 assert.ok(Math.abs(x.attributes.position.getX(0)-g.attributes.position.getX(0))<1e-7);
 assert.deepEqual(Array.from(x.attributes.skinWeight.array),[128,127,0,0,64,191,0,0]);
 assert.equal(x.attributes.skinWeight.normalized,true);assert.equal(x.attributes.skinIndex.normalized,false);
 x.applyMatrix4(new THREE.Matrix4().makeTranslation(2,0,0));assert.ok(x.attributes.position.getX(0)>2);
 assert.deepEqual(Array.from(position.array),[16384,0,-16384,99,32767,-32767,0,77]);
 assert.deepEqual(Array.from(weight.array),[128,127,0,0,9,64,191,0,0,8]);
 x.dispose();g.dispose();
});
