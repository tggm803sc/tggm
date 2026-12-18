/**
 * Portable, deliberately one-way browser → Unreal handoff.
 * This is not an account export, UE savegame, mesh, biometric template or
 * photo. Never pass whole save objects to JSON.stringify at this boundary.
 */
import { APPEARANCE, STUDIO_OPTIONS, FACE_RIG_CONTROLS } from './avatar-config.js';
import { normalizeDrip } from './avatar/drip.js';
import { BODY_SCULPT_CONTROLS } from './avatar/body-sculpt.js';
import { CAST_OUTFITS } from './game/character-catalog.js';
import { isVehicleType } from './game/vehicle-config.js';
import { garageRim, isTouringTuned, PAINTS, TOURING_TUNE } from './garage.js';

export const UNIVERSE_PROFILE_FORMAT = 'tgg-universe-profile';
export const UNIVERSE_PROFILE_VERSION = 2;
export const UNIVERSE_PROFILE_FILENAME = 'tgg-universe-profile.json';
export const UNIVERSE_PROFILE_MAX_BYTES = 16_384;
const MAX_VEHICLES = 64;
const owns = (obj,key) => obj != null && Object.hasOwn(obj,key);
const get = (obj,key) => owns(obj,key) ? obj[key] : undefined;
const option = (rows,id) => rows.some(row=>row.id===id) ? id : null;
const STYLE_CATALOGS=Object.freeze({
  face:STUDIO_OPTIONS.face, brow:STUDIO_OPTIONS.brow, eyes:STUDIO_OPTIONS.eyes,
  facialHair:STUDIO_OPTIONS.facialHair, skinFinish:STUDIO_OPTIONS.skinFinish,
  skin:APPEARANCE.skinTones, hair:APPEARANCE.hairStyles, hairColor:APPEARANCE.hairColors,
  bodyType:APPEARANCE.bodyTypes,
});
const validVehicleId=id=>typeof id==='string' && isVehicleType(id);

export function buildUniverseProfile(save) {
  const avatar=get(get(save,'profile'),'avatar');
  if (!avatar || typeof avatar!=='object' || Array.isArray(avatar)) {
    throw new TypeError('Start or load a career with a saved avatar before exporting.');
  }
  const rawRig=get(avatar,'faceRig');
  const faceRig=Object.fromEntries(Object.entries(FACE_RIG_CONTROLS).map(([id,control])=>{
    const raw=get(rawRig,id);
    const value=Number.isFinite(raw) ? Math.min(control.max,Math.max(control.min,raw)) : control.default;
    return [id,Math.round(value*100)/100];
  }));
  const body=Object.fromEntries(Object.entries(BODY_SCULPT_CONTROLS).map(([id,c])=>{
    const raw=get(avatar,id);
    const bounded=Number.isFinite(raw)?Math.min(c.max,Math.max(c.min,raw)):c.neutral;
    return [id,Math.round(bounded*100)/100];
  }));
  const rawDrip=get(avatar,'drip');
  const safeDrip=normalizeDrip(owns(avatar,'drip') && rawDrip && typeof rawDrip==='object'
    ? Object.fromEntries(Object.keys(normalizeDrip()).map(key=>[key,get(rawDrip,key)])) : undefined);
  const castOutfit=get(avatar,'castOutfit');
  const sourceGarage=get(get(save,'world'),'garage');
  const owned=get(sourceGarage,'vehicles');
  const vehicles=[];
  const seen=new Set();
  if(Array.isArray(owned)) for(const row of owned.slice(0,MAX_VEHICLES)) {
    const id=get(row,'id');
    if(!validVehicleId(id) || seen.has(id)) continue;
    seen.add(id);
    const paint=get(row,'paint');
    const rim=get(row,'rim');
    const paintId=PAINTS.find(entry=>entry.id===paint || entry.hex===paint)?.id ?? null;
    const ownedTune=isTouringTuned({tuning:{ecu:get(get(row,'tuning'),'ecu')}});
    vehicles.push({modelId:id,paintId,rimId:garageRim(rim)?.id??null,tuneId:ownedTune?TOURING_TUNE.id:null});
  }
  const active=get(sourceGarage,'activeVehicleId');
  return {
    format:UNIVERSE_PROFILE_FORMAT,version:UNIVERSE_PROFILE_VERSION,
    appearance:{faceRig,body, styleIds:Object.fromEntries(
      Object.entries(STYLE_CATALOGS).map(([key,rows])=>[key,option(rows,get(avatar,key))]))},
    outfit:{
      presetId:option(APPEARANCE.outfits,get(avatar,'outfit')),
      modularId:CAST_OUTFITS.includes(castOutfit)?castOutfit:null,
      accessoryId:option(APPEARANCE.accessories,get(avatar,'accessory')),
      equipped:safeDrip,
    },
    garage:{activeModelId:seen.has(active)?active:null,vehicles},
  };
}

const exactKeys=(value,keys)=>
  value!==null && typeof value==='object' && !Array.isArray(value) &&
  Object.keys(value).length===keys.length && keys.every(key=>owns(value,key));
const oneOf=(value,values)=>value===null || values.includes(value);

/** Format gate for local tools/import prototypes. Still no UE runtime import. */
export function validateUniverseProfile(value) {
  if(!exactKeys(value,['format','version','appearance','outfit','garage']) ||
    value.format!==UNIVERSE_PROFILE_FORMAT || value.version!==UNIVERSE_PROFILE_VERSION) return false;
  const {appearance,outfit,garage}=value;
  if(!exactKeys(appearance,['faceRig','body','styleIds']) ||
    !exactKeys(appearance.faceRig,Object.keys(FACE_RIG_CONTROLS)) ||
    !exactKeys(appearance.body,Object.keys(BODY_SCULPT_CONTROLS)) ||
    !exactKeys(appearance.styleIds,Object.keys(STYLE_CATALOGS))) return false;
  if(!Object.entries(STYLE_CATALOGS).every(([key,rows])=>
    oneOf(appearance.styleIds[key],rows.map(row=>row.id)))) return false;
  if(!Object.entries(FACE_RIG_CONTROLS).every(([k,c])=>{
    const n=appearance.faceRig[k];
    return Number.isFinite(n)&&n>=c.min&&n<=c.max&&Math.round(n*100)/100===n;
  })) return false;
  if(!Object.entries(BODY_SCULPT_CONTROLS).every(([k,c])=>{
    const value=appearance.body[k];
    return Number.isFinite(value)&&value>=c.min&&value<=c.max&&Math.round(value*100)/100===value;
  })) return false;
  if(!exactKeys(outfit,['presetId','modularId','accessoryId','equipped'])
    || !oneOf(outfit.presetId,APPEARANCE.outfits.map(row=>row.id))
    || !oneOf(outfit.modularId,CAST_OUTFITS)
    || !oneOf(outfit.accessoryId,APPEARANCE.accessories.map(row=>row.id))) return false;
  const normalized=normalizeDrip(outfit.equipped);
  if(!exactKeys(outfit.equipped,Object.keys(normalized))
    || !Object.entries(normalized).every(([key,id])=>outfit.equipped[key]===id)) return false;
  if(!exactKeys(garage,['activeModelId','vehicles']) || !Array.isArray(garage.vehicles) || garage.vehicles.length>MAX_VEHICLES) return false;
  const seen=new Set();
  for(const v of garage.vehicles) {
    if(!exactKeys(v,['modelId','paintId','rimId','tuneId']) || !validVehicleId(v.modelId) ||
      seen.has(v.modelId) || !oneOf(v.paintId,PAINTS.map(row=>row.id)) ||
      !(v.rimId===null || garageRim(v.rimId)) || !oneOf(v.tuneId,[TOURING_TUNE.id])) return false;
    seen.add(v.modelId);
  }
  return garage.activeModelId===null || seen.has(garage.activeModelId);
}

/** Call inside the explicit download button's click handler. */
export function downloadUniverseProfile(save, browser=globalThis) {
  const profile=buildUniverseProfile(save);
  const json=JSON.stringify(profile,null,2)+'\n';
  if(!validateUniverseProfile(profile) || new TextEncoder().encode(json).byteLength>UNIVERSE_PROFILE_MAX_BYTES) {
    throw new TypeError('The profile does not conform to the Unreal handoff format.');
  }
  const {document,URL,Blob}=browser;
  if(!document?.body || !URL?.createObjectURL || !Blob) throw new Error('This browser cannot download the profile.');
  const anchor=document.createElement('a');
  const url=URL.createObjectURL(new Blob([json],{type:'application/json;charset=utf-8'}));
  try {
    anchor.href=url;
    anchor.download=UNIVERSE_PROFILE_FILENAME;
    anchor.rel='noopener';
    anchor.hidden=true;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    if(typeof browser.setTimeout==='function') browser.setTimeout(()=>URL.revokeObjectURL(url),1500);
    else URL.revokeObjectURL(url);
  }
  return profile;
}
