/** Original TGG Build / Buy catalog information. This read-only layer never
 * changes placement rules, prices, saved blueprint shape, needs or skill XP.
 * Qualities and wear are catalog estimates; changeRoom remains cash authority.
 */
const facet=(id,label)=>Object.freeze({id,label});
const facets=entries=>Object.freeze(entries.map(([id,label])=>facet(id,label)));
export const CATALOG_ROOMS=facets([
 ['living','Living room'],['bedroom','Bedroom & wardrobe'],['kitchen','Kitchen & dining'],
 ['bathroom','Bathroom & wellness'],['studio','Studio 808'],['study','Study & workspace'],
 ['gaming','Gaming & media'],['outdoor','Outdoor & yard'],['whole-home','Whole home'],
]);
export const CATALOG_FUNCTIONS=facets([
 ['seating','Comfort & seating'],['sleep','Sleep & rest'],['surfaces','Surfaces & counters'],
 ['storage','Storage & organization'],['food','Cooking & refreshments'],['wash','Hygiene & wellness'],
 ['media','Electronics & media'],['studio','Music & creation'],['gaming','Gaming & recreation'],
 ['lighting','Lighting'],['decor','Decor & plants'],['network','Network & office'],['build','Build samples'],
 ['outdoor','Outdoor furnishings'],
]);
export const CATALOG_BUILD_TYPES=facets([
 ['furnishing','Furniture & decor'],['appliance','Freestanding appliance'],['floor-cover','Floor coverings'],
 ['building-sample','Freestanding build samples'],['outdoor-fixture','Outdoor fixtures'],
]);
export const CATALOG_PACKS=facets([
 ['studio-essentials','TGG Studio Essentials'],['retail-showcase','TGG Retail Showcase'],['luxury-collection','TGG Luxury Collection'],['curated-nine','Curated 9 showcase'],
]);
export const CATALOG_TIERS=facets([
 ['foundry','Foundry'],['metro','Metro'],['vanguard','Vanguard'],['atelier','Atelier'],['sovereign','Sovereign'],
]);
export const CATALOG_PRIMARY_GROUPS=facets([
 ['home-comfort','Home comfort'],['bedroom','Bedroom & wardrobe'],['kitchen','Kitchen & dining'],
 ['wellness','Bathroom & wellness'],['studio','Studio & music'],['work-retail','Workspace & retail'],
 ['media-gaming','Media & gaming'],['decor-build-yard','Decor, build & yard'],
]);
export const CURATED_CATALOG_SKUS=Object.freeze([
 Object.freeze({pack:'studio-essentials',id:'tgg-build-booth'}),
 Object.freeze({pack:'studio-essentials',id:'tgg-night-acoustic-tiles'}),
 Object.freeze({pack:'studio-essentials',id:'tgg-pro-tgg-arch-modular-synth-studio-808-pro-studio-silver'}),
 Object.freeze({pack:'retail-showcase',id:'tgg-build-shelves'}),
 Object.freeze({pack:'retail-showcase',id:'tgg-night-sneaker-vitrine'}),
 Object.freeze({pack:'retail-showcase',id:'tgg-build-plaque'}),
 Object.freeze({pack:'luxury-collection',id:'tgg-pro-tgg-night-wrap-sectional-uptown-luxury-heritage'}),
 Object.freeze({pack:'luxury-collection',id:'tgg-pro-tgg-night-canopy-bed-uptown-luxury-heritage'}),
 Object.freeze({pack:'luxury-collection',id:'tgg-night-wide-tv'}),
]);
const curatedLookup=new Map(CURATED_CATALOG_SKUS.map(row=>[row.id,row.pack]));
const tierFacet=new Map(CATALOG_TIERS.map(row=>[row.id,row]));
const primaryFacet=new Map(CATALOG_PRIMARY_GROUPS.map(row=>[row.id,row]));
const packFacet=new Map(CATALOG_PACKS.map(row=>[row.id,row]));
const roomFacet=new Map(CATALOG_ROOMS.map(row=>[row.id,row]));
const functionFacet=new Map(CATALOG_FUNCTIONS.map(row=>[row.id,row]));
const buildFacet=new Map(CATALOG_BUILD_TYPES.map(row=>[row.id,row]));
const memo=new WeakMap();
const sectionRoom={
 'studio 808':'studio','living room':'living','bedroom & wardrobe':'bedroom','kitchen & dining':'kitchen',
 'bathroom & wellness':'bathroom','gaming & flex props':'gaming','outdoor & yard':'outdoor',
};
const safe=v=>typeof v==='string'?v.toLowerCase():'';
const num=v=>Number.isFinite(v)&&v>=0?v:null;
const clamp=n=>Math.min(5,Math.max(0,Math.round(n)));
const contains=(text,re)=>re.test(text);
const toFacets=(keys,lookup)=>Object.freeze([...keys].map(key=>lookup.get(key)).filter(Boolean));

export function catalogMetadata(item){
 if(!item||typeof item!=='object')throw new TypeError('Catalog item required');
 if(memo.has(item))return memo.get(item);
 const category=safe(item.category),use=safe(item.use);
 // Ignore generated IDs and theme labels when classifying a model: "Studio
 // 808 Pro" is a finish collection, not proof this particular sofa is gear.
 const identity=[item.shape,item.form,item.archetypeId,...(item.generated?[]:[item.id,item.label])]
  .map(safe).join(' ').replace(/[-_]/g,' ');
 const rooms=new Set(),functions=new Set();
 const section=sectionRoom[category];if(section)rooms.add(section);
 const outdoor=item.placement==='outdoor',floorCover=item.placement==='floor-cover'||item.id==='woven-area-rug';
 const structuralSample=!floorCover&&(category==='walls & floors'||category==='walls/floors/doors/windows'||
  contains(identity,/\b(wall section|window preview|door preview|display frame|privacy screen|wall sample|partition)\b/));
 const sleep=use==='bed'||contains(identity,/\b(catalog bed|tgg bed|twin platform bed|canopy bed|single bed|futon|bunk)\b/)||
  item.shape==='bed'||item.shape==='tgg-bed';
 const seat=Number.isFinite(item.seatY)&&item.seatY>0;
 const isFood=['cook','drink','grill'].includes(use)||contains(identity,/\b(fridge|refrigerator|freezer|stove|oven|microwave|espresso|cooler|bbq|range|kitchen island|kitchen counter)\b/);
 const wash=use==='wash'||contains(identity,/\b(sink|shower|toilet|bathtub|tub|towel warmer|wellness|hamper)\b/);
 const music=['record','mix','listen'].includes(use)||category==='studio 808'||
  contains(identity,/\b(studio monitor|mixing console|sampler|vocal booth|turntable|speakers|midi|dj|drum pads|microphone|record cabinet|record crate)\b/);
 const games=['play','shoot'].includes(use)||category==='gaming & flex props'||contains(identity,/\b(arcade|game console|basketball hoop|pinball|foosball|pool table)\b/);
 const media=use==='watch'||contains(identity,/\b(tv|television|projector|soundbar|media credenza)\b/);
 const lighting=use==='lights'||category==='lighting'||contains(identity,/\b(lamp|neon|lighting|led ring|rgb wall|rgb totem)\b/);
 const storage=use==='store'||category==='storage'||contains(identity,/\b(shelf|shelves|bookcase|bookshelf|dresser|wardrobe|armoire|cabinet|locker|storage|organizer|shoe tower|safe|vitrine)\b/);
 const surfaces=category==='surfaces'||category==='tables'||category==='workspaces'||
  contains(identity,/\b(desk|table|counter|island|credenza)\b/);
 const network=contains(identity,/\b(router|modem|spectrum fiber)\b/);
 const workspace=contains(identity,/\b(desk|workstation|broadcast)\b/);
 if(sleep){rooms.add('bedroom');functions.add('sleep');}
 if(seat){functions.add('seating');if(!section)rooms.add(contains(identity,/\b(studio|operator)\b/)?'studio':contains(identity,/\b(dining|booth)\b/)?'kitchen':'living');}
 if(isFood){functions.add('food');rooms.add(outdoor?'outdoor':'kitchen');}
 if(wash){functions.add('wash');rooms.add('bathroom');}
 if(music){functions.add('studio');rooms.add('studio');}
 if(games){functions.add('gaming');functions.add('media');rooms.add(outdoor?'outdoor':'gaming');}
 if(media){functions.add('media');rooms.add('living');rooms.add('gaming');}
 if(lighting){functions.add('lighting');if(!section)rooms.add('whole-home');}
 if(storage){functions.add('storage');if(!section)rooms.add(contains(identity,/\b(dresser|wardrobe|armoire|clothes rack|shoe tower)\b/)?'bedroom':'whole-home');}
 if(surfaces){functions.add('surfaces');if(!section)rooms.add(workspace?'study':'living');}
 if(workspace){rooms.add('study');}
 if(network){functions.add('network');functions.add('media');rooms.add('study');}
 if(outdoor){functions.add('outdoor');rooms.add('outdoor');}
 if(floorCover||structuralSample){functions.add('build');rooms.add('whole-home');}
 if(contains(identity,/\b(plant|planter|art|rug|plaque|curtains|decor|statue|fountain)\b/)||
     /decor/.test(category)){functions.add('decor');if(!section)rooms.add('whole-home');}
 if(!functions.size)functions.add('decor');
 if(!rooms.size)rooms.add('whole-home');
 const buildType=outdoor?'outdoor-fixture':floorCover?'floor-cover':structuralSample?'building-sample':
  isFood||wash?'appliance':'furnishing';
 const price=num(item.price),w=num(item.w),d=num(item.d),h=num(item.h);
 const bonuses=item.bonuses||{};
 const ratings=Object.freeze({
  comfort:clamp((seat?3:sleep?4:0)+(num(bonuses.comfort)||0)),
  energy:clamp(sleep?5:seat?2:0),
  nourishment:clamp(isFood?4:0),
  hygiene:clamp(wash?4:0),
  recreation:clamp(games?5:media?4:0),
  creativity:clamp((music?4:workspace?2:0)+(num(bonuses.studio)||0)),
 });
 const skills=Object.freeze([...(music?['Music production']:[]),...(isFood?['Cooking']:[]),
  ...(games?[use==='shoot'?'Sports':'Gaming']:[]),...(workspace?['Focus & study']:[])]);
 const packs=new Set();
 if(music||contains(identity,/\b(acoustic|gobo|broadcast desk|headphone post)\b/))packs.add('studio-essentials');
 if(storage||contains(identity,/\b(display|vitrine|pedestal|counter|console shelf|showcase)\b/))packs.add('retail-showcase');
 if((seat||sleep||media||category==='surfaces')&&/^(uptown-luxury|executive-mogul|luxury)$/.test(safe(item.theme)))packs.add('luxury-collection');
 const curatedPack=curatedLookup.get(item.id);
 if(curatedPack){packs.add(curatedPack);packs.add('curated-nine');}
 const primaryGroup=outdoor||structuralSample||floorCover?'decor-build-yard':wash?'wellness':isFood?'kitchen':
  sleep||section==='bedroom'?'bedroom':music?'studio':media||games?'media-gaming':
  workspace||network||section==='study'||packs.has('retail-showcase')?'work-retail':seat||section==='living'||surfaces?'home-comfort':
  section==='kitchen'?'kitchen':section==='bathroom'?'wellness':'decor-build-yard';
 // Price bands are catalog-review labels, never unlocks or price changes.
 const tier=price===null?'foundry':price<=74?'foundry':price<=149?'metro':price<=249?'vanguard':price<=399?'atelier':'sovereign';
 const tags=Object.freeze([...new Set([...rooms,...functions,primaryGroup,tier,...packs,...skills])]);
 const meta=Object.freeze({
  primaryGroup:primaryFacet.get(primaryGroup),tier:tierFacet.get(tier),tags,curated:Boolean(curatedPack),
  rooms:toFacets(rooms,roomFacet),functions:toFacets(functions,functionFacet),
  buildType:buildFacet.get(buildType),packs:toFacets(packs,packFacet),price,
  resale:price===null?null:Math.floor(price*0.5),
  footprint:Object.freeze({width:w,depth:d,height:h,area:w===null||d===null?null:w*d}),
  ratings,skills,
  placement:outdoor?'Yard furnishing zones only':floorCover?'Floor covering; stay inside furnishing zone':
   structuralSample?'Freestanding display only; does not edit structure':'Use a valid indoor furnishing zone (yard exceptions use catalog policy)',
  clearance:'Actual placement checks rotated footprint, collision, Jordan, doorways and seat approach.',
  condition:'Catalog estimate only; owned wear is not stored.',
 });
 memo.set(item,meta);return meta;
}

/** A hypothetical appraisal, not a checkout price or inventory mutation. */
export function previewCondition(item,percent=100){
 if(!Number.isFinite(percent)||!Number.isInteger(percent)||percent<0||percent>100)
  throw new RangeError('Condition must be a whole number from 0 to 100.');
 const meta=catalogMetadata(item);
 const label=percent>=90?'Like new':percent>=65?'Good':percent>=35?'Worn':'Needs repair';
 return Object.freeze({percent,label,
  notionalValue:meta.price===null?null:Math.floor(meta.price*percent/100),
  actualResale:meta.resale,previewOnly:true});
}

/** Summarize placed furniture, not a second inventory or transfer mechanism.
 * The UI supplies its current draft and persisted household room projections.
 */
export function inventoryRows(roomRecords,lookup){
 if(!Array.isArray(roomRecords)||typeof lookup!=='function')throw new TypeError('Room records and lookup required');
 const rows=[];
 for(const room of roomRecords){
  if(!room||typeof room.unit!=='string'||!Array.isArray(room.items))continue;
  for(const item of room.items){
   if(!item||typeof item.id!=='string'||typeof item.catalogId!=='string')continue;
   const def=lookup(item.catalogId);if(!def)continue;
   const meta=catalogMetadata(def);
   rows.push(Object.freeze({unit:room.unit,roomLabel:room.label||room.unit,state:room.draft?'Draft':'Saved',
    id:item.id,catalogId:item.catalogId,label:def.label,swatch:item.swatch||'original',price:meta.price,resale:meta.resale}));
  }
 }
 return Object.freeze(rows);
}

export const CATALOG_SHEET_FORMAT='tgg.build-buy-catalog-review.v1';
const BLOCKS=Object.freeze(['identity','taxonomy','economy','spatial','gameplayModifiers']);
const ceilLimit=24, byteLimit=240000;
const validText=v=>typeof v==='string'?v:'';
const safeNumber=n=>Number.isFinite(n)?n:null;
/** Use actual furnitureSeatModel(def) and furnitureSwatches(id) through the caller.
 * All entries refer to the EXISTING validated catalog, never new asset definitions.
 */
export function catalogRecord(item,{slots=[],swatches=[]}={}){
 const meta=catalogMetadata(item);
 const identity={id:item.id,label:item.label,shape:validText(item.shape),archetype:validText(item.archetypeId),
  collection:validText(item.theme||item.collection),generated:Boolean(item.generated)};
 const taxonomy={rooms:meta.rooms.map(r=>r.id),functions:meta.functions.map(r=>r.id),buildType:meta.buildType.id,
  packs:meta.packs.map(r=>r.id),primaryGroup:meta.primaryGroup.id,tier:meta.tier.id,tags:meta.tags,curated:meta.curated,householdInventory:'Eligible only when placed by the existing editor'};
 const economy={purchasePrice:meta.price,priceDelta:0,minimumResale:meta.resale,
  actualResale:meta.resale,depreciation:meta.price===null?null:meta.price-meta.resale,
  conditionTracking:'Not stored; appraisal is preview only'};
 const spatial={footprint:meta.footprint,placement:meta.placement,clearance:meta.clearance,
  slots:(Array.isArray(slots)?slots:[]).map(slot=>({kind:validText(slot.kind),x:safeNumber(slot.x),z:safeNumber(slot.z),
    y:safeNumber(slot.y),directions:Array.isArray(slot.directions)?slot.directions.map(d=>d.map(safeNumber)):[]})),
  swatches:(Array.isArray(swatches)?swatches:[]).map(s=>({id:s.id,label:s.label,color:s.color??null}))};
 const gameplayModifiers={ratings:meta.ratings,skills:meta.skills,previewOnly:true,
  note:'Catalog qualities only. Existing live needs/skill systems control any actual changes.'};
 return {identity,taxonomy,economy,spatial,gameplayModifiers};
}

const quote=v=>'"'+String(v).replaceAll('"','""')+'"';
const sortValue=v=>Array.isArray(v)?v.map(sortValue):
 v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sortValue(v[k])])):v;
const canonical=v=>JSON.stringify(sortValue(v));
function validateRows(records,makeRecord){
 if(!Array.isArray(records)||!records.length||records.length>ceilLimit)throw new Error('Review sheet must contain 1–24 existing catalog records.');
 const ids=new Set();
 return records.map(record=>{
  const id=record?.identity?.id;
  if(typeof id!=='string'||ids.has(id))throw new Error('Invalid or duplicate catalog ID.');
  const expected=makeRecord(id);
  if(!expected)throw new Error('Catalog entry is not available in this furnishing area.');
  if(canonical(expected)!==canonical(record))throw new Error('Catalog metadata has changed or is invalid. Export a fresh review sheet.');
  ids.add(id);return expected;
 });
}
export function exportCatalogSheet(records,format='json'){
 if(!Array.isArray(records)||records.length<1||records.length>ceilLimit)throw new Error('Export supports 1–24 records.');
 if(format==='json')return JSON.stringify({format:CATALOG_SHEET_FORMAT,records},null,2);
 if(format!=='csv')throw new Error('Unsupported review format.');
 return ['catalogSchema,'+BLOCKS.join(','),...records.map(r=>[quote(CATALOG_SHEET_FORMAT),...BLOCKS.map(k=>quote(JSON.stringify(r[k])))].join(','))].join('\n');
}
function parseCSV(source){
 // Strict RFC4180-style quoted fields, exact headers and bounded rows/columns.
 const rows=[];let row=[],field='',quoted=false,closed=false;
 function push(){row.push(field);field='';closed=false;if(row.length>6)throw new Error('Unexpected CSV column.');}
 function line(){push();rows.push(row);row=[];if(rows.length>ceilLimit+1)throw new Error('Too many rows.');}
 for(let i=0;i<source.length;i++){
  const c=source[i];
  if(quoted){if(c==='"'){if(source[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
  if(c===','){push();continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&source[i+1]==='\n')i++;line();continue;}
  if(closed)throw new Error('Unexpected characters after CSV quote.');
  if(c==='"'){if(field.length)throw new Error('Unexpected CSV quote.');quoted=true;}else field+=c;
 }
 if(quoted)throw new Error('Unclosed CSV quote.');
 if(row.length||field.length||closed)line();
 return rows;
}
/** Parse and validate metadata only. No calls to changeRoom, save or placement. */
export function importCatalogSheet(raw,makeRecord){
 if(typeof raw!=='string'||raw.length>byteLimit||typeof makeRecord!=='function')return {ok:false,reason:'Invalid or oversized catalog review.'};
 try{
  let records;
  const source=raw.trim().replace(/^\uFEFF/,'');
  if(source.startsWith('{')){
   const doc=JSON.parse(source);if(!doc||doc.format!==CATALOG_SHEET_FORMAT||Object.keys(doc).sort().join(',')!=='format,records')
    throw new Error('Unknown catalog review schema.');
   records=doc.records;
  }else{
   const rows=parseCSV(source);
   if(rows.shift()?.join(',')!=='catalogSchema,'+BLOCKS.join(','))throw new Error('Unknown CSV headers.');
   records=rows.map(row=>{
    if(row.length!==6||row[0]!==CATALOG_SHEET_FORMAT)throw new Error('Unknown catalog review schema.');
    return Object.fromEntries(BLOCKS.map((k,i)=>[k,JSON.parse(row[i+1])]));
   });
  }
  return {ok:true,records:validateRows(records,makeRecord)};
 }catch(err){return {ok:false,reason:String(err?.message||'Invalid catalog review.')};}
}
