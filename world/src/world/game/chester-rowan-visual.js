/** Existing adult Ms. Rowan only. Original identity/anchor/dialogue remain
 * managed by the session; this owns a private, near-only visual clone. */
import * as THREE from 'three';
import { loadAuthoredCharacter, createAuthoredFigure } from './characters.js';
import { createNearHumanVisual, NEAR_HUMAN_LIMITS, NEAR_HUMAN_RANGE } from './near-human-reservation.js';
import { batchFemaleSuitForReview } from './female-suit-compat-batch.js';
import { createNiaCoiledHair } from './household-visual-finish.js';
import { resolveCrowdPalette } from './crowd-palette.js';
const check=(condition,reason)=>{if(!condition)throw Error('Rowan visual HOLD: '+reason);};
const PARTS={Skin:'skin',White:'accent',Hair_Brown:'hair'};
function visibleBounds(object){const box=new THREE.Box3();object.updateMatrixWorld(true);object.traverseVisible(m=>{if(m.isMesh)box.union(new THREE.Box3().setFromObject(m,true));});return box;}
export const ROWAN_ID='rowan-parent';
export const ROWAN_LOOK=Object.freeze({skin:'sand',hair:'bun',hairColor:'auburn',outfit:'stage',accent:'#d94f8a'});

function hairEyeFit(model,hair,head){
  const eye=model.getObjectByName('Cube033_2');
  check(eye?.isSkinnedMesh&&eye.material?.name==='Brown','exact original eye mesh');
  model.updateMatrixWorld(true);
  const eyeRows=[[],[]],p=new THREE.Vector3();
  const attr=eye.geometry.attributes.position;
  for(let i=0;i<attr.count;i++){
    p.fromBufferAttribute(attr,i);eye.applyBoneTransform(i,p);eye.localToWorld(p);
    const local=head.worldToLocal(p.clone());eyeRows[local.x<0?0:1].push(p.clone());
  }
  const q=head.getWorldQuaternion(new THREE.Quaternion()),ray=new THREE.Raycaster();
  let rays=0,covered=0;
  for(const rows of eyeRows){
    check(rows.length>0,'both original eyes');
    const center=rows.reduce((v,w)=>v.add(w),new THREE.Vector3()).multiplyScalar(1/rows.length);
    for(const yaw of [-.35,0,.35]){
      const direction=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)).applyQuaternion(q).normalize();
      ray.set(center.clone().addScaledVector(direction,.4),direction.negate());
      const hits=ray.intersectObject(hair,false);
      if(hits.some(hit=>hit.distance<.395))covered++;rays++;
    }
  }
  check(covered===0,'auburn updo obscures original eye');
  const skin=model.getObjectByName('Cube033');check(skin?.isSkinnedMesh&&skin.material?.name==='Skin','exact original head skin');
  const hb=new THREE.Box3().setFromObject(hair,true),sb=new THREE.Box3().setFromObject(skin,true);
  const hs=hb.getSize(new THREE.Vector3()),ss=sb.getSize(new THREE.Vector3()),hc=hb.getCenter(new THREE.Vector3()),sc=sb.getCenter(new THREE.Vector3());
  check(hb.min.y<=sb.max.y+.04&&hb.max.y>=sb.max.y&&hs.x>=ss.x*.5&&hs.x<=ss.x*1.7&&Math.hypot(hc.x-sc.x,hc.z-sc.z)<.07,'bounded scalp attachment');
  return {rays,covered,hairWidth:hs.x,headWidth:ss.x,scalpOverlap:sb.max.y-hb.min.y};
}
function auburnUpdo(){
  // Existing original, budgeted coiled-updo construction, recolored in a
  // private instance to Rowan's established auburn palette; not Nia's face.
  const hair=createNiaCoiledHair(),colors=hair.geometry.attributes.color;
  const from=new THREE.Color('#251917'),fromWarm=new THREE.Color('#49302a');
  const base=new THREE.Color(ROWAN_LOOK.hairColor==='auburn'?'#6d2f1e':'#251917'),warm=new THREE.Color('#a75b35'),c=new THREE.Color();
  for(let i=0;i<colors.count;i++){
    const f=THREE.MathUtils.clamp((colors.getX(i)-from.r)/(fromWarm.r-from.r),0,1);
    c.copy(base).lerp(warm,f);colors.setXYZ(i,c.r,c.g,c.b);
  }
  colors.needsUpdate=true;hair.name='chester-rowan-auburn-updo';hair.castShadow=false;return hair;
}
export function createRowanDetail(resource,{targetHeight,config}){
  check(resource?.id==='female-suit','exact licensed adult female outfit');
  check(config?.skin===ROWAN_LOOK.skin&&config.hair===ROWAN_LOOK.hair&&config.hairColor===ROWAN_LOOK.hairColor&&
    config.outfit===ROWAN_LOOK.outfit,'authored appearance changed');
  check(Number.isFinite(targetHeight)&&targetHeight>=1.4&&targetHeight<=2.05,'adult standing height');
  const figure=createAuthoredFigure({resource,role:'idle',proxySeed:112});
  const privateMaterials=new Map();
  let batch=null,hair=null,originalHair=null,disposed=false;
  function dispose(){
    if(disposed)return;disposed=true;
    if(hair){hair.removeFromParent();hair.geometry.dispose();hair.material.dispose();}
    if(originalHair)originalHair.visible=true;
    for(const [mesh,material] of privateMaterials){mesh.material.dispose();mesh.material=material;}
    batch?.restore();figure.dispose();
  }
  try{
    batch=batchFemaleSuitForReview(figure);
    const palette=resolveCrowdPalette(config),top=new THREE.Color(palette.outfit.top),bottom=new THREE.Color(palette.outfit.bottom);
    const mergedCloth=[...batch.mapping.entries()].find(([k])=>k.includes('Suit_Legs|Black'))?.[1];
    const bodyCloth=[...batch.mapping.entries()].find(([k])=>k.includes('Suit_Body|Cube034_1|Black'))?.[1];
    check(mergedCloth?.mesh===bodyCloth?.mesh&&!!mergedCloth?.mesh,'exact merged cloth vertex ranges');
    const clothColor=mergedCloth.mesh.geometry.attributes.color;
    check(!!clothColor&&clothColor.count===bodyCloth.count+mergedCloth.count,'preserved cloth color layout');
    for(const [row,tint] of [[bodyCloth,top],[mergedCloth,bottom]])for(let i=row.offset;i<row.offset+row.count;i++){
      clothColor.setXYZ(i,clothColor.getX(i)*tint.r,clothColor.getY(i)*tint.g,clothColor.getZ(i)*tint.b);
    }
    clothColor.needsUpdate=true;
    figure.model.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const source=mesh.material;mesh.castShadow=false;
      if(mesh.name==='Cube033_3'&&source?.name==='Hair_Blond'){originalHair=mesh;mesh.visible=false;return;}
      if(!mesh.isSkinnedMesh||!source?.isMeshStandardMaterial)return;
      let color=PARTS[source.name]==='skin'?palette.skin.color:PARTS[source.name]==='hair'?palette.hairColor.color:
        PARTS[source.name]==='accent'?config.accent||ROWAN_LOOK.accent:null;
      if(mesh===mergedCloth.mesh)color='#ffffff';
      if(source.userData?.tggCastVisual==='shoe')color=palette.outfit.shoes;
      if(!color)return;
      const material=source.clone();material.color.set(color);privateMaterials.set(mesh,source);mesh.material=material;
    });
    check(!!originalHair,'exact original blonde hair mesh replacement');
    const head=figure.model.getObjectByName('Head');
    check(head?.isBone,'exact authored head bone');
    hair=auburnUpdo();head.add(hair);
    figure.lod.autoUpdate=false;
    for(const level of figure.lod.levels)level.object.visible=level.object===figure.model;
    figure.mixer.update(0);figure.lod.updateMatrixWorld(true);
    // Respect current original standing height; do not alter root anchor or
    // any interaction/collision. Fit only the child visual.
    const box=visibleBounds(figure.model),size=box.getSize(new THREE.Vector3());
    const scale=targetHeight/size.y;
    check(Number.isFinite(scale)&&scale>=.82&&scale<=1.2,'bounded standing body fit');
    figure.lod.scale.setScalar(scale);figure.lod.position.y=-box.min.y*scale;
    figure.lod.updateMatrixWorld(true);
    const fit=new THREE.Box3().setFromObject(figure.model),height=fit.getSize(new THREE.Vector3()).y;
    check(Math.abs(height-targetHeight)<=.015&&Math.abs(fit.min.y)<=.015,'original standing height/ground fit');
    const eyeFit=hairEyeFit(figure.model,hair,head);
    let meshes=0,triangles=0;
    figure.model.traverse(m=>{if(m.isMesh&&m.visible){meshes++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});
    check(meshes<=NEAR_HUMAN_LIMITS.meshes&&triangles<=NEAR_HUMAN_LIMITS.triangles,'visible mesh/triangle cap');
    const report={meshes,triangles,height,targetHeight,eyeFit,batch:batch.report,hair:'auburn-updo',source:'female-suit'};
    return {model:figure.lod,
      update(delta,pose){figure.setRole(pose.talking?'talk':'idle');figure.mixer.update(delta);},
      snapshot:()=>({...report,role:figure.role,clip:figure.action?.getClip().name,clipTime:figure.action?.time}),dispose};
  }catch(error){dispose();throw error;}
}

export function createChesterRowanVisual({fallback,config,reservation,disposeFallback,load=()=>loadAuthoredCharacter('female-suit'),create=createRowanDetail}){
  const root=new THREE.Group();root.name='chester-rowan-original-adult';root.add(fallback);
  fallback.updateMatrixWorld(true);
  const targetHeight=visibleBounds(fallback).getSize(new THREE.Vector3()).y;
  let failure=null;
  const detail=createNearHumanVisual({root,id:ROWAN_ID,reservation,load:()=>Promise.resolve().then(load).catch(e=>{failure=String(e.message||e);throw e;}),
    create:resource=>{try{return create(resource,{targetHeight,config});}catch(e){failure=String(e.message||e);throw e;}},onRevoke:()=>{fallback.visible=true;}});
  let disposed=false;
  return {root,fallback,get status(){const v=detail.snapshot();return v.active?'authored':v.state;},get outfit(){return 'female-suit';},
    update(delta,talking,distance){
      if(disposed)return false;
      const active=detail.update(delta,{talking},0,distance,Number.isFinite(distance)&&distance<=NEAR_HUMAN_RANGE);
      fallback.visible=!active;return active;
    },
    snapshot:()=>({id:ROWAN_ID,targetHeight,fallbackVisible:fallback.visible,failure,...detail.snapshot()}),
    dispose(){if(disposed)return;disposed=true;detail.dispose();fallback.removeFromParent();disposeFallback?.(fallback);root.removeFromParent();},
  };
}
