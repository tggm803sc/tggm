import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {buildAvatarHair} from '../src/world/game/avatar-grooming-mesh.js';
import {fitCasualPostedHair} from '../src/world/game/player-drip-mesh.js';
import {PLAYER_IDENTITY,PLAYER_IDENTITY_MOBILE} from '../src/world/game/player-identity.js';

// Actual packaged licensed bind-space mesh samples, not an approximate head
// sphere and not a claim about every pose or real-world anatomy.
function faceMesh(entry){
 const b=readFileSync(new URL('../src/world/assets/characters/'+entry.file,import.meta.url));
 assert.equal(createHash('sha256').update(b).digest('hex'),entry.sha256);
 const size=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+size)),bin=28+size,p=g.meshes[0].primitives[0];
 const geometry=new T.BufferGeometry();
 function accessor(i){
  const a=g.accessors[i],view=g.bufferViews[a.bufferView],offset=bin+(view.byteOffset||0)+(a.byteOffset||0),
    width=a.type==='VEC3'?3:1,bytes=a.componentType===5123?2:4,stride=view.byteStride||bytes*width,
    result=a.componentType===5126?new Float32Array(a.count*width):new Uint32Array(a.count*width);
  for(let j=0;j<a.count;j++)for(let k=0;k<width;k++){
    const pos=offset+j*stride+k*bytes;
    result[j*width+k]=a.componentType===5126?b.readFloatLE(pos):a.componentType===5123?b.readUInt16LE(pos):b.readUInt32LE(pos);
  }
  return result;
 }
 geometry.setAttribute('position',new T.BufferAttribute(accessor(p.attributes.POSITION),3));
 geometry.setIndex(new T.BufferAttribute(accessor(p.indices),1));
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));mesh.updateMatrixWorld(true);return mesh;
}
const ray=new T.Raycaster();
function measureFace(mesh,hair){
 let total=0,occluded=0,depth=0;
 for(let i=0;i<11;i++)for(let j=0;j<9;j++){
   ray.set(new T.Vector3(-.05+i*.01,1.65+j*.005,1),new T.Vector3(0,0,-1));
   const face=ray.intersectObject(mesh)[0],groom=ray.intersectObject(hair)[0];
   if(!face)continue;
   total++;
   if(groom&&groom.point.z>face.point.z+.002){occluded++;depth=Math.max(depth,groom.point.z-face.point.z);}
 }
 return {total,occluded,depth};
}
for(const [low,entry,expected] of [[false,PLAYER_IDENTITY,[12,14,0]],[true,PLAYER_IDENTITY_MOBILE,[10,11,0]]]){
 test('Casual Man '+(low?'mobile':'full')+' existing posted hair clear of sampled central-face rays; preserve original topology and shade',()=>{
  const body=faceMesh(entry);
  for(const [idx,style] of ['wave-fade','short-locs','textured-crop'].entries()){
   const hair=buildAvatarHair({style,low,dimensions:{w:.097,h:.112,d:.112},color:'#21191a',skin:'#513629'});
   hair.position.set(-.008,1.701,-.021);hair.updateMatrixWorld(true);
   // Count both sides for a conservative bind-space geometry intersection.
   const material=hair.material;material.side=T.DoubleSide;
   const attr=hair.geometry.attributes.position,norm=hair.geometry.attributes.normal;
   const beforePosition=Array.from(attr.array),beforeNormal=Array.from(norm.array),beforeColor=Array.from(hair.geometry.attributes.color.array),prior=measureFace(body,hair),count=attr.count;
   assert.equal(prior.total,99);assert.equal(prior.occluded,expected[idx]);
   const changed=fitCasualPostedHair(hair,style),after=measureFace(body,hair);
   assert.equal(after.total,99);assert.equal(after.occluded,0);
   assert.equal(attr.count,count);assert.equal(norm.count,count);assert.equal(hair.material,material);
   assert.deepEqual(Array.from(hair.geometry.attributes.color.array),beforeColor);
   let actualChanged=0;
   for(let i=0;i<count;i++){
    const x=beforePosition[i*3],y=beforePosition[i*3+1],z=beforePosition[i*3+2];
    assert.equal(attr.getX(i),x);assert.equal(attr.getZ(i),z);
    const wasChanged=attr.getY(i)!==y;
    if(wasChanged){
     actualChanged++;assert.ok(attr.getY(i)>y);assert.ok(y+hair.position.y<1.715);
     const n=new T.Vector3().fromBufferAttribute(norm,i);assert.ok(Math.abs(n.length()-1)<1e-5);
    }else for(let k=0;k<3;k++)assert.equal(norm.array[i*3+k],beforeNormal[i*3+k]);
    if(z+hair.position.z<=.020||Math.abs(x+hair.position.x)>=.095||y+hair.position.y>=1.715)assert.equal(attr.getY(i),y);
   }
   if(style==='textured-crop'){assert.equal(changed,0);assert.deepEqual(Array.from(attr.array),beforePosition);assert.deepEqual(Array.from(norm.array),beforeNormal);}
   else {assert.ok(changed>0&&actualChanged>0);}
   console.log(JSON.stringify({style,low,vertices:count,changed,prior,after}));
   hair.geometry.dispose();hair.material.dispose();
  }
  body.geometry.dispose();body.material.dispose();
 });
}
