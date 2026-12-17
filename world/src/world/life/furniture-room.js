/** Career-owned, data-only furniture blueprints. Never execute imported text.
 * Separate from developer-delivered world placements; the apartment lease
 * and existing profile cash are the authority. First zone keeps main routes free.
 */
import { readApartment, writeApartment } from './apartments.js';
import { availableFurnitureSeat } from '../game/furniture-seating.js';
import { FOOT } from '../game/foot-physics.js';
import { KIT_FURNITURE } from './build-kits.js';
import { readSlice, writeSlice } from './life-save.js';
import { ownsStorefront, storefrontIdFromUnit, storefrontRoom, writeStorefrontRoom } from '../storefront-empire.js';
import { estateZoneForUnit, hollywoodEstateRoom, readHollywoodEstate, writeHollywoodEstateRoom } from '../hollywood-estate.js';
export const ROOM_FORMAT='tgg.room-blueprint.v1';
export const BUILD_ZONE=Object.freeze({minX:11.75,maxX:13.75,minZ:6,maxZ:7.5});
export const PRO_ROOM_FORMAT='tgg.room-blueprint.v2';
export const STUDIO_BUILD_ZONE=Object.freeze({minX:3.75,maxX:6.25,minZ:-4.5,maxZ:-2.75});
export const BUILD_SWATCHES=Object.freeze([
 Object.freeze({id:'original',label:'Original',color:null}),
 Object.freeze({id:'amber-oak',label:'Amber oak',color:'#ac7952',roughness:.67,metalness:.03}),
 Object.freeze({id:'meridian-teal',label:'Meridian teal',color:'#478f88',roughness:.82,metalness:.02}),
 Object.freeze({id:'chestnut-vinyl',label:'Chestnut vinyl',color:'#9c5c54',roughness:.4,metalness:.03}),
 Object.freeze({id:'studio-graphite',label:'Studio graphite',color:'#505867',roughness:.47,metalness:.24}),
]);
export const STOREFRONT_BUILD_ZONE=Object.freeze({minX:1.5,maxX:5,minZ:-3.5,maxZ:2});
export const buildZone=unit=>estateZoneForUnit(unit)?.zone || (storefrontIdFromUnit(unit)?STOREFRONT_BUILD_ZONE:unit==='808'?STUDIO_BUILD_ZONE:BUILD_ZONE);
const STOREFRONT_ACCESS=Object.freeze({minX:-1.25,maxX:1.25,minZ:-5.45,maxZ:5.55,tag:'storefront-walkway'});
const STOREFRONT_INTERIOR=Object.freeze({minX:-5.65,maxX:5.65,minZ:-5.65,maxZ:5.65});
const ACCESS=Object.freeze({
 '2b':Object.freeze({minX:11.7,maxX:13.8,minZ:4.65,maxZ:5.84,tag:'apartment-walkway'}),
 '808':Object.freeze({minX:-1.96,maxX:1.96,minZ:-4.9,maxZ:8.8,tag:'studio-doorway-walkway'}),
});
export const FURNITURE_CATALOG=Object.freeze([
 Object.freeze({id:'lounge-chair',label:'Lounge chair',w:0.75,d:0.75,h:0.88,seatY:0.46,price:120,color:0x687c85}),
 Object.freeze({id:'studio-stool',label:'Studio stool',w:0.5,d:0.5,h:0.48,seatY:0.48,price:55,color:0x393e48}),
 Object.freeze({id:'side-table',label:'Side table',w:0.5,d:0.5,h:0.55,price:65,color:0x79583d}),
 Object.freeze({id:'two-seat-sofa',label:'Compact sofa',w:1.5,d:0.75,h:0.9,seatY:0.46,price:260,color:0x536c68}),
 Object.freeze({id:'tgg-compact-fridge',label:'TGG compact fridge',category:'Appliances',shape:'fridge',w:.5,d:.5,h:.88,price:145,color:0xadb7bf}),
 ...KIT_FURNITURE,
]);
export const MAX_ROOM_ITEMS=8;
const catalog=id=>FURNITURE_CATALOG.find(item=>item.id===id);
const exactKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const grid=n=>Number.isFinite(n)&&Number.isInteger(n*4);
export const ownsBuildZone=save=>{const a=readApartment(save);return a.lease?.unitId==='2b'&&a.keys===true;};
export const emptyRoom=(unit='2b')=>({format:unit==='808'||storefrontIdFromUnit(unit)||estateZoneForUnit(unit)?PRO_ROOM_FORMAT:ROOM_FORMAT,unit,items:[]});
export function footprint(item){
 const c=catalog(item.catalogId);if(!c)return null;
 const angle=item.rotation*Math.PI/180;
 const a=Math.round(Math.abs(Math.cos(angle))*1e12)/1e12,b=Math.round(Math.abs(Math.sin(angle))*1e12)/1e12;
 const w=c.w*a+c.d*b,d=c.w*b+c.d*a;
 return {minX:item.x-w/2,maxX:item.x+w/2,minZ:item.z-d/2,maxZ:item.z+d/2,tag:'bought:'+item.id};
}
const overlaps=(a,b,pad=0)=>a.minX<b.maxX+pad&&a.maxX>b.minX-pad&&a.minZ<b.maxZ+pad&&a.maxZ>b.minZ-pad;
export function validateRoom(raw,{colliders=[],unit,player}={}){
 let room;
 if(typeof raw==='string'&&raw.length>16000)return {ok:false,reason:'Blueprint is too large.'};
 try{room=typeof raw==='string'?JSON.parse(raw):raw;}catch{return {ok:false,reason:'Invalid JSON.'};}
 const pro=room?.format===PRO_ROOM_FORMAT;
 if(!exactKeys(room,['format','unit','items'])||(!pro&&room.format!==ROOM_FORMAT)||
    !(room.unit==='2b'||pro&&(room.unit==='808'||storefrontIdFromUnit(room.unit)||estateZoneForUnit(room.unit)))||(unit&&room.unit!==unit)||!Array.isArray(room.items)||room.items.length>MAX_ROOM_ITEMS)
  return {ok:false,reason:'Unknown room format, furnishing area or item limit.'};
 const zone=buildZone(room.unit);
 const storefront=storefrontIdFromUnit(room.unit),estate=estateZoneForUnit(room.unit);
 const bounded=n=>Number.isFinite(n)&&Math.abs(n)<1000;
 const itemKeys=['id','catalogId','x','z','rotation'];
 const seen=new Set(),boxes=[],items=[];
 for(const i of room.items){
  if(!(exactKeys(i,itemKeys)||(pro&&exactKeys(i,[...itemKeys,'swatch'])))||typeof i.id!=='string'||!/^[a-z0-9-]{1,40}$/.test(i.id)||seen.has(i.id)||!catalog(i.catalogId)||
   (pro?(!bounded(i.x)||!bounded(i.z)||!bounded(i.rotation)||i.rotation<0||i.rotation>=360||('swatch' in i&&!BUILD_SWATCHES.some(v=>v.id===i.swatch))):(!grid(i.x)||!grid(i.z)||![0,90,180,270].includes(i.rotation))))
   return {ok:false,reason:'Invalid item, floor position, rotation or swatch.'};
  const b=footprint(i);
  if(overlaps(b,estate?.access || (storefront?STOREFRONT_ACCESS:ACCESS[room.unit]),.08))return {ok:false,reason:'Keep the doorway and walking route clear.'};
  if(b.minX<zone.minX||b.maxX>zone.maxX||b.minZ<zone.minZ||b.maxZ>zone.maxZ)return {ok:false,reason:'Keep the doorway and walking route clear: furniture must fit inside the furnishing zone.'};
  if(player&&Number.isFinite(player.x)&&Number.isFinite(player.z)&&overlaps(b,{minX:player.x-.42,maxX:player.x+.42,minZ:player.z-.42,maxZ:player.z+.42}))return {ok:false,reason:'Keep clear of Jordan.'};
  if([...boxes,...colliders].some(other=>overlaps(b,other,0.05)))return {ok:false,reason:'Furniture overlaps another object.'};
  seen.add(i.id);boxes.push(b);items.push({id:i.id,catalogId:i.catalogId,x:i.x,z:i.z,rotation:i.rotation,...(i.swatch&&i.swatch!=='original'?{swatch:i.swatch}:{})});
 }
 const obstacles=[...colliders,...boxes];
 for(const slot of furnitureSlots({items})){
  // Keep all seated approach points inside the actual unit and clear of
  // furniture. This does not claim whole-lot pathfinding certification.
  const limits=estate?.usable || (storefront?STOREFRONT_INTERIOR:room.unit==='808'?{minX:2.7,maxX:7.0,minZ:-5.55,maxZ:-1.5}:{minX:6.42,maxX:17.58,minZ:2.02,maxZ:7.58});
  if(slot.approachX<limits.minX||slot.approachX>limits.maxX||slot.approachZ<limits.minZ||slot.approachZ>limits.maxZ||!availableFurnitureSeat([slot],{x:slot.approachX,z:slot.approachZ},obstacles))return {ok:false,reason:'Rotate or move furniture to keep its seat approach clear.'};
 }
 return {ok:true,room:{format:room.format,unit:room.unit,items}};
}
export function readRoom(save,unit='2b'){
 const storefront=storefrontIdFromUnit(unit);
 const raw=estateZoneForUnit(unit)?hollywoodEstateRoom(save,unit):storefront?storefrontRoom(save,storefront):unit==='808'?readSlice(save,'studioFurniture',()=>({})).room:readApartment(save).furnitureRoom;
 const checked=validateRoom(raw,{unit});
 return checked.ok?checked.room:emptyRoom(unit);
}
export function changeRoom(save,raw,{colliders=[],unit='2b',player}={}){
 const storefront=storefrontIdFromUnit(unit);
 const estate=estateZoneForUnit(unit);
 if(estate&&!readHollywoodEstate(save))return {ok:false,reason:'Purchase the Hollywood Hills estate before furnishing it.',save};
 if(storefront&&!ownsStorefront(save,storefront))return {ok:false,reason:'Purchase this storefront before furnishing it.',save};
 if(unit==='2b'&&!ownsBuildZone(save))return {ok:false,reason:'Sign the 2B lease and collect its keys first.',save};
 const checked=validateRoom(raw,{colliders,unit,player});if(!checked.ok)return {...checked,save};
 const old=readRoom(save,unit),next=checked.room;
 const existing=new Map(old.items.map(i=>[i.id,i]));
 const fresh=new Map(next.items.map(i=>[i.id,i]));
 let cost=0;
 for(const i of next.items){const prior=existing.get(i.id);if(!prior||prior.catalogId!==i.catalogId)cost+=catalog(i.catalogId).price;}
 for(const i of old.items){const replacement=fresh.get(i.id);if(!replacement||replacement.catalogId!==i.catalogId)cost-=Math.floor(catalog(i.catalogId).price*0.5);}
 const cash=save?.profile?.cash;
 if(!Number.isFinite(cash)||cash<0||cash<cost)return {ok:false,reason:'Not enough cash for this layout.',save};
 const paid={...save,profile:{...save.profile,cash:cash-cost}};
 return {ok:true,cost,room:next,save:estate?writeHollywoodEstateRoom(paid,unit,next):storefront?writeStorefrontRoom(paid,storefront,next):unit==='808'?writeSlice(paid,'studioFurniture',{room:next},'furnish-808'):
  writeApartment(paid,{furnitureRoom:next},'furnish-2b')};
}
export function furnitureSlots(room){
 return room.items.flatMap(i=>{
  const c=catalog(i.catalogId);if(!c?.seatY)return [];
  const heading=i.rotation*Math.PI/180,forwardX=Math.sin(heading),forwardZ=Math.cos(heading);
  const sideX=Math.cos(heading),sideZ=-Math.sin(heading);
  const offsets=i.catalogId==='two-seat-sofa'||c.shape==='sofa'?[-0.35,0.35]:[0];
  return offsets.map((offset,n)=>{
   const x=i.x+offset*sideX,z=i.z+offset*sideZ;
   let distance=c.d/2+.52;
   if(i.rotation%90!==0){
    // Exit the same conservative rectangle used by walking, expanded for the player capsule.
    const box=footprint(i),pad=FOOT.radius+.045;
    const tx=forwardX>0?(box.maxX+pad-x)/forwardX:forwardX<0?(box.minX-pad-x)/forwardX:Infinity;
    const tz=forwardZ>0?(box.maxZ+pad-z)/forwardZ:forwardZ<0?(box.minZ-pad-z)/forwardZ:Infinity;
    distance=Math.max(distance,Math.min(tx,tz));
   }
   return {id:'bought:'+i.id+':'+n,label:c.label.toLowerCase(),kind:'sit',x,z,y:c.seatY,heading,
    approachX:x+forwardX*distance,approachZ:z+forwardZ*distance,colliderTag:'bought:'+i.id,needs:{comfort:1,energy:0.2,stress:-0.3}};
  });
 });
}
export function roomPreset(style){
 const items=style==='recording-lounge'?[{id:'preset-chair',catalogId:'lounge-chair',x:12.25,z:7,rotation:180},{id:'preset-table',catalogId:'side-table',x:13.25,z:7,rotation:0}]:
 [{id:'preset-stool',catalogId:'studio-stool',x:12.25,z:7,rotation:180}];
 return {format:ROOM_FORMAT,unit:'2b',items};
}
