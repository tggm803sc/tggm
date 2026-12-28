import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeWeights,blendSurface,srgbToLinear,transitionWeights,paintWeights,createTransitionMesh,bakeFallback,TGG_LAYERS} from './vertex-blend.mjs';
import {makeVertexBlendGLB} from './vertex-blend-demo.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6);
test('normalized finite clamped 2–4 channel weights and zero fallback',()=>{
 for(const n of [2,3,4]){const a=normalizeWeights([-1,2,NaN,0.5],n);close(a.reduce((s,x)=>s+x),1);assert.ok(a.every(x=>x>=0&&x<=1));assert.ok(a.slice(n).every(x=>x===0))}
 assert.deepEqual(normalizeWeights([0,0,0,0],4),[1,0,0,0]);
 assert.throws(()=>normalizeWeights([1,2,3,4],1));assert.throws(()=>normalizeWeights([1,2],2));
});
test('linear color blend, weighted roughness, normalized normal',()=>{
 const s=blendSurface([.5,.5,0,0],TGG_LAYERS.slice(0,2));
 close(s.color[0],(srgbToLinear(.16)+srgbToLinear(.48))/2);close(s.roughness,(.88+.73)/2);close(Math.hypot(...s.normal),1);
});
test('seam equality at shared world coordinates and bounded brush',()=>{
 const a=transitionWeights(0,1),b=transitionWeights(0,1);
 assert.deepEqual(a,b);
 const brush={center:[0,0,1],radius:2,strength:1,layer:2};
 assert.deepEqual(paintWeights(a,[0,0,1],brush),[0,0,1,0]);
 assert.deepEqual(paintWeights(a,[0,0,4],brush),a);
 assert.deepEqual(paintWeights(a,[0,0,1],brush),paintWeights(b,[0,0,1],brush));
});
test('fallback preserves collision geometry and produces opaque valid colors and normals',()=>{
 const m=createTransitionMesh(),b=bakeFallback(m);
 assert.deepEqual(b.positions,m.positions);assert.deepEqual(b.indices,m.indices);
 assert.equal(m.positions.length/3,35);assert.equal(m.indices.length/3,48);
 for(let i=0;i<b.colors.length;i+=4){assert.equal(b.colors[i+3],1);assert.ok(b.colors.slice(i,i+3).every(x=>x>=0&&x<=1))}
});
test('actual deterministic GLB bytes include COLOR_0 and distinct raw/fallback attributes, same collision geometry',()=>{
 const parse=b=>{assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);const len=b.readUInt32LE(12);return {j:JSON.parse(b.subarray(20,20+len)),bin:b.subarray(28+len)}};
 const raw=makeVertexBlendGLB(),fallback=makeVertexBlendGLB({fallback:true});assert.deepEqual(raw,makeVertexBlendGLB());
 const a=parse(raw),b=parse(fallback);assert.equal(a.j.meshes[0].primitives.length,1);assert.equal(a.j.meshes[0].primitives[0].attributes.COLOR_0,2);assert.equal(a.j.accessors[2].type,'VEC4');
 for(const i of [0,3]){const av=a.j.bufferViews[i],bv=b.j.bufferViews[i];assert.deepEqual(a.bin.subarray(av.byteOffset,av.byteOffset+av.byteLength),b.bin.subarray(bv.byteOffset,bv.byteOffset+bv.byteLength))}
 const v=a.j.bufferViews[2];for(let i=v.byteOffset;i<v.byteOffset+v.byteLength;i+=16){let sum=0;for(let j=0;j<4;j++)sum+=a.bin.readFloatLE(i+j*4);close(sum,1)}
 assert.notDeepEqual(raw,fallback);assert.equal(b.j.materials[0].alphaMode,'OPAQUE');assert.equal(b.j.extras.tgg_vertex_blend.mode,'baked_linear_color');
});
