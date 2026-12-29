import { familyAiFurnishPockets } from './family-furnishing-pockets.js';
import {livingPresetForMinX,livingStructurePlan} from './family-living-structure.js';
import { FAMILY_LIVING_WING } from './chester-property-layout.js';
import {STUDIO_REAR_LOVESEAT} from '../game/studio-808-seating.js';
/** Career-owned, data-only furniture blueprints. Never execute imported text.
 * Separate from developer-delivered world placements; the apartment lease
 * and existing profile cash are the authority. First zone keeps main routes free.
 */
import { readApartment, writeApartment } from './apartments.js';
import { availableFurnitureSeat, furnitureSeatApproaches } from '../game/furniture-seating.js';
import { FOOT } from '../game/foot-physics.js';
import { TGG_BUILD_CATALOG, SPECTRUM_ROUTER } from './tgg-build-catalog.js';
import { TGG_NIGHT_CATALOG } from './tgg-night-catalog.js';
import { TGG_PROCEDURAL_ITEMS, proceduralFinish } from './tgg-procedural-catalog.js';
import { KIT_FURNITURE } from './build-kits.js';
import { readSlice, writeSlice } from './life-save.js';
import { ownsStorefront, storefrontIdFromUnit, storefrontRoom, writeStorefrontRoom } from '../storefront-empire.js';
export const ROOM_FORMAT='tgg.room-blueprint.v1';
export const BUILD_ZONE=Object.freeze({minX:11.75,maxX:13.75,minZ:6,maxZ:7.5});
export const FAMILY_BUILD_UNIT='family-living';
export const FAMILY_YARD_UNIT='family-yard';
const FRONT_LAWN_LIMITS=Object.freeze({minX:2.25,maxX:8.65,minZ:13.55,maxZ:23.52});
const YARD_PLACEMENT_ZONES=Object.freeze([
 Object.freeze({id:'yard-lawn',label:'Backyard lawn',minX:-8.5,maxX:-2,minZ:-11.75,maxZ:-7.75}),
 Object.freeze({id:'yard-drive-edge',label:'Driveway edge',minX:-8.9,maxX:-7.75,minZ:7.45,maxZ:9.7}),
 Object.freeze({id:'front-lawn',label:'Front lawn · east',minX:3.1,maxX:7.85,minZ:14,maxZ:23,limits:FRONT_LAWN_LIMITS}),
]);
export const FAMILY_YARD_ZONE=Object.freeze({minX:-9,maxX:7.85,minZ:-12,maxZ:23});
const pointIn=(b,x,z)=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ;
export const yardBuildAreaAt=(x,z)=>YARD_PLACEMENT_ZONES.find(b=>b.limits?pointIn(b.limits,x,z):
 x>b.minX-.65&&x<b.maxX+.65&&z>b.minZ-.45&&z<b.maxZ+.7)??null;
export const canReachYardBuild=(x,z)=>!!yardBuildAreaAt(x,z);
// Later authored house annexes may overlap an old backyard design envelope.
// Classify the real occupied room before considering outdoor Build / Buy.
export const familyBuildUnitAt=(x,z,room)=>room?FAMILY_BUILD_UNIT:canReachYardBuild(x,z)?FAMILY_YARD_UNIT:null;
export const furnitureBaseHeight=(unit,z)=>unit===FAMILY_YARD_UNIT?(z>=13.55?0:z>0?.064:.02):0;
// Author small furnishing envelopes along room edges, not across the hinge
// approaches. Enlarging the plan never makes the hallway a valid wall of sofas.
const FAMILY_PLACEMENT_ZONES=Object.freeze([
 Object.freeze({id:'living-entry',label:'Living entry',minX:-3.0,maxX:-1.25,minZ:5.50,maxZ:6.75}),
 Object.freeze({id:'living',label:'Living room',minX:FAMILY_LIVING_WING.minX+.5,maxX:-3.0,minZ:3.76,maxZ:6.73}),
 Object.freeze({id:'bedroom-desk',label:'Bedroom · desk side',minX:-8.55,maxX:-3.55,minZ:-6.55,maxZ:-3.78}),
 Object.freeze({id:'bedroom-door',label:'Bedroom · door side',minX:-8.55,maxX:-3.55,minZ:-2.20,maxZ:-0.28}),
 Object.freeze({id:'kitchen-nook',label:'Kitchen · nook',minX:4.92,maxX:8.66,minZ:.38,maxZ:2.25}),
 Object.freeze({id:'kitchen-wall',label:'Kitchen · counter side',minX:5.70,maxX:8.66,minZ:4.68,maxZ:6.53}),
]);
export const FAMILY_BUILD_ZONE=Object.freeze({minX:FAMILY_LIVING_WING.minX+.25,maxX:8.75,minZ:-9.90,maxZ:6.85});
const finishOptions=entries=>Object.freeze(entries.map(([id,label])=>Object.freeze({id,label})));
export const WALL_FINISHES=finishOptions([['original','Original walls'],['limestone','Warm limestone'],['sage','Soft sage'],['brick','Exposed brick'],['plum','Studio plum'],['warm-white','Warm white']]);
export const FLOOR_FINISHES=finishOptions([['original','Original floor'],['oak','Honey oak'],['carpet','Woven carpet'],['tile','Ceramic tile'],['charcoal-carpet','Charcoal carpet'],['pattern-tile','Patterned tile']]);
export const PRO_ROOM_FORMAT='tgg.room-blueprint.v2';
export const STUDIO_BUILD_ZONE=Object.freeze({minX:3.75,maxX:6.25,minZ:-4.5,maxZ:-2.75});
export const BUILD_SWATCHES=Object.freeze([
 Object.freeze({id:'original',label:'Original',color:null}),
 Object.freeze({id:'amber-oak',label:'Amber oak',color:'#ac7952',roughness:.67,metalness:.03}),
 Object.freeze({id:'meridian-teal',label:'Meridian teal',color:'#478f88',roughness:.82,metalness:.02}),
 Object.freeze({id:'chestnut-vinyl',label:'Chestnut vinyl',color:'#9c5c54',roughness:.4,metalness:.03}),
 Object.freeze({id:'studio-graphite',label:'Studio graphite',color:'#505867',roughness:.47,metalness:.24}),
 Object.freeze({id:'electric-cyan',label:'Electric cyan',color:'#37cbe4',roughness:.55,metalness:.12}),
 Object.freeze({id:'magenta-glow',label:'Magenta glow',color:'#d84fb3',roughness:.57,metalness:.12}),
 Object.freeze({id:'lime-glow',label:'Lime glow',color:'#9bd953',roughness:.57,metalness:.12}),
]);
export const STOREFRONT_BUILD_ZONE=Object.freeze({minX:1.5,maxX:5,minZ:-3.5,maxZ:2});
const familyPlacementLimits=minX=>{
 const preset=livingPresetForMinX(minX);
 if(!preset)throw RangeError('Invalid authored family living width');
 return livingStructurePlan(preset).placement;
};
export const buildZone=(unit,livingMinX=FAMILY_LIVING_WING.minX)=>storefrontIdFromUnit(unit)?STOREFRONT_BUILD_ZONE:unit==='808'?STUDIO_BUILD_ZONE:unit===FAMILY_BUILD_UNIT?
 {...FAMILY_BUILD_ZONE,minX:familyPlacementLimits(livingMinX).zoneMinX}:unit===FAMILY_YARD_UNIT?FAMILY_YARD_ZONE:BUILD_ZONE;
export const buildZones=(unit,livingMinX=FAMILY_LIVING_WING.minX)=>unit===FAMILY_BUILD_UNIT?
 [...FAMILY_PLACEMENT_ZONES.map(zone=>zone.id==='living'?{...zone,minX:familyPlacementLimits(livingMinX).pocketMinX}:zone),...familyAiFurnishPockets(livingMinX)]:
 unit===FAMILY_YARD_UNIT?YARD_PLACEMENT_ZONES:[{id:unit,label:'Furnishing area',...buildZone(unit,livingMinX)}];
const STOREFRONT_ACCESS=Object.freeze({minX:-1.25,maxX:1.25,minZ:-5.45,maxZ:5.55,tag:'storefront-walkway'});
const STOREFRONT_INTERIOR=Object.freeze({minX:-5.65,maxX:5.65,minZ:-5.65,maxZ:5.65});
const ACCESS=Object.freeze({
 '2b':Object.freeze({minX:11.7,maxX:13.8,minZ:4.65,maxZ:5.84,tag:'apartment-walkway'}),
 '808':Object.freeze({minX:-1.96,maxX:1.96,minZ:-4.9,maxZ:8.8,tag:'studio-doorway-walkway'}),
});
const CORE_FURNITURE=[
 Object.freeze({...STUDIO_REAR_LOVESEAT,label:'Studio 808 rear loveseat (authored)',category:'Comfort',shape:'studio-rear-loveseat',price:285,color:0x72645e,use:'sit2',finishOptions:Object.freeze([Object.freeze({id:'original',label:'Original Studio leather',color:null})])}),
 Object.freeze({id:'lounge-chair',label:'Lounge chair',w:0.75,d:0.75,h:0.88,seatY:0.46,price:120,color:0x687c85}),
 Object.freeze({id:'studio-stool',label:'Studio stool',w:0.5,d:0.5,h:0.48,seatY:0.48,price:55,color:0x393e48}),
 Object.freeze({id:'side-table',label:'Side table',w:0.5,d:0.5,h:0.55,price:65,color:0x79583d}),
 Object.freeze({id:'two-seat-sofa',label:'Compact sofa',w:1.5,d:0.75,h:0.9,seatY:0.46,price:260,color:0x536c68}),
 Object.freeze({id:'tgg-dining-booth-seat',label:'Chester upholstered dining booth',category:'Comfort',shape:'sofa',w:1.36,d:.68,h:1.10,seatY:.47,use:'sit2',price:228,color:0x694867}),
 Object.freeze({id:'tgg-compact-fridge',label:'TGG compact fridge',category:'Appliances',shape:'fridge',w:.5,d:.5,h:.88,price:145,color:0xadb7bf}),
 Object.freeze({id:'flat-screen-tv',label:'Flat-screen TV on stand',category:'Electronics',shape:'tv',w:.95,d:.38,h:.9,price:170,color:0x263547}),
 Object.freeze({id:'woven-area-rug',label:'Woven area rug',category:'Decor',shape:'rug',w:1.25,d:.75,h:.025,price:45,color:0x876455}),
 Object.freeze({id:'warm-floor-lamp',label:'Warm floor lamp',category:'Lighting',shape:'lamp',w:.40,d:.40,h:1.45,price:64,color:0xd8ab70}),
 Object.freeze({id:'studio-monitor-stand',label:'Studio monitor and stand',category:'Studio gear',shape:'monitor',w:.40,d:.42,h:1.15,price:105,color:0x343945}),
 Object.freeze({id:'framed-floor-art',label:'Framed floor art',category:'Decor',shape:'art',w:.62,d:.32,h:.82,price:54,color:0x9a735a}),
 ...KIT_FURNITURE,
];
const categoryFor=item=>{
 if(item.category==='Comfort'||item.seatY||item.shape==='bed')return 'Comfort';
 if(/electronic|studio/i.test(item.category||''))return 'Electronics & Studio 808';
 if(/appliance|plumbing/i.test(item.category||''))return 'Appliances';
 if(/decor|light|plant/i.test(item.category||''))return 'Decor & Plants';
 if(/walls|floor/i.test(item.category||''))return 'Walls & Floors';
 return 'Surfaces';
};
export const FURNITURE_CATALOG=Object.freeze([
 ...CORE_FURNITURE.map(item=>Object.freeze({...item,dockCategory:categoryFor(item)})),
 ...[...TGG_BUILD_CATALOG,...TGG_NIGHT_CATALOG].map(item=>Object.freeze({...item,dockCategory:item.category})),
 ...TGG_PROCEDURAL_ITEMS,
]);
export const MAX_ROOM_ITEMS=8;
const catalogIndex=new Map(FURNITURE_CATALOG.map(item=>[item.id,item]));
export const catalogFurniture=id=>catalogIndex.get(id);
const catalog=catalogFurniture;
export const furnitureSwatches=id=>catalogFurniture(id)?.finishOptions??BUILD_SWATCHES;
export const furnitureFinish=(def,id='original')=>proceduralFinish(def,id)??BUILD_SWATCHES.find(s=>s.id===id);

const outdoor=item=>item.placement==='outdoor';
export const availableInBuildUnit=(item,unit)=>item&&(item.id===SPECTRUM_ROUTER?
 [FAMILY_BUILD_UNIT,'2b','808'].includes(unit):unit===FAMILY_YARD_UNIT?outdoor(item)||/patio-chair|planter|plant/.test(item.id):!outdoor(item));
export const furnitureIsSolid=item=>item.catalogId!=='woven-area-rug'&&catalog(item.catalogId)?.placement!=='floor-cover';
const exactKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const grid=n=>Number.isFinite(n)&&Number.isInteger(n*4);
export const ownsBuildZone=save=>{const a=readApartment(save);return a.lease?.unitId==='2b'&&a.keys===true;};
export const emptyRoom=(unit='2b')=>({format:unit===FAMILY_BUILD_UNIT||unit===FAMILY_YARD_UNIT||unit==='808'||storefrontIdFromUnit(unit)?PRO_ROOM_FORMAT:ROOM_FORMAT,unit,items:[]});
export function footprint(item){
 const c=catalog(item.catalogId);if(!c)return null;
 const angle=item.rotation*Math.PI/180;
 const a=Math.round(Math.abs(Math.cos(angle))*1e12)/1e12,b=Math.round(Math.abs(Math.sin(angle))*1e12)/1e12;
 const w=c.w*a+c.d*b,d=c.w*b+c.d*a;
 return {minX:item.x-w/2,maxX:item.x+w/2,minZ:item.z-d/2,maxZ:item.z+d/2,tag:'bought:'+item.id};
}
const overlaps=(a,b,pad=0)=>a.minX<b.maxX+pad&&a.maxX>b.minX-pad&&a.minZ<b.maxZ+pad&&a.maxZ>b.minZ-pad;
export function validateRoom(raw,{colliders=[],unit,player,livingMinX=FAMILY_LIVING_WING.minX}={}){
 let room;
 if(typeof raw==='string'&&raw.length>16000)return {ok:false,reason:'Blueprint is too large.'};
 try{room=typeof raw==='string'?JSON.parse(raw):raw;}catch{return {ok:false,reason:'Invalid JSON.'};}
 const pro=room?.format===PRO_ROOM_FORMAT;
 if(!(exactKeys(room,['format','unit','items'])||(pro&&exactKeys(room,['format','unit','items','finishes'])))||(!pro&&room.format!==ROOM_FORMAT)||
    !(room.unit==='2b'||pro&&(room.unit===FAMILY_BUILD_UNIT||room.unit===FAMILY_YARD_UNIT||room.unit==='808'||storefrontIdFromUnit(room.unit)))||(unit&&room.unit!==unit)||!Array.isArray(room.items)||room.items.length>MAX_ROOM_ITEMS)
  return {ok:false,reason:'Unknown room format, furnishing area or item limit.'};
 const finishes={};
 if('finishes' in room){
  if(room.unit===FAMILY_YARD_UNIT)return {ok:false,reason:'Wall and floor swatches apply to indoor rooms only.'};
  const data=room.finishes;
  if(!data||typeof data!=='object'||Array.isArray(data)||
     Object.keys(data).some(key=>!['wall','floor'].includes(key)))return {ok:false,reason:'Invalid room surfaces.'};
  for(const [key,values] of [['wall',WALL_FINISHES],['floor',FLOOR_FINISHES]]){
   if(!Object.hasOwn(data,key))continue;
   if(!values.some(value=>value.id===data[key]))return {ok:false,reason:'Unknown surface swatch.'};
   if(data[key]!=='original')finishes[key]=data[key];
  }
 }
 if(room.unit===FAMILY_BUILD_UNIT&&!livingPresetForMinX(livingMinX))return {ok:false,reason:'Invalid authored family living width.'};
 const zone=buildZone(room.unit,livingMinX);
 const storefront=storefrontIdFromUnit(room.unit);
 const bounded=n=>Number.isFinite(n)&&Math.abs(n)<1000;
 const itemKeys=['id','catalogId','x','z','rotation'];
 const seen=new Set(),boxes=[],covers=[],items=[],accessLimits=new Map();
 for(const i of room.items){
  if(!(exactKeys(i,itemKeys)||(pro&&exactKeys(i,[...itemKeys,'swatch'])))||typeof i.id!=='string'||!/^[a-z0-9-]{1,40}$/.test(i.id)||seen.has(i.id)||!catalog(i.catalogId)||
   (pro?(!bounded(i.x)||!bounded(i.z)||!bounded(i.rotation)||i.rotation<0||i.rotation>=360||('swatch' in i&&!furnitureSwatches(i.catalogId).some(v=>v.id===i.swatch))):(!grid(i.x)||!grid(i.z)||![0,90,180,270].includes(i.rotation))))
   return {ok:false,reason:'Invalid item, floor position, rotation or swatch.'};
  if(!availableInBuildUnit(catalog(i.catalogId),room.unit))return {ok:false,reason:'This item belongs in a different living or outdoor area.'};
  const isCover=!furnitureIsSolid(i);
  const b=footprint(i);
  const access=storefront?STOREFRONT_ACCESS:ACCESS[room.unit];
  if(!isCover&&access&&overlaps(b,access,.08))return {ok:false,reason:'Keep the doorway and walking route clear.'};
  const contained=area=>b.minX>=area.minX&&b.maxX<=area.maxX&&b.minZ>=area.minZ&&b.maxZ<=area.maxZ;
  const pocket=buildZones(room.unit,livingMinX).find(contained);
  if(!pocket)return {ok:false,reason:'Keep the doorway and walking route clear: furniture must fit inside the furnishing zone.'};
  if(!isCover&&player&&Number.isFinite(player.x)&&Number.isFinite(player.z)&&overlaps(b,{minX:player.x-.42,maxX:player.x+.42,minZ:player.z-.42,maxZ:player.z+.42}))return {ok:false,reason:'Keep clear of Jordan.'};
  if(isCover?covers.some(other=>overlaps(b,other,.02)):[...boxes,...colliders].some(other=>overlaps(b,other,0.05)))return {ok:false,reason:'Furniture overlaps another object.'};
  if(pocket.limits)accessLimits.set(b.tag,pocket.limits);
  seen.add(i.id);(isCover?covers:boxes).push(b);items.push({id:i.id,catalogId:i.catalogId,x:i.x,z:i.z,rotation:i.rotation,...(i.swatch&&i.swatch!=='original'?{swatch:i.swatch}:{})});
 }
 const obstacles=[...colliders,...boxes];
 for(const slot of furnitureSlots({items,unit:room.unit})){
  if(slot.kind==='sleep'&&!colliders.length)continue; // Accept older saved bed layouts; live seating still runs the sweep.
  const limits=accessLimits.get(slot.colliderTag)??(storefront?STOREFRONT_INTERIOR:room.unit==='808'?{minX:2.7,maxX:7.0,minZ:-5.55,maxZ:-1.5}:room.unit===FAMILY_YARD_UNIT?{minX:-9,maxX:-1.75,minZ:-12,maxZ:10}:room.unit===FAMILY_BUILD_UNIT?{minX:slot.z>=3.5?familyPlacementLimits(livingMinX).seatMinX:-8.58,maxX:8.58,minZ:-6.58,maxZ:6.58}:{minX:6.42,maxX:17.58,minZ:2.02,maxZ:7.58});
  if(!furnitureSeatApproaches(slot).some(at=>pointIn(limits,at.x,at.z)&&
    availableFurnitureSeat([slot],{...at,y:slot.approachY},obstacles,.001)))return {ok:false,reason:'Rotate or move furniture to keep its seat approach clear.'};
 }
 return {ok:true,room:{format:room.format,unit:room.unit,items,...(Object.keys(finishes).length?{finishes}:{})}};
}
export function readRoom(save,unit='2b'){
 const storefront=storefrontIdFromUnit(unit);
 const raw=storefront?storefrontRoom(save,storefront):unit==='808'?readSlice(save,'studioFurniture',()=>({})).room:unit===FAMILY_BUILD_UNIT?readSlice(save,'familyFurniture',()=>({})).room:unit===FAMILY_YARD_UNIT?readSlice(save,'familyYard',()=>({})).room:readApartment(save).furnitureRoom;
 const checked=validateRoom(raw,{unit});
 return checked.ok?checked.room:emptyRoom(unit);
}
export function changeRoom(save,raw,{colliders=[],unit='2b',player,livingMinX=FAMILY_LIVING_WING.minX}={}){
 const storefront=storefrontIdFromUnit(unit);
 if(storefront&&!ownsStorefront(save,storefront))return {ok:false,reason:'Purchase this storefront before furnishing it.',save};
 if(unit==='2b'&&!ownsBuildZone(save))return {ok:false,reason:'Sign the 2B lease and collect its keys first.',save};
 const checked=validateRoom(raw,{colliders,unit,player,livingMinX});if(!checked.ok)return {...checked,save};
 const old=readRoom(save,unit),next=checked.room;
 const existing=new Map(old.items.map(i=>[i.id,i]));
 const fresh=new Map(next.items.map(i=>[i.id,i]));
 let cost=0;
 for(const i of next.items){const prior=existing.get(i.id);if(!prior||prior.catalogId!==i.catalogId)cost+=catalog(i.catalogId).price;}
 for(const i of old.items){const replacement=fresh.get(i.id);if(!replacement||replacement.catalogId!==i.catalogId)cost-=Math.floor(catalog(i.catalogId).price*0.5);}
 const cash=save?.profile?.cash;
 if(!Number.isFinite(cash)||cash<0||cash<cost)return {ok:false,reason:'Not enough cash for this layout.',save};
 const paid={...save,profile:{...save.profile,cash:cash-cost}};
 return {ok:true,cost,room:next,save:storefront?writeStorefrontRoom(paid,storefront,next):unit==='808'?writeSlice(paid,'studioFurniture',{room:next},'furnish-808'):
  unit===FAMILY_BUILD_UNIT?writeSlice(paid,'familyFurniture',{room:next},'furnish-family-living'):unit===FAMILY_YARD_UNIT?writeSlice(paid,'familyYard',{room:next},'furnish-family-yard'):writeApartment(paid,{furnitureRoom:next},'furnish-2b')};
}
const REAL_BEDS=new Set(['bed','tgg-build-bed']);
const WIDE_SOFA=new Set(['sofa','tgg-sectional','tgg-leather-sectional']);
const angle=(x,z)=>Math.atan2(x,z);
const safeAxis=n=>Math.abs(n)<1e-9?0:n;
const localPoint=(item,heading,x,z)=>({
 x:item.x+x*Math.cos(heading)+z*Math.sin(heading),
 z:item.z-x*Math.sin(heading)+z*Math.cos(heading),
});

/** Mesh-centred profiles for ownership slots. The only booths that sit are
 * upholstered dining booths; standing recording/isolation booths are gear. */
export function furnitureSeatModel(model){
 if(!model)return null;
 const {shape,form}=model;
 if(model.use==='bed'||REAL_BEDS.has(shape)){
  const y=model.restY??model.sleepY??(shape==='bed'?.51:.448*model.h);
  return [{x:0,z:0,y,kind:'sleep',facing:Math.PI,directions:[[1,0],[-1,0]]}];
 }
 if(!Number.isFinite(model.seatY)||model.seatY<=0)return null;
 const seat=(x,z,directions,facing=0,context=null)=>({x,z,y:model.seatY,kind:'sit',facing,directions,context});
 if(model.id===STUDIO_REAR_LOVESEAT.id)return [-model.seatX,model.seatX].map(x=>seat(x,model.seatZ,[[0,1]],0,'studio-loveseat'));
 if(form==='picnic-bench')return [-1,1].map(side=>seat(0,side*model.d*.354,
   [[0,side],[1,0],[-1,0]],side>0?Math.PI:0,'dining-set'));
 const all=[[0,1],[1,0],[-1,0],[0,-1]];
 const stool=['stool','bench'].includes(shape)||model.id==='studio-stool'||/stool|pouf|ottoman|floor-cushion/.test(form??shape??'');
 const directions=stool?all:all.slice(0,3);
 if(shape==='tgg-night-wrap-sectional')return [[-.68,-.16],[.43,.04]].map(([x,z])=>seat(x,z,directions));
 const generatedSofa=shape==='catalog-seating'&&/sofa|couch|sectional|loveseat|bench|banquette|settee/.test(form);
 const count=generatedSofa?(/loveseat|settee/.test(form)?2:3):
   WIDE_SOFA.has(shape)||model.id==='two-seat-sofa'||model.use==='sit2'?2:1;
 return Array.from({length:count},(_,index)=>seat(
  (index-(count-1)/2)*model.w*(generatedSofa?.907/count:.46),generatedSofa?model.d*.037:0,directions,0,
  model.id==='tgg-dining-booth-seat'?'dining':null));

}

export function furnitureSlots(room){
 if(!Array.isArray(room?.items))return [];
 return room.items.flatMap(item=>{
  const model=catalog(item.catalogId),positions=furnitureSeatModel(model);
  if(!positions)return [];
  const heading=item.rotation*Math.PI/180,box=footprint(item);
  const floorY=furnitureBaseHeight(room.unit,item.z);
  return positions.map((profile,index)=>{
   const center=localPoint(item,heading,profile.x,profile.z);
   const approaches=profile.directions.map(([dirX,dirZ])=>{
    const axis=localPoint({x:0,z:0},heading,dirX,dirZ);
    const x=safeAxis(axis.x),z=safeAxis(axis.z);
    const pad=FOOT.radius+.045;
    const tx=x?(x>0?box.maxX+pad-center.x:box.minX-pad-center.x)/x:Infinity;
    const tz=z?(z>0?box.maxZ+pad-center.z:box.minZ-pad-center.z)/z:Infinity;
    const gap=Math.max(Math.min(tx,tz),dirX?model.w/2+.52-Math.sign(dirX)*profile.x:
      model.d/2+.52-Math.sign(dirZ)*profile.z);
    return {x:center.x+x*gap,z:center.z+z*gap,heading:angle(-x,-z)};
   });
   return {id:'bought:'+item.id+':'+index,itemId:item.id,catalogId:item.catalogId,unit:room.unit,
    label:profile.kind==='sleep'?'bed':model.label.toLowerCase(),kind:profile.kind,...center,y:profile.y+floorY,
    heading:heading+profile.facing,approachY:floorY,approachX:approaches[0].x,approachZ:approaches[0].z,approaches,
    colliderTag:box.tag,context:profile.context||null,needs:{comfort:1+(model.bonuses?.comfort??0)*.13,energy:0.2,stress:-0.3}};
  });
 });
}

export function roomPreset(style){
 const items=style==='recording-lounge'?[{id:'preset-chair',catalogId:'lounge-chair',x:12.25,z:7,rotation:180},{id:'preset-table',catalogId:'side-table',x:13.25,z:7,rotation:0}]:
 [{id:'preset-stool',catalogId:'studio-stool',x:12.25,z:7,rotation:180}];
 return {format:ROOM_FORMAT,unit:'2b',items};
}
