/** Career-owned, data-only furniture blueprints. Never execute imported text.
 * Separate from developer-delivered world placements; the apartment lease
 * and existing profile cash are the authority. First zone keeps main routes free.
 */
import { readApartment, writeApartment } from './apartments.js';
import { availableFurnitureSeat } from '../game/furniture-seating.js';
import { KIT_FURNITURE } from './build-kits.js';
export const ROOM_FORMAT='tgg.room-blueprint.v1';
export const BUILD_ZONE=Object.freeze({minX:11.75,maxX:13.75,minZ:6,maxZ:7.5});
export const FURNITURE_CATALOG=Object.freeze([
 Object.freeze({id:'lounge-chair',label:'Lounge chair',w:0.75,d:0.75,h:0.88,seatY:0.46,price:120,color:0x687c85}),
 Object.freeze({id:'studio-stool',label:'Studio stool',w:0.5,d:0.5,h:0.48,seatY:0.48,price:55,color:0x393e48}),
 Object.freeze({id:'side-table',label:'Side table',w:0.5,d:0.5,h:0.55,price:65,color:0x79583d}),
 Object.freeze({id:'two-seat-sofa',label:'Compact sofa',w:1.5,d:0.75,h:0.9,seatY:0.46,price:260,color:0x536c68}),
 Object.freeze({id:'tgg-compact-fridge',label:'TGG compact fridge',category:'Appliances',shape:'fridge',w:.5,d:.5,h:.88,price:145,color:0xadb7bf}),
 Object.freeze({id:'studio-room-divider',label:'Walnut room divider',category:'Decor',shape:'divider',w:1,d:.25,h:1.65,price:85,color:0x75604a}),
 ...KIT_FURNITURE,
]);
export const MAX_ROOM_ITEMS=8;
const catalog=id=>FURNITURE_CATALOG.find(item=>item.id===id);
const exactKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const grid=n=>Number.isFinite(n)&&Number.isInteger(n*4);
export const ownsBuildZone=save=>{const a=readApartment(save);return a.lease?.unitId==='2b'&&a.keys===true;};
export const emptyRoom=()=>({format:ROOM_FORMAT,unit:'2b',items:[]});
export function footprint(item){
 const c=catalog(item.catalogId);if(!c)return null;
 const swap=item.rotation%180!==0,w=swap?c.d:c.w,d=swap?c.w:c.d;
 return {minX:item.x-w/2,maxX:item.x+w/2,minZ:item.z-d/2,maxZ:item.z+d/2,tag:'bought:'+item.id};
}
const overlaps=(a,b,pad=0)=>a.minX<b.maxX+pad&&a.maxX>b.minX-pad&&a.minZ<b.maxZ+pad&&a.maxZ>b.minZ-pad;
export function validateRoom(raw,{colliders=[]}={}){
 let room;
 if(typeof raw==='string'&&raw.length>16000)return {ok:false,reason:'Blueprint is too large.'};
 try{room=typeof raw==='string'?JSON.parse(raw):raw;}catch{return {ok:false,reason:'Invalid JSON.'};}
 if(!exactKeys(room,['format','unit','items'])||room.format!==ROOM_FORMAT||room.unit!=='2b'||!Array.isArray(room.items)||room.items.length>MAX_ROOM_ITEMS)return {ok:false,reason:'Unknown room format or item limit.'};
 const seen=new Set(),boxes=[],items=[];
 for(const i of room.items){
  if(!exactKeys(i,['id','catalogId','x','z','rotation'])||typeof i.id!=='string'||!/^[a-z0-9-]{1,40}$/.test(i.id)||seen.has(i.id)||!catalog(i.catalogId)||!grid(i.x)||!grid(i.z)||![0,90,180,270].includes(i.rotation))return {ok:false,reason:'Invalid item, grid position or rotation.'};
  const b=footprint(i);
  if(b.minX<BUILD_ZONE.minX||b.maxX>BUILD_ZONE.maxX||b.minZ<BUILD_ZONE.minZ||b.maxZ>BUILD_ZONE.maxZ)return {ok:false,reason:'Furniture must fit inside the furnishing zone.'};
  if([...boxes,...colliders].some(other=>overlaps(b,other,0.05)))return {ok:false,reason:'Furniture overlaps another object.'};
  seen.add(i.id);boxes.push(b);items.push({id:i.id,catalogId:i.catalogId,x:i.x,z:i.z,rotation:i.rotation});
 }
 const obstacles=[...colliders,...boxes];
 for(const slot of furnitureSlots({items})){
  // Keep all seated approach points inside the actual unit and clear of
  // furniture. This does not claim whole-lot pathfinding certification.
  if(slot.approachX<6.42||slot.approachX>17.58||slot.approachZ<2.02||slot.approachZ>7.58||!availableFurnitureSeat([slot],{x:slot.approachX,z:slot.approachZ},obstacles))return {ok:false,reason:'Rotate or move furniture to keep its seat approach clear.'};
 }
 return {ok:true,room:{format:ROOM_FORMAT,unit:'2b',items}};
}
export function readRoom(save){
 const raw=readApartment(save).furnitureRoom;
 const checked=validateRoom(raw);
 return checked.ok?checked.room:emptyRoom();
}
export function changeRoom(save,raw,{colliders=[],at=Date.now()}={}){
 if(!ownsBuildZone(save))return {ok:false,reason:'Sign the 2B lease and collect its keys first.',save};
 const checked=validateRoom(raw,{colliders});if(!checked.ok)return {...checked,save};
 const old=readRoom(save),next=checked.room;
 const existing=new Map(old.items.map(i=>[i.id,i]));
 const fresh=new Map(next.items.map(i=>[i.id,i]));
 let cost=0;
 for(const i of next.items){const prior=existing.get(i.id);if(!prior||prior.catalogId!==i.catalogId)cost+=catalog(i.catalogId).price;}
 for(const i of old.items){const replacement=fresh.get(i.id);if(!replacement||replacement.catalogId!==i.catalogId)cost-=Math.floor(catalog(i.catalogId).price*0.5);}
 const cash=save?.profile?.cash;
 if(!Number.isFinite(cash)||cash<0||cash<cost)return {ok:false,reason:'Not enough cash for this layout.',save};
 return {ok:true,cost,room:next,save:writeApartment({...save,profile:{...save.profile,cash:cash-cost}},{furnitureRoom:next},'furnish-2b')};
}
export function furnitureSlots(room){
 return room.items.flatMap(i=>{
  const c=catalog(i.catalogId);if(!c?.seatY)return [];
  const heading=i.rotation*Math.PI/180,forwardX=Math.sin(heading),forwardZ=Math.cos(heading);
  const sideX=Math.cos(heading),sideZ=-Math.sin(heading);
  const offsets=i.catalogId==='two-seat-sofa'||c.shape==='sofa'?[-0.35,0.35]:[0];
  return offsets.map((offset,n)=>({id:'bought:'+i.id+':'+n,label:c.label.toLowerCase(),kind:'sit',x:i.x+offset*sideX,z:i.z+offset*sideZ,y:c.seatY,heading,approachX:i.x+offset*sideX+forwardX*(c.d/2+0.52),approachZ:i.z+offset*sideZ+forwardZ*(c.d/2+0.52),colliderTag:'bought:'+i.id,needs:{comfort:1,energy:0.2,stress:-0.3}}));
 });
}
export function roomPreset(style){
 const items=style==='recording-lounge'?[{id:'preset-chair',catalogId:'lounge-chair',x:12.25,z:7,rotation:180},{id:'preset-table',catalogId:'side-table',x:13.25,z:7,rotation:0}]:
 [{id:'preset-stool',catalogId:'studio-stool',x:12.25,z:7,rotation:180}];
 return {format:ROOM_FORMAT,unit:'2b',items};
}
