import { PAINTS } from '../../src/world/garage.js';
import { vehicleConfig, VEHICLE_TYPES } from '../../src/world/game/vehicle-config.js';

export const PAINT_VEHICLE=VEHICLE_TYPES.FAMILY_SEDAN;
export const PAINT_SWATCHES=Object.freeze(PAINTS.map(p=>Object.freeze({...p})));
export const PAINT_FIELDS=Object.freeze({
  metalness:{label:'Metallic base',min:0,max:1,step:.01},
  roughness:{label:'Base roughness',min:.04,max:1,step:.001},
  clearcoat:{label:'Clear coat',min:0,max:1,step:.01},
  clearcoatRoughness:{label:'Coat roughness',min:.02,max:1,step:.001},
  envMapIntensity:{label:'Reflection intensity',min:0,max:2.5,step:.05},
});
export const PAINT_LIGHTS=Object.freeze(['studio','daylight','night']);
export const PAINT_VIEWS=Object.freeze(['front-quarter','side','rear-quarter']);
export const STOCK_PAINT=Object.freeze({color:vehicleConfig(PAINT_VEHICLE).paint,metalness:.66,roughness:.245,
  clearcoat:1,clearcoatRoughness:.068,envMapIntensity:1.5,light:'studio'});
export function paintDraft(input={}){
  const result={...STOCK_PAINT};
  if(typeof input.color==='string'&&/^#[0-9a-f]{6}$/i.test(input.color))result.color=input.color.toLowerCase();
  for(const [key,{min,max}] of Object.entries(PAINT_FIELDS)){
    const value=input[key];
    if(typeof value==='number'&&Number.isFinite(value))result[key]=Math.max(min,Math.min(max,value));
  }
  if(PAINT_LIGHTS.includes(input.light))result.light=input.light;
  return result;
}
export function applyPaintDraft(material,input){
  if(!material?.isMeshPhysicalMaterial||!material.color)throw new TypeError('Expected the original vehicle physical paint material');
  const draft=paintDraft(input);
  material.color.set(draft.color);
  for(const key of Object.keys(PAINT_FIELDS))material[key]=draft[key];
  material.needsUpdate=true;
  return draft;
}
export function paintReviewRecord(draft){
  return {schema:'tgg.motors.paint-review.v1',vehicle:PAINT_VEHICLE,scope:'disposable-studio-material-review',
    draft:paintDraft(draft),careerWrite:false,previewOnly:true,requiresReview:true};
}
