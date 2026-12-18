import { Vector3 } from 'three';
import { avatarBodyFit } from '../avatar/body-sculpt.js';

const poseClipCache=new WeakMap();
const ARM=/^(?:mixamorig[:_])?(?:Left|Right)(?:ForeArm|Hand)\.position$/i;

/** Change only forearm/wrist translation samples on a clone. The shipped
 * clips animate positions, so a one-off bind bone edit would be overwritten
 * on the first frame. The resulting skinning has real animated reach. */
export function retargetAuthoredArmClip(clip,span=1){
  if(!clip||!Number.isFinite(span)||span===1||!clip.tracks?.some(track=>ARM.test(track.name)))return clip;
  const fitted=Math.max(.9,Math.min(1.1,span));
  let variants=poseClipCache.get(clip);
  if(!variants){variants=new Map();poseClipCache.set(clip,variants);}
  if(variants.has(fitted))return variants.get(fitted);
  const next=clip.clone();
  next.name=clip.name+' · wingspan '+fitted;
  for(const track of next.tracks)if(ARM.test(track.name)&&track.getValueSize()===3){
    for(let i=0;i<track.values.length;i++)track.values[i]*=fitted;
  }
  if(variants.size>=24)variants.delete(variants.keys().next().value);
  variants.set(fitted,next);
  return next;
}

const ramp=(a,b,v)=>{
  const t=Math.max(0,Math.min(1,(v-a)/(b-a)));
  return t*t*(3-2*t);
};
const field=(v,center,radius)=>1-ramp(0,radius,Math.abs(v-center));

/** A figure-owned relief mesh that preserves the native skeleton, UV, weights
 * and topology. For the verified Casual Man full/mobile bodies only; do not
 * pretend an arbitrary modular outfit uses identical bind coordinates. */
export function sculptCasualMuscleDefinition(source,definition=.5){
  const amount=(Math.min(1,Math.max(0,Number.isFinite(definition)?definition:.5))-.5)*2;
  const positions=source?.getAttribute?.('position'),normals=source?.getAttribute?.('normal');
  if(!amount||!positions||!normals||!source.getAttribute('skinWeight')||
      !source.getAttribute('skinIndex')||Object.keys(source.morphAttributes||{}).length)return source;
  source.computeBoundingBox();
  const extents=source.boundingBox;
  if(!extents||Math.abs(extents.min.y)>.06||extents.max.y<1.75||extents.max.y>1.85)return source;
  const owned=source.clone();
  const dst=owned.getAttribute('position'),n=new Vector3();
  const changed=new Uint8Array(positions.count);
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i),side=Math.abs(x);
    // Chest/shoulder and upper-arm planes under the actual clothing mesh;
    // stay below the neck and away from hands, face, knees and shoe contacts.
    const chest=field(y,1.397,.156)*(1-ramp(.175,.285,side))*ramp(.025,.105,z);
    const shoulder=field(y,1.445,.105)*field(side,.217,.095);
    const upperArm=field(y,1.265,.122)*field(side,.275,.10)*ramp(.004,.060,Math.abs(z));
    const relief=amount*(.026*chest+.016*shoulder+.015*upperArm);
    if(Math.abs(relief)<=.000001)continue;
    changed[i]=1;
    n.fromBufferAttribute(normals,i);
    dst.setXYZ(i,x+n.x*relief,y+n.y*relief,z+n.z*relief);
  }
  owned.computeVertexNormals();
  const resultNormals=owned.getAttribute('normal');
  for(let i=0;i<changed.length;i++)if(!changed[i])resultNormals.setXYZ(i,normals.getX(i),normals.getY(i),normals.getZ(i));
  owned.computeBoundingBox();
  owned.computeBoundingSphere();
  return owned;
}

/** The old modular rigs still keep their supported uniform sliders. The
 * approved playable body provides explicit retargeted and relief geometry. */
export function applyAuthoredBodySculpt(figure,config={},options={}){
  if(!figure?.lod)return null;
  if(typeof figure.setBodySculpt==='function')return figure.setBodySculpt(config,options);
  const fit=avatarBodyFit(config,options);
  figure.lod.scale.set(fit.buildScale,fit.heightScale,fit.buildScale);
  return {...fit,wingRetarget:false,muscleGeometry:false};
}
