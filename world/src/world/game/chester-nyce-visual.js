/** Private exact male-hoodie batching, frozen reviewed geometry contract. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { privateCanonicalGeometry,canonicalSkinTransform } from './female-suit-compat-batch.js';
import {buildAvatarHair} from './avatar-grooming-mesh.js';
import {loadAuthoredCharacter,createAuthoredFigure} from './characters.js';
import {createNearHumanVisual,NEAR_HUMAN_RANGE} from './near-human-reservation.js';
const requireGuard=(ok,why)=>{if(!ok)throw Error('Male hoodie compatibility HOLD: '+why);};
const key=m=>[m.parent?.name,m.name,m.material?.name].join('|');
const meshes=model=>{const out=[];model.traverse(n=>{if(n.isSkinnedMesh)out.push(n);});return out;};
const tris=rows=>rows.reduce((n,m)=>n+m.geometry.index.count/3,0);
function materialSignature(m){const j=m.toJSON();delete j.uuid;delete j.name;delete j.color;delete j.vertexColors;return JSON.stringify(j);}
function batchMaleHoodieForReview(figure){
 requireGuard(figure.outfit==='male-hoodie','exact outfit');
 figure.lod.updateMatrixWorld(true);const original=meshes(figure.model);
 requireGuard(original.length===10&&tris(original)===6206&&new Set(original.map(key)).size===10,'actual 6206-triangle inventory');
 const specs=[
   {tag:'skin',tint:false,parts:[['Casual_Body','Cube008','Skin',1790],['Casual_Legs','Cube005','Skin',276]]},
   {tag:'cloth',tint:true,parts:[['Casual_Body','Cube008_1','Purple',1258],['Casual_Legs','Cube005_1','LightBlue',482]]},
 ];
 const plans=[];
 try{
  for(const spec of specs){
   const rows=spec.parts.map(([parent,name,material,tri])=>{
     const match=original.filter(m=>m.parent?.name===parent&&m.name===name&&m.material.name===material&&m.geometry.index.count/3===tri);
     requireGuard(match.length===1,'unique exact source part '+name);return match[0];});
   const ref=rows[0],raw=rows.map(m=>m.material);
   requireGuard(rows.every(x=>x.visible===ref.visible&&x.castShadow===ref.castShadow&&x.receiveShadow===ref.receiveShadow&&x.layers.mask===ref.layers.mask&&x.frustumCulled===ref.frustumCulled&&x.renderOrder===ref.renderOrder),'same visibility/render policy '+spec.tag);
   if(spec.tint){requireGuard(raw.every(m=>m.isMeshStandardMaterial&&m.userData?.tggCastVisual==='cloth'&&m.vertexColors&&!m.map&&!m.transparent&&m.opacity===1&&materialSignature(m)===materialSignature(raw[0])),'identical non-color cloth render material');}
   else requireGuard(raw.every(m=>m===raw[0]&&m.userData?.tggCastVisual==='body-skin'&&!m.vertexColors),'identical actual body skin material');
   const attrs=spec.tint?['color','normal','position','skinIndex','skinWeight']:['normal','position','skinIndex','skinWeight'];
   requireGuard(rows.every(m=>JSON.stringify(Object.keys(m.geometry.attributes).sort())===JSON.stringify(attrs)&&!!m.geometry.index&&!Object.keys(m.geometry.morphAttributes).length),'exact finished vertex layout '+spec.tag);
   for(const row of rows){
     for(const name of attrs){const a=ref.geometry.attributes[name],b=row.geometry.attributes[name];requireGuard(a.itemSize===b.itemSize&&a.normalized===b.normalized&&a.array.constructor===b.array.constructor,'exact shared attribute layout '+name);}
   }
   const privateParts=[],binds=[];let geometry=null,material=null,mesh=null;
   try{
     for(const row of rows){
       const t=canonicalSkinTransform(ref,row);requireGuard(t.maxResidual<=1e-6,'all-joint bound');
       const g=privateCanonicalGeometry(row.geometry);privateParts.push(g);g.applyMatrix4(t.matrix);
       binds.push({primitive:row.name,residual:t.maxResidual,transform:t.matrix.toArray()});
       if(spec.tint){
         const source=g.attributes.color;requireGuard(source?.itemSize===3&&source.count===g.attributes.position.count&&source.array instanceof Float32Array&&!source.normalized,'actual finished Float32 shade');
         const color=new Float32Array(source.count*3),effective=new THREE.Color();for(let i=0;i<source.count;i++){effective.fromBufferAttribute(source,i).multiply(row.material.color);color.set(effective.toArray(),i*3);}
         g.setAttribute('color',new THREE.BufferAttribute(color,3));
       }
     }
     geometry=mergeGeometries(privateParts,false);requireGuard(!!geometry&&geometry.index.count/3===tris(rows),'exact merged triangles');
     geometry.computeBoundingBox();geometry.computeBoundingSphere();
     material=spec.tint?raw[0].clone():raw[0];
     if(spec.tint){material.name='tgg-male-hoodie-review-cloth';material.color.setRGB(1,1,1);material.vertexColors=true;requireGuard(materialSignature(material)===materialSignature(raw[0]),'same noncolor finish');}
     mesh=new THREE.SkinnedMesh(geometry,material);mesh.name='tgg-male-hoodie-review-'+spec.tag;
     mesh.position.copy(ref.position);mesh.quaternion.copy(ref.quaternion);mesh.scale.copy(ref.scale);mesh.bindMode=ref.bindMode;mesh.bind(ref.skeleton,ref.bindMatrix);
     mesh.visible=ref.visible;mesh.castShadow=ref.castShadow;mesh.receiveShadow=ref.receiveShadow;mesh.frustumCulled=ref.frustumCulled;mesh.layers.mask=ref.layers.mask;mesh.renderOrder=ref.renderOrder;
     plans.push({spec,rows,parents:rows.map(x=>x.parent),mesh,binds});
   }catch(e){geometry?.dispose();if(spec.tint)material?.dispose();throw e;}
   finally{for(const g of privateParts)g.dispose();}
  }
 }catch(e){for(const p of plans){p.mesh.geometry.dispose();if(p.spec.tint)p.mesh.material.dispose();}throw e;}
 const mapping=new Map(original.map(m=>[key(m),{mesh:m,offset:0,count:m.geometry.attributes.position.count}]));
 for(const p of plans){let offset=0;for(const row of p.rows){const count=row.geometry.attributes.position.count;mapping.set(key(row),{mesh:p.mesh,offset,count,tint:p.spec.tint});offset+=count;}
   p.parents[0].add(p.mesh);for(const row of p.rows)row.removeFromParent();}
 let restored=false;const restore=()=>{if(restored)return;restored=true;for(const p of plans){p.mesh.removeFromParent();p.mesh.geometry.dispose();if(p.spec.tint)p.mesh.material.dispose();p.rows.forEach((m,i)=>p.parents[i].add(m));}};
 const after=meshes(figure.model);if(after.length!==8||tris(after)!==6206){restore();throw Error('Male hoodie compatibility HOLD: exact eight parts and triangle count');}
 return {mapping,restore,report:{asset:'male-hoodie',beforeParts:10,afterParts:8,triangles:6206,finishedLinearVertexShadingPreserved:true,
   groups:plans.map(p=>({tag:p.spec.tag,members:p.rows.map(x=>x.name),triangles:tris(p.rows),binds:p.binds}))}};
}

export const NYCE_VISUAL_ID='nyce-the-rapper';
const LOOK=Object.freeze({hair:'cornrows',sourceHairColor:'#492e18',charcoal:'#303238',warm:'#ae9483'});
function check(ok,reason){if(!ok)throw Error('Nyce appearance HOLD: '+reason);}
function visibleInventory(model){
 let meshes=0,triangles=0;
 model.traverseVisible(m=>{if(m.isMesh){meshes++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});
 return {meshes,triangles};
}
export function createNyceDetail(resource,npc){
 check(resource?.id==='male-hoodie'&&npc?.id===NYCE_VISUAL_ID&&npc.appearance.bodyPreset==='male-hoodie'&&npc.appearance.accent===LOOK.warm,'exact original pilot cue/rig');
 const role=npc.idle.role==='walk'?'idle':npc.idle.role;
 const figure=createAuthoredFigure({resource,proxySeed:(npc.actorId||npc.id).length+107,role});
 let batch=null,hair=null,stock=null,disposed=false;
 function dispose(){
   if(disposed)return;disposed=true;
   figure.lod.removeFromParent();
   if(hair){hair.removeFromParent();hair.geometry.dispose();hair.material.dispose();}
   if(stock)stock.visible=true;
   batch?.restore();figure.dispose();
 }
 try{
   // Same untouched pre-animation pose as frozen QA viewer; the source
   // vertices are measured before applying any material or pose variation.
   const sourceTop=figure.model.getObjectByName('Cube008_1'),head=figure.model.getObjectByName('Head');
   stock=figure.model.getObjectByName('Cube014_3');
   figure.lod.updateMatrixWorld(true);
   check(sourceTop?.parent.name==='Casual_Body'&&sourceTop.material.name==='Purple'&&stock?.material.color.getHexString()==='492e18','exact source hair/top');
   const p=new THREE.Vector3(),mask=Array.from({length:sourceTop.geometry.attributes.position.count},(_,i)=>{
     p.fromBufferAttribute(sourceTop.geometry.attributes.position,i);sourceTop.applyBoneTransform(i,p);sourceTop.localToWorld(p);
     return 1-THREE.MathUtils.smoothstep(p.y,.995,1.045);
   });
   const warm=mask.filter(x=>x>.5).length,blend=mask.filter(x=>x>.001&&x<=.5).length,charcoal=mask.filter(x=>x<=.001).length;
   check(warm===440&&blend===165&&charcoal===1921,'exact frozen trim mask');
   const sourceKey=key(sourceTop);
   batch=batchMaleHoodieForReview(figure);
   check(stock?.isSkinnedMesh&&stock.material.name==='Hair'&&stock.geometry.index.count/3===1404&&head?.isBone,'exact original stock hair and Head');
   const row=batch.mapping.get(sourceKey);
   check(row?.tint===true&&row.count===mask.length,'exact torso cloth range');
   const sourceShade=sourceTop.geometry.attributes.color,colors=row.mesh.geometry.attributes.color,base=new THREE.Color(LOOK.charcoal),accent=new THREE.Color(LOOK.warm),effective=new THREE.Color(),target=new THREE.Color();
   for(let i=0;i<row.count;i++){target.copy(base).lerp(accent,mask[i]);effective.fromBufferAttribute(sourceShade,i).multiply(target);colors.setXYZ(row.offset+i,effective.r,effective.g,effective.b);}colors.needsUpdate=true;
   hair=buildAvatarHair({style:LOOK.hair,color:LOOK.sourceHairColor,low:false,dimensions:{w:.122,h:.128,d:.13}});
   check(hair?.isMesh&&hair.geometry.attributes.position.count/3===1616,'one exact original cornrows mesh');
   hair.position.set(.003,.122,.006);hair.castShadow=stock.castShadow;hair.receiveShadow=stock.receiveShadow;stock.visible=false;head.add(hair);
   figure.lod.autoUpdate=false;
   for(const level of figure.lod.levels)level.object.visible=level.object===figure.model;
   const inventory=visibleInventory(figure.model);check(inventory.meshes===8&&inventory.triangles===6418,'frozen visible inventory');
   figure.mixer.update(0);
   return {model:figure.lod,
      update(delta,pose){const next=pose.talking?'talk':role;if(figure.role!==next)figure.setRole(next);figure.mixer.update(delta);},
      snapshot:()=>({...inventory,actualMixers:figure.mixer instanceof THREE.AnimationMixer?1:0,source:'male-hoodie',hair:'cornrows',role:figure.role,clip:figure.action?.getClip().name,clipTime:figure.action?.time,trim:{warm,blend,charcoal}}),
      dispose};
 }catch(error){dispose();throw error;}
}
export function createNyceNearVisual({npc,fallback,disposeFallback,reservation,load=()=>loadAuthoredCharacter('male-hoodie'),create=createNyceDetail}){
 const root=new THREE.Group();root.name='tgg-cast-'+npc.id;root.add(fallback);
 let failure=null,disposed=false;
 const detail=createNearHumanVisual({root,id:NYCE_VISUAL_ID,reservation,
   load:()=>Promise.resolve().then(load).catch(error=>{failure=String(error.message||error);throw error;}),
   create:resource=>{try{return create(resource,npc);}catch(error){failure=String(error.message||error);throw error;}},
   onRevoke:()=>{fallback.visible=true;}});
 return {root,fallback,get authored(){return detail.snapshot().active;},
   update(delta,talking,distance){if(disposed)return false;
     const active=detail.update(delta,{talking},0,distance,Number.isFinite(distance)&&distance<=NEAR_HUMAN_RANGE);
     fallback.visible=!active;return active;},
   snapshot:()=>({id:NYCE_VISUAL_ID,fallbackVisible:fallback.visible,failure,...detail.snapshot()}),
   dispose(){if(disposed)return;disposed=true;detail.dispose();fallback.removeFromParent();disposeFallback(fallback);root.removeFromParent();}
 };
}
