import {createPlacementEditor} from './home-builder-placement.mjs';
export function createBlueprint(propertyId, rooms) {
  if(typeof propertyId !== 'string'||!propertyId) throw new Error('Invalid property');
  return {version:1,propertyId,rooms:rooms.map(r=>({...r})),furniture:[],devices:[],surfaces:[]};
}
export function setSimulatedDevice(draft,id,on) {
  if(typeof id!=='string'||!id||typeof on!=='boolean') throw new Error('Invalid device');
  return {...draft,devices:[...draft.devices.filter(d=>d.id!==id),{id,on}]};
}
export function validateBlueprint(draft){
  if(draft?.version!==1||typeof draft.propertyId!=='string'||!draft.propertyId||!['rooms','furniture','devices','surfaces'].every(k=>Array.isArray(draft[k])&&draft[k].length<=2000))throw new Error('Invalid blueprint');
  const ids=new Set();
  for(const r of draft.rooms){
    if(!r||typeof r.id!=='string'||!r.id||ids.has(r.id)||!['minX','maxX','minZ','maxZ'].every(k=>Number.isFinite(r[k])&&Math.abs(r[k])<=10000)||r.maxX<=r.minX||r.maxZ<=r.minZ)throw new Error('Invalid room');
    ids.add(r.id);
  }
  const editor=createPlacementEditor(draft.rooms), furnitureIds=new Set();
  for(const item of draft.furniture){
    if(!item||furnitureIds.has(item.id)||!editor.put(item).ok)throw new Error('Invalid furniture');
    furnitureIds.add(item.id);
  }
  const deviceIds=new Set();
  for(const d of draft.devices){
    if(!d||typeof d.id!=='string'||!d.id||deviceIds.has(d.id)||typeof d.on!=='boolean'||(d.roomId!==undefined&&!ids.has(d.roomId)))throw new Error('Invalid device');
    if(d.intensity!==undefined&&(!Number.isFinite(d.intensity)||d.intensity<0||d.intensity>2))throw new Error('Invalid intensity');
    if(d.kelvin!==undefined&&(!Number.isFinite(d.kelvin)||d.kelvin<2200||d.kelvin>6500))throw new Error('Invalid temperature');
    deviceIds.add(d.id);
  }
  for(const s of draft.surfaces){
    if(!s||!ids.has(s.roomId)||!['floor','wall','ceiling'].includes(s.surface)||!['wood','tile','concrete','paint'].includes(s.preset)||typeof s.color!=='string'||!/^#[0-9a-f]{6}$/i.test(s.color)||!Number.isFinite(s.roughness)||s.roughness<0||s.roughness>1)throw new Error('Invalid surface');
  }
  return draft;
}
export function encodeBlueprint(draft){return JSON.stringify(validateBlueprint(draft));}
export function decodeBlueprint(text){
  if(typeof text!=='string'||text.length>2000000)throw new Error('Invalid blueprint size');
  return validateBlueprint(JSON.parse(text));
}
