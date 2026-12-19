/** Bounded render polish for shipped modular cast outfits and the approved starter.
 * No new bones, draw calls, textures, or meshes: only an owned material and a
 * cached same-topology geometry view. Original bind attributes remain shared.
 */
import { BufferAttribute, BufferGeometry } from 'three';
import { householdSmoothGeometry } from './household-visual-finish.js';

const MODULAR=new Set(['male-suit','female-suit','male-hoodie','female-punk']);
const geometryCache=new WeakMap(),materialCache=new WeakMap();
const soft=(lo,hi,v)=>{
  const t=Math.min(1,Math.max(0,(v-lo)/(hi-lo)));
  return t*t*(3-2*t);
};
const rounded=(x,c,w)=>1-soft(w*.23,w,Math.abs(x-c));

export function modularCastSurface(meshName,parentName,materialName){
  const nodes=[meshName,parentName].filter(Boolean);
  const is=part=>nodes.some(name=>new RegExp('_'+part+'(?:$|_)','i').test(name));
  const material=String(materialName||'');
  if(is('Head')){
    if(/^skin$/i.test(material))return 'head-skin';
    if(/^(eye|brown)$/i.test(material))return 'eye';
    if(/^(eyebrows|hair_brown)$/i.test(material))return 'brow';
    return 'hair';
  }
  if(/^skin$/i.test(material))return 'body-skin';
  if(is('Feet'))return 'shoe';
  if(is('Body')||is('Legs'))return 'cloth';
  return null;
}
const materialAppearance={
  'head-skin':{roughness:.60,envMapIntensity:.62,metalness:0},
  'body-skin':{roughness:.69,envMapIntensity:.48,metalness:0},
  eye:{roughness:.26,envMapIntensity:.84,metalness:0},
  brow:{roughness:.82,envMapIntensity:.35,metalness:0},
  hair:{roughness:.59,envMapIntensity:.60,metalness:0},
  cloth:{roughness:.80,envMapIntensity:.45,metalness:0},
  shoe:{roughness:.51,envMapIntensity:.73,metalness:.018},
};
function castMaterial(source,surface,geometry){
  let bySurface=materialCache.get(source);
  if(!bySurface)materialCache.set(source,bySurface=new Map());
  const color=geometry?.hasAttribute('color');
  const key=surface+':'+Number(color);
  if(bySurface.has(key))return bySurface.get(key);
  const next=source.clone();
  Object.assign(next,materialAppearance[surface]);
  if(color)next.vertexColors=true;
  next.userData={...next.userData,tggCastVisual:surface};
  bySurface.set(key,next);
  return next;
}

export function fitModularCastGeometry(source,surface){
  if(!source?.hasAttribute('position')||!source.hasAttribute('normal')||
      !source.hasAttribute('skinIndex')||!source.hasAttribute('skinWeight')||
      Object.keys(source.morphAttributes).length)return source;
  let cached=geometryCache.get(source);
  if(!cached)geometryCache.set(source,cached=new Map());
  if(cached.has(surface))return cached.get(surface);
  const smoothSurface=surface==='head-skin'?'head-skin':surface==='cloth'?'tailoring':'head';
  if(!['head-skin','brow','hair','cloth','shoe'].includes(surface))return source;
  const shaped=householdSmoothGeometry(source,smoothSurface);
  if(surface!=='head-skin'){cached.set(surface,shaped);return shaped;}
  // Bound the sculpt to known normalized modular heads. Never move face
  // contours at the eye/brow attachment line, jaw seam, or open mouth.
  source.computeBoundingBox();
  const bounds=source.boundingBox;
  if(bounds.max.z<.50||bounds.max.z>.92||bounds.min.y>-.82||bounds.max.x>.67)
    return source;
  const position=source.getAttribute('position');
  const xyz=new Float32Array(position.count*3);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const face=soft(.30,.55,z)*(1-soft(.39,.56,Math.abs(x)));
    const cheek=rounded(Math.abs(x),.28,.16)*rounded(y,-.20,.18)*face;
    const cheekHollow=rounded(Math.abs(x),.37,.13)*rounded(y,-.44,.13)*face;
    const dent=rounded(Math.abs(x),.13,.10)*rounded(y,-.35,.08)*face;
    xyz.set([x,y,z+.016*cheek-.008*cheekHollow-.003*dent],i*3);
  }
  const fit=new BufferGeometry();
  fit.setIndex(shaped.index);
  for(const [name,a] of Object.entries(shaped.attributes))fit.setAttribute(name,a);
  fit.setAttribute('position',new BufferAttribute(xyz,3));
  for(const group of shaped.groups)fit.addGroup(group.start,group.count,group.materialIndex);
  fit.setDrawRange(source.drawRange.start,source.drawRange.count);
  fit.computeBoundingBox();fit.computeBoundingSphere();
  cached.set(surface,fit);
  return fit;
}

export function finishAuthoredCastFigure(model,id){
  if(!MODULAR.has(id))return 0;
  let count=0;
  model.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||!mesh.material?.isMeshStandardMaterial)return;
    const surface=modularCastSurface(mesh.name,mesh.parent?.name,mesh.material.name);
    if(!surface)return;
    mesh.geometry=fitModularCastGeometry(mesh.geometry,surface);
    mesh.material=castMaterial(mesh.material,surface,mesh.geometry);
    count++;
  });
  return count;
}

/** Unit-testable reference for the bind-space gates in player-wardrobe.js. */
export function starterVisualZones({x,y,z},shade=.26){
  const front=soft(.022,.068,z);
  const face=soft(1.53,1.59,y)*(1-soft(1.704,1.747,y))*(1-soft(.073,.103,Math.abs(x)))*front;
  const socket=rounded(Math.abs(x),.039,.028)*rounded(y,1.652,.020)*front;
  const cheeks=rounded(Math.abs(x),.047,.027)*rounded(y,1.609,.027)*face*soft(.030,.15,shade);
  const shoe=1-soft(.099,.127,y);
  const stitching=soft(.102,.142,Math.abs(x))*(1-soft(.152,.216,Math.abs(x)))*
    soft(1.073,1.121,y)*(1-soft(1.376,1.421,y))*soft(.018,.083,z);
  return {face,socket,cheeks,shoe,stitching};
}

export const STARTER_VISUAL_FIELDS=/* glsl */`
  float tggVisualBand(float p,float lo,float hi) {
    float center=(lo+hi)*.5;
    return 1.-smoothstep((hi-lo)*.27,(hi-lo)*.5,abs(p-center));
  }
  vec4 tggVisualZones(vec3 p,float shade) {
    float front=smoothstep(.022,.068,p.z);
    float face=smoothstep(1.53,1.59,p.y)*(1.-smoothstep(1.704,1.747,p.y))*(1.-smoothstep(.073,.103,abs(p.x)))*front;
    float socket=tggVisualBand(abs(p.x),.011,.067)*tggVisualBand(p.y,1.632,1.672)*front;
    float cheeks=tggVisualBand(abs(p.x),.020,.074)*tggVisualBand(p.y,1.582,1.636)*face*smoothstep(.030,.15,shade);
    float shoe=1.-smoothstep(.099,.127,p.y);
    return vec4(face,socket,cheeks,shoe);
  }
`;
