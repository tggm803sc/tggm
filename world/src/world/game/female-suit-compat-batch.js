/** QA feasibility only: preserve the exact shipped female-suit skin/shape and
 * materials while merging two compatible surface pairs. No asset replacement.
 * All guards fail closed before mutating the supplied figure. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const EPS=1e-5;
const close=(a,b,epsilon=EPS)=>a.elements.every((v,i)=>Math.abs(v-b.elements[i])<=epsilon);
const requireGuard=(ok,reason)=>{if(!ok)throw Error('Female suit batching HOLD: '+reason);};
const key=mesh=>[mesh.parent?.name,mesh.name,mesh.material?.name].join('|');
const meshes=model=>{const out=[];model.traverse(n=>{if(n.isSkinnedMesh)out.push(n);});return out;};
const triangles=rows=>rows.reduce((n,m)=>n+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0);

export function canonicalSkinTransform(reference,source){
  requireGuard(reference?.isSkinnedMesh&&source?.isSkinnedMesh,'skinned primitives required');
  requireGuard(reference.skeleton.bones.length===62&&source.skeleton.bones.length===62,'exact 62-joint rig');
  requireGuard(reference.skeleton.bones.every((b,i)=>b===source.skeleton.bones[i]),'shared ordered live bones');
  requireGuard(close(reference.matrixWorld,source.matrixWorld)&&close(reference.bindMatrix,source.bindMatrix)&&
    close(reference.bindMatrixInverse,source.bindMatrixInverse)&&reference.bindMode===source.bindMode,'same world/bind transforms');
  const ref=reference.skeleton.boneInverses,src=source.skeleton.boneInverses;
  requireGuard(ref.length===62&&src.length===62,'complete inverse binds');
  const t=ref[0].clone().invert().multiply(src[0]);
  const p=new THREE.Vector3(),q=new THREE.Quaternion(),scale=new THREE.Vector3();t.decompose(p,q,scale);
  requireGuard([p.x,p.y,p.z,scale.x,scale.y,scale.z].every(Number.isFinite)&&scale.x>0&&
    Math.abs(scale.x-scale.y)<EPS&&Math.abs(scale.x-scale.z)<EPS&&
    Math.abs(q.x)<EPS&&Math.abs(q.y)<EPS&&Math.abs(q.z)<EPS&&Math.abs(Math.abs(q.w)-1)<EPS,'uniform positive bind scale and translation');
  let maxResidual=0;
  for(let i=0;i<62;i++){
    const normalized=ref[i].clone().multiply(t);
    maxResidual=Math.max(maxResidual,...normalized.elements.map((v,k)=>Math.abs(v-src[i].elements[k])));
  }
  requireGuard(maxResidual<=EPS,'all-joint inverse bind transform residual '+maxResidual);
  return {matrix:reference.bindMatrix.clone().invert().multiply(t).multiply(source.bindMatrix),maxResidual};
}
function compatibleGeometry(a,b){
  const keys=Object.keys(a.attributes).sort();
  requireGuard(JSON.stringify(keys)===JSON.stringify(Object.keys(b.attributes).sort()),'matching vertex attributes');
  requireGuard(!!a.index&&!!b.index&&!Object.keys(a.morphAttributes).length&&!Object.keys(b.morphAttributes).length,'indexed non-morph meshes');
  for(const k of keys){const x=a.attributes[k],y=b.attributes[k];
    requireGuard(x.itemSize===y.itemSize&&x.normalized===y.normalized&&x.array.constructor===y.array.constructor,'attribute layout '+k);}
  requireGuard(keys.includes('skinIndex')&&keys.includes('skinWeight'),'unchanged skin indices and weights');
  requireGuard((a.groups?.length||0)<=1&&(b.groups?.length||0)<=1,'no multi-material geometry groups');
}
/** Private straight attribute layout only. Preserve raw index/weight/color
 * data and integer normalization; position/normal get decoded Float32 to avoid
 * clamping a translated bind point in the source's normalized Int16 storage. */
export function privateCanonicalGeometry(source){
  requireGuard(!!source.index&&!Object.keys(source.morphAttributes).length,'indexed no-morph source');
  requireGuard(source.drawRange.start===0&&source.drawRange.count>=source.index.count,'full source draw range');
  const result=new THREE.BufferGeometry();
  const getter=['getX','getY','getZ','getW'];
  for(const [name,attr] of Object.entries(source.attributes)){
    requireGuard(attr.itemSize>=1&&attr.itemSize<=4&&attr.count===source.attributes.position.count,'bounded attribute layout '+name);
    if(name==='position'||name==='normal'){
      const decoded=new Float32Array(attr.count*attr.itemSize);
      for(let i=0;i<attr.count;i++)for(let c=0;c<attr.itemSize;c++)decoded[i*attr.itemSize+c]=attr[getter[c]](i);
      result.setAttribute(name,new THREE.BufferAttribute(decoded,attr.itemSize,false));continue;
    }
    const interleaved=attr.isInterleavedBufferAttribute===true,src=interleaved?attr.data.array:attr.array;
    const raw=new src.constructor(attr.count*attr.itemSize);
    for(let i=0;i<attr.count;i++)for(let c=0;c<attr.itemSize;c++){
      raw[i*attr.itemSize+c]=src[interleaved?i*attr.data.stride+attr.offset+c:i*attr.itemSize+c];
    }
    const next=new THREE.BufferAttribute(raw,attr.itemSize,attr.normalized);
    if(attr.gpuType!==undefined)next.gpuType=attr.gpuType;
    result.setAttribute(name,next);
  }
  result.setIndex(source.index.clone());
  result.morphTargetsRelative=source.morphTargetsRelative;
  return result;
}
export function batchFemaleSuitForReview(figure,{diagnoseRawMerge=false}={}){
  requireGuard(figure?.outfit==='female-suit','only exact existing female-suit outfit');
  figure.lod.updateMatrixWorld(true);
  const original=meshes(figure.model);
  requireGuard(original.length===10&&triangles(original)===6482,'exact ten primitives / 6482 triangles');
  requireGuard(new Set(original.map(key)).size===10,'stable unique primitive identities');
  const locate=(part,mat)=>{const found=original.filter(m=>(m.name==='Suit_'+part||m.parent?.name==='Suit_'+part)&&m.material?.name===mat);
    requireGuard(found.length===1,part+' '+mat+' primitive');return found[0];};
  const pairs=[[locate('Body','Skin'),locate('Feet','Skin')],[locate('Body','Black'),locate('Legs','Black')]];
  const plans=[];
  try{
    for(const [a,b] of pairs){
      requireGuard(a.material===b.material&&a.material?.userData?.tggCastVisual===b.material?.userData?.tggCastVisual,'same exact finished material');
      requireGuard(a.visible===b.visible&&a.castShadow===b.castShadow&&a.receiveShadow===b.receiveShadow&&a.layers.mask===b.layers.mask,'same visibility/render policy');
      compatibleGeometry(a.geometry,b.geometry);
      const {matrix,maxResidual}=canonicalSkinTransform(a,b);
      // Preserve the original utility rejection as an actual QA diagnostic;
      // this read-only call never mutates the original geometry.
      if(diagnoseRawMerge){const rawAttempt=mergeGeometries([a.geometry,b.geometry],false);
        if(rawAttempt){rawAttempt.dispose();throw Error('Female suit batching HOLD: expected raw interleaved merge rejection absent');}}
      const x=privateCanonicalGeometry(a.geometry),y=privateCanonicalGeometry(b.geometry).applyMatrix4(matrix);
      let merged;
      try{merged=mergeGeometries([x,y],false);}finally{x.dispose();y.dispose();}
      requireGuard(!!merged,'compatible merged geometry '+a.material.name);
      merged.computeBoundingBox();merged.computeBoundingSphere();
      const mesh=new THREE.SkinnedMesh(merged,a.material);
      mesh.name='tgg-female-suit-batch-'+a.material.name;
      mesh.position.copy(a.position);mesh.quaternion.copy(a.quaternion);mesh.scale.copy(a.scale);
      mesh.bindMode=a.bindMode;mesh.bind(a.skeleton,a.bindMatrix);
      mesh.visible=a.visible;mesh.castShadow=a.castShadow;mesh.receiveShadow=a.receiveShadow;
      mesh.frustumCulled=a.frustumCulled;mesh.layers.mask=a.layers.mask;mesh.renderOrder=a.renderOrder;
      plans.push({a,b,mesh,aParent:a.parent,bParent:b.parent,maxResidual,offset:a.geometry.attributes.position.count});
    }
  }catch(error){for(const p of plans)p.mesh.geometry.dispose();throw error;}
  const mapping=new Map(original.map(m=>[key(m),{mesh:m,offset:0,count:m.geometry.attributes.position.count}]));
  for(const {a,b,mesh,offset,aParent} of plans){
    mapping.set(key(a),{mesh,offset:0,count:a.geometry.attributes.position.count});
    mapping.set(key(b),{mesh,offset,count:b.geometry.attributes.position.count});
    aParent.add(mesh);a.removeFromParent();b.removeFromParent();
  }
  figure.lod.updateMatrixWorld(true);
  const after=meshes(figure.model);
  let restored=false;
  function restore(){if(restored)return;restored=true;for(const p of plans){
    p.mesh.removeFromParent();p.mesh.geometry.dispose();p.aParent.add(p.a);p.bParent.add(p.b);
  }figure.lod.updateMatrixWorld(true);}
  if(after.length!==8||triangles(after)!==6482){restore();throw Error('Female suit batching HOLD: exact eight parts / unchanged triangles');}
  return {mapping,report:{asset:'female-suit',beforeParts:10,afterParts:8,triangles:6482,
    groups:plans.map(p=>({material:p.mesh.material.name,members:[p.aParent.name+'/'+p.a.name,p.bParent.name+'/'+p.b.name],maxBindResidual:p.maxResidual}))},restore};
}
export function poseFemaleSuitFigure(figure,role,fraction){
  requireGuard(['idle','walk','talk'].includes(role)&&Number.isFinite(fraction)&&fraction>=0&&fraction<1,'bounded pose');
  figure.setRole(role);figure.mixer.stopAllAction();
  requireGuard(!!figure.action&&figure.role===role,'actual authored role clip');
  figure.action.reset().setEffectiveWeight(1).play();
  figure.mixer.setTime(figure.action.getClip().duration*fraction);
  figure.lod.updateMatrixWorld(true);
  return {clip:figure.action.getClip().name,time:figure.action.time};
}
function cpuMatrices(mesh){
  const bm=mesh.bindMatrix,inv=mesh.bindMatrixInverse;
  return mesh.skeleton.bones.map((bone,i)=>inv.clone().multiply(bone.matrixWorld).multiply(mesh.skeleton.boneInverses[i]).multiply(bm));
}
const v3=new THREE.Vector3(),normal=new THREE.Vector3(),outNormal=new THREE.Vector3();
function worldVertex(mesh,i,skinMatrices,normalMatrix,targetP,targetN){
  const g=mesh.geometry;
  v3.fromBufferAttribute(g.attributes.position,i);mesh.applyBoneTransform(i,v3);
  targetP.copy(v3).applyMatrix4(mesh.matrixWorld);
  normal.fromBufferAttribute(g.attributes.normal,i);targetN.set(0,0,0);
  const ids=g.attributes.skinIndex,weights=g.attributes.skinWeight;
  for(let c=0;c<4;c++){
    const component=['getX','getY','getZ','getW'][c],id=ids[component](i),weight=weights[component](i);
    if(!weight)continue;
    const e=skinMatrices[id].elements;
    outNormal.set(e[0]*normal.x+e[4]*normal.y+e[8]*normal.z,e[1]*normal.x+e[5]*normal.y+e[9]*normal.z,e[2]*normal.x+e[6]*normal.y+e[10]*normal.z);
    targetN.addScaledVector(outNormal,weight);
  }
  targetN.applyMatrix3(normalMatrix).normalize();
}
/** Actual CPU skin comparison of every vertex from both independently loaded
 * clones, using the real authored clips (not a generated pose). */
export function compareFemaleSuitPose(reference,candidate,batch,role,fraction){
  const a=poseFemaleSuitFigure(reference,role,fraction),b=poseFemaleSuitFigure(candidate,role,fraction);
  requireGuard(a.clip===b.clip&&Math.abs(a.time-b.time)<1e-9,'same authored clip and time');
  let vertices=0,maxPosition=0,maxNormal=0;
  const p=new THREE.Vector3(),q=new THREE.Vector3(),n=new THREE.Vector3(),m=new THREE.Vector3();
  for(const source of meshes(reference.model)){
    const row=batch.mapping.get(key(source));requireGuard(!!row&&source.material===row.mesh.material,'same original surface material');
    const sa=cpuMatrices(source),sb=cpuMatrices(row.mesh),na=new THREE.Matrix3().getNormalMatrix(source.matrixWorld),nb=new THREE.Matrix3().getNormalMatrix(row.mesh.matrixWorld);
    requireGuard(row.count===source.geometry.attributes.position.count,'exact original vertex mapping');
    for(let i=0;i<row.count;i++){
      worldVertex(source,i,sa,na,p,n);worldVertex(row.mesh,row.offset+i,sb,nb,q,m);
      maxPosition=Math.max(maxPosition,p.distanceTo(q));maxNormal=Math.max(maxNormal,n.distanceTo(m));vertices++;
    }
  }
  requireGuard(maxPosition<=1e-4&&maxNormal<=1e-4,'skinned world parity '+maxPosition+' / '+maxNormal);
  return {role,fraction,clip:a.clip,time:a.time,vertices,maxPosition,maxNormal};
}
