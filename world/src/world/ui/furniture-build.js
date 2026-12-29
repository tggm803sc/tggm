import { proposeFamilyFurnishing } from '../life/family-furnishing-proposal.js';
import {closeFamilyFixturePreview,COFFEE_LAYOUTS,SECTIONAL_LAYOUTS} from '../life/family-fixtures.js';
import { mountUnrealExport } from './unreal-export.js';
import { mountUnifiedReview } from './tgg-unified-review.js';
import * as roomStyles from '../life/furniture-room.js';
import { furnitureAdvertisements, suggestFurnitureAction } from '../life/furniture-advertisements.js';
import { readNeeds } from '../life/needs.js';
import { FAMILY_BUILD_UNIT, FAMILY_YARD_UNIT, availableInBuildUnit, catalogFurniture, furnitureSwatches, PRO_ROOM_FORMAT, buildZone, FURNITURE_CATALOG, footprint, readRoom, changeRoom, validateRoom } from '../life/furniture-room.js';

import { buildBuyHistory } from './build-buy-history.js';
import { storefrontDefinition, storefrontIdFromUnit } from '../storefront-empire.js';
import { furnitureThumbnailUrl } from './furniture-thumbnail.js';
import { designRoom, FIRST_FURNISHINGS, previewFirstFurnishing } from '../life/room-designer.js';
import { BUILD_KITS, BUILD_THEMES, BUILD_CATEGORIES } from '../life/build-kits.js';
import { createCatalogSearch } from '../life/tgg-catalog-search.js';
import { LEVELS, reviewVerticalPlan } from '../life/tgg-vertical-review.js';
import { canonicalEdge, reviewArchitecture, reviewArchitectureRadar, perimeterPlan, ARCHITECTURE_PRESETS, reviewFurnishingPreset } from '../life/tgg-architecture-review.js';
import { surfaceReviewGrid, planSurfaceReview, stageWholeUnitFinish } from '../life/tgg-surface-review.js';
import { resolveCatalogAsset, createPreviewHydrator } from './tgg-catalog-asset-map.js';
import { evaluateLotReview, exportLotReview, importLotReview } from '../life/tgg-lot-review.js';
import { catalogMetadata, catalogRecord, previewCondition, inventoryRows, exportCatalogSheet, importCatalogSheet } from '../life/tgg-build-buy-meta.js';
import { TGG_CATALOG_SECTIONS, TGG_STYLE_THEMES, TGG_SIGNATURE_VARIANTS } from '../life/tgg-procedural-catalog.js';
const browseCache=new Map();
const scopedCatalog=unit=>{
 const key=unit===FAMILY_YARD_UNIT?'yard':'indoors';
 if(!browseCache.has(key)){
  const catalogue=FURNITURE_CATALOG.filter(item=>availableInBuildUnit(item,unit));
  browseCache.set(key,{catalogue,index:createCatalogSearch(catalogue)});
 }
 return browseCache.get(key);
};
const scheduledScopes=new Set();
export function prepareFurnitureCatalog(unit){
 if(typeof window==='undefined')return;
 const key=unit===FAMILY_YARD_UNIT?'yard':'indoors';
 if(browseCache.has(key)||scheduledScopes.has(key))return;
 scheduledScopes.add(key);
 const warm=()=>scopedCatalog(unit);
 if(typeof window.requestIdleCallback==='function')window.requestIdleCallback(warm,{timeout:3000});
 else if(typeof window.setTimeout==='function')window.setTimeout(warm,300);
 else scheduledScopes.delete(key);
}

const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
const money=n=>'$'+Number(n).toLocaleString('en-US');
const TOOL_PATHS=Object.freeze({
 shelf:'M4 6h16M4 12h16M4 18h16',plan:'M4 4h16v16H4zM4 12h11m-3-8v16m4-8h4',
 rotate:'M20 11a8 8 0 1 0-2 5m2-10v5h-5',copy:'M4 20l5-1L20 8l-4-4L5 15l-1 5M13 7l4 4m-9 5 2 2',
 delete:'M5 5h14M9 5V3h6v2m3 0-1 16H7L6 5m4 4v8m4-8v8',undo:'M9 6l-5 5 5 5m-5-5h10a5 5 0 0 1 0 10',
 redo:'M15 6l5 5-5 5m5-5H10a5 5 0 0 0 0 10',place:'M4 13l5 5L20 6',
 save:'M4 4h13l3 3v13H4zm4 0v6h8V4m-8 16v-6h8v6',
});
function iconTool(button,key,visibleText=false){
 const label=button.getAttribute('aria-label')||button.textContent;
 button.setAttribute('aria-label',label);button.title=label;button.removeAttribute('style');
 button.classList.add('w-build-tool');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',TOOL_PATHS[key]);svg.append(path);
 const text=make('span',button.textContent);text.className=visibleText?'w-build-tool-text':'w-build-sr-only';
 button.replaceChildren(svg,text);
 return button;
}


/** Keep only the newest pointer sample and never project more than once per
 * frame. Cancel on commits, editor changes, pointer cancellation and close. */
export function createBuildHoverQueue(request,cancel,onPointer){
 let handle=null,x=0,y=0,altKey=false,fromCatalog=false;
 function flush(){
  handle=null;
  onPointer(x,y,altKey,fromCatalog);
 }
 return {
  push(clientX,clientY,useAlt,catalogDrag){
   x=clientX;y=clientY;altKey=useAlt;fromCatalog=catalogDrag;
   if(handle===null)handle=request(flush);
  },
  clear(){if(handle!==null){cancel(handle);handle=null;}},
 };
}

/** Find a valid preview without staging a purchase or moving an existing item. */
export function nearestPreviewTile(room,item,colliders,livingMinX){
 const other=room.items.filter(i=>i.id!==item.id);
 const zones=roomStyles.buildZones?.(room.unit,livingMinX)||[buildZone(room.unit,livingMinX)];
 let best=null,distance=Infinity;
 for(const zone of zones)for(let row=0;row<=(zone.maxZ-zone.minZ)*4;row++)for(let col=0;col<=(zone.maxX-zone.minX)*4;col++){
  const x=zone.minX+col/4,z=zone.minZ+row/4;
  const d=(x-item.x)**2+(z-item.z)**2;
  if(d>=distance)continue;
  if(!validateRoom({...room,items:[...other,{...item,x,z}]},{colliders,livingMinX}).ok)continue;
  best={x,z};distance=d;
  if(d===0)return best;
 }
 return best;
}

/** Small touch-friendly floor-plan editor. Draft changes never change cash or
 * the world; Apply calls the existing career save owner once. */
export function openFurnitureBuild({save,colliders,onApply,onClose,onPreview,onLayout,onPlace,onCamera,projectBuildFloor,unit='2b',livingMinX,player,mountDisposablePromptReview,onDisposablePromptPreview,fixtureEditor,familyFurnishContext}){
 const original=readRoom(save,unit),zone=buildZone(unit,livingMinX),studio=unit==='808',family=unit===FAMILY_BUILD_UNIT,yard=unit===FAMILY_YARD_UNIT;
 const {catalogue,index}=scopedCatalog(unit);
 const storefront=storefrontDefinition(storefrontIdFromUnit(unit));
 const roomName=storefront?.name || (yard?'Chester Family House · Yard':family?'Chester Family House · Living room':studio?'Studio 808':'Apartment 2B');
 const zones=roomStyles.buildZones?.(unit,livingMinX)||[{...zone,id:'default',label:roomName}];
 let activeZone=zones[0]||zone;
 let gridLimit=7;

 const options={colliders,unit,player,livingMinX};
 let draft={...original,format:PRO_ROOM_FORMAT}, serial=0, selected=null, showCandidate=false, provisionalId=null;
 const gridButtons=[],hoverResults=new Map();
 let gridWindow=null, touchDrag=null, suppressClickUntil=0, disposed=false;
 const hoverQueue=createBuildHoverQueue(
  fn=>window.requestAnimationFrame(fn),handle=>window.cancelAnimationFrame(handle),applyHover);
 let x=storefront?3.25:studio?5:yard?-4:family?-2.25:12.25,z=storefront?-1:studio?-3.5:yard?-9:family?6.25:7,rotation=180,swatch='original',snap=true;
 const history=buildBuyHistory(draft);
 function clearCandidate(){selected=null;showCandidate=false;provisionalId=null;}
 function stage(next){draft=history.stage({...next,format:PRO_ROOM_FORMAT});clearCandidate();render();}
 const dialog=make('dialog');dialog.className='w-build-buy-dock';
 dialog.dataset.collapsed='false';
 let collapsed=false,showFloorPlan=false,fixtureMode=false;
 const sectionId='build-buy-shelf',floorId='build-buy-floor-plan';
 const shelf=make('div');shelf.className='w-build-shelf';shelf.id=sectionId;
 const floor=make('section');floor.className='w-build-floor-plan';floor.id=floorId;
 floor.hidden=true;floor.setAttribute('aria-label','2D Floor Plan');

 dialog.setAttribute('aria-label',roomName+' Build and Buy');
 const wide=!!onPreview;
 const closeMode=make('button','Live Mode (B)');closeMode.type='button';
 closeMode.className='w-build-mode-return';closeMode.addEventListener('click',()=>requestClose());
 const previewSurface=make('div');previewSurface.className='w-build-preview-surface';
 previewSurface.setAttribute('aria-label','3D furniture placement view');
 const modeBar=make('div');modeBar.className='w-build-mode-bar';
 modeBar.append(closeMode);
 if(family||yard){
  const unreal=make('button','Export Scene / Car to Unreal (.glb)');
  unreal.type='button';unreal.className='w-build-mode-export';
  unreal.addEventListener('click',()=>{
   const source={save,draft:{unit,room:draft}};
   mountUnrealExport({getSource:()=>source,note:'Exports the current placed draft, including unapplied furniture. Your career save is unchanged.'});
  });
  modeBar.append(unreal);
 }
 const heading=make('h2',roomName+' · Build / Buy Pro');heading.className='w-build-sr-only';
 const note=make('p','Choose a prebuilt item or a furnished corner. Nothing is charged until you apply your layout.');
 const status=make('p');status.setAttribute('role','status');
 const draftNotice=make('p');draftNotice.setAttribute('role','status');
 const checkout=make('div');checkout.setAttribute('aria-label','Layout checkout');
 checkout.className='w-build-checkout';
 const balance=make('p');balance.style.margin='0';balance.setAttribute('role','status');
 const leaveWarning=make('p');leaveWarning.hidden=true;leaveWarning.setAttribute('role','alert');
 let activeGroup=null;
 const select=make('select');select.setAttribute('aria-label','Furniture catalog');
 // Keep compatibility options for hand-authored fixtures; never add 5,000
 // off-screen records to the browser's <select> or accessibility tree.
 const pinned=catalogue.filter(item=>!item.generated&&!item.packId).slice(0,110);
 const ensureOption=(id)=>{
  const def=index.get(id);
  if(!def)return;
  if(!Array.from(select.options).some(o=>o.value===id)){
   if(select.options.length>140){
    const previous=[...select.options].find(o=>o.dataset.lazy&&o.value!==select.value);
    previous?.remove();
   }
   const option=make('option',def.label+' · '+money(def.price));
   option.value=id;option.dataset.lazy='true';select.append(option);
  }
 };
 for(const c of pinned){const option=make('option',c.label+' · '+money(c.price));option.value=c.id;select.append(option);}
 const selectById=id=>{ensureOption(id);select.value=id;};
 const catalogPanel=make('section');catalogPanel.setAttribute('aria-label','Expandable furniture catalog');
 const catalogHeading=make('h3','Furniture catalog');catalogHeading.tabIndex=-1;catalogHeading.className='w-build-sr-only';
 const search=make('input');search.type='search';search.placeholder='Search furniture';search.setAttribute('aria-label','Search furniture');
 const category=make('select');category.setAttribute('aria-label','Furniture category');
 const theme=make('select');theme.setAttribute('aria-label','Furniture collection');
 const colorFilter=make('select');colorFilter.setAttribute('aria-label','Signature color');
 const facetSelect=(name,placeholder,entries)=>{
  const node=make('select');node.setAttribute('aria-label',name);
  for(const [id,label] of [['',placeholder],...entries.map(f=>[f.id,f.label])]){
   const o=make('option',label);o.value=id;node.append(o);
  }
  return node;
 };
 const roomFilter=facetSelect('Catalog room','All room uses',index.rooms);
 const functionFilter=facetSelect('Catalog function','All functions',index.functions);
 const buildTypeFilter=facetSelect('Catalog build type','All build types',index.buildTypes);
 const packFilter=facetSelect('TGG catalog pack','All TGG packs',index.packs);
 const tierFilter=facetSelect('Catalog price tier','All price tiers',index.tiers);
 const primaryFilter=facetSelect('Catalog primary group','All primary groups',index.primaryGroups);
 const rowPick=facetSelect('Expanded catalog rows','Catalog rows',[2,3,4,5].map(n=>({id:String(n),label:n+' rows'})));
 rowPick.value='2';rowPick.options[0].remove();rowPick.hidden=true;
 for(const [value,label] of [['','All signature colors'],...TGG_SIGNATURE_VARIANTS.map(c=>[c.id,c.label])]){
  const o=make('option',label);o.value=value;colorFilter.append(o);
 }
 for(const [value,label] of [['','All categories'],...[...new Set([...BUILD_CATEGORIES,...FURNITURE_CATALOG.map(i=>i.category).filter(Boolean)])].map(c=>[c,c])]){const o=make('option',label);o.value=value;category.append(o);}
 for(const [value,label] of [['','All collections'],...[...TGG_STYLE_THEMES,...BUILD_THEMES].map(c=>[c.id,c.label])]){const o=make('option',label);o.value=value;theme.append(o);}
 const tiles=make('div');tiles.className='w-build-catalog-cards';
 const catalogCount=make('p');catalogCount.setAttribute('role','status');
 let page=0,expanded=false,drag=null;
 const grid=make('div');grid.className='w-build-floor-grid';
 const coords=make('p');
 const planHeading=make('h3',roomName+' floor plan');planHeading.tabIndex=-1;
 const planHint=make('p','Pick an item and choose a spot. Use Alt or toggle Free-placement for a precise position. Green is clear; red means placement is blocked.');
 const catalogHint=make('p','Choose an item, then drag or click it into the 3D view. The optional 2D Floor Plan is in the toolbar.');
 const description=make('input');description.type='text';description.maxLength=240;description.placeholder='Recording workspace under $200';description.setAttribute('aria-label','Describe furniture layout');description.style.width='100%';
 const designStatus=make('p');designStatus.setAttribute('role','status');
 const list=make('div');
 const usePanel=make('section');usePanel.setAttribute('aria-label','Smart furniture previews');
 const needs=readNeeds(save);
 const json=make('textarea');json.rows=4;json.placeholder='Paste a JSON room blueprint';json.setAttribute('aria-label','Room blueprint JSON');json.style.width='100%';
 const btn=(label,fn)=>{
  const b=make('button',label);b.type='button';
  Object.assign(b.style,{margin:'4px',minHeight:'42px',padding:'8px 10px',background:'#243447',color:'#f2f6f7',border:'1px solid #65748b',borderRadius:'7px',fontWeight:'600'});
  b.addEventListener('click',fn);return b;
 };
 function report(s){if(status.textContent!==s)status.textContent=s;}
 function placeDraft(){
  hoverQueue.clear();
  const next=proposed(),r=validateRoom(next,options);
  if(!r.ok){report(r.reason);return false;}
  const placed=r.room.items.at(-1);
  stage(r.room);onPlace?.(placed);return true;
 }
 function gridPoint(event){
  if(!showFloorPlan||collapsed)return null;
  const r=grid.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)return null;
  if(!r.width||!r.height)return null;
  const u=(event.clientX-r.left)/r.width,v=(event.clientY-r.top)/r.height;
  const {minX,maxX,minZ,maxZ}=gridWindow||gridBounds();
  const cols=Math.min(gridLimit,Math.round((maxX-minX)*4)+1),rows=Math.min(gridLimit,Math.round((maxZ-minZ)*4)+1);

  if(!snap||event.altKey)return {
   x:Math.round((minX+u*(maxX-minX))*1000)/1000,
   z:Math.round((minZ+v*(maxZ-minZ))*1000)/1000,
  };
  const col=Math.min(cols-1,Math.max(0,Math.floor(u*cols)));
  const row=Math.min(rows-1,Math.max(0,Math.floor(v*rows)));
  return {x:minX+col/4,z:minZ+row/4};
 }
 function chooseCatalogItem(item,{jump=false}={}){
  if(!index.get(item.id))return;
  selected=null;showCandidate=true;provisionalId=null;swatch='original';selectById(item.id);snapCandidate();render();
  if(jump&&showFloorPlan){
   planHeading.focus({preventScroll:true});
   planHeading.scrollIntoView({block:'nearest',inline:'nearest'});
  }
 }
 function renderCatalog(){
  const result=index.search({query:search.value,category:category.value,theme:theme.value,color:colorFilter.value,
   room:roomFilter.value,functionId:functionFilter.value,buildType:buildTypeFilter.value,pack:packFilter.value,tier:tierFilter.value,primaryGroup:primaryFilter.value,
   group:activeGroup||'',page,pageSize:expanded?24:8});
  page=result.page;tiles.replaceChildren();
  tiles.dataset.expanded=String(expanded);tiles.style.setProperty('--catalog-rows',rowPick.value||'2');
  catalogCount.textContent=result.total.toLocaleString('en-US')+' matching items · page '+(page+1)+' / '+result.pages;
  for(const item of result.items){
   const tile=make('div');tile.className='w-build-catalog-card';
   const label=item.label+' · '+money(item.price);
   const choose=btn(label,()=>chooseCatalogItem(item,{jump:true}));
   choose.removeAttribute('style');choose.className='w-build-catalog-choose';choose.setAttribute('aria-label',label);
   const caption=make('span',item.label);caption.className='w-build-catalog-name';
   const cost=make('span',money(item.price));cost.className='w-build-catalog-price';
   const thumb=make('img');thumb.className='w-build-catalog-thumb';thumb.alt='';
   thumb.loading='lazy';thumb.decoding='async';thumb.draggable=false;
   thumb.width=120;thumb.height=64;thumb.src=furnitureThumbnailUrl(item);
   choose.replaceChildren(thumb,caption,cost);
   const meta=catalogMetadata(item);
   choose.title=meta.functions.map(f=>f.label).join(' / ')+' · '+meta.rooms.map(f=>f.label).join(' / ')+' · '+(item.bonuses?'Comfort +'+item.bonuses.comfort+' · Hype +'+item.bonuses.hype+' · Studio +'+item.bonuses.studio:'Inspect item details');
   choose.dataset.catalogId=item.id;
   let lastDraggedAt=-Infinity;
   const handle=btn('Drag to grid',event=>{
    if(event.detail===0||performance.now()-lastDraggedAt>400)chooseCatalogItem(item,{jump:true});
   });
   handle.removeAttribute('style');handle.className='w-build-card-drag';handle.textContent='↕';handle.title='Drag to place';
   handle.setAttribute('aria-label','Drag '+item.label+' to grid');
   handle.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    event.preventDefault();lastDraggedAt=-Infinity;chooseCatalogItem(item);
    drag={pointerId:event.pointerId,x:event.clientX,y:event.clientY};handle.setPointerCapture(event.pointerId);
   });
   handle.addEventListener('pointermove',event=>{
    if(drag?.pointerId!==event.pointerId)return;
    hoverQueue.push(event.clientX,event.clientY,event.altKey,true);
   });
   handle.addEventListener('pointerup',event=>{
    if(drag?.pointerId!==event.pointerId)return;
    const {x:startX,y:startY}=drag;drag=null;hoverQueue.clear();
    if(Math.hypot(event.clientX-startX,event.clientY-startY)<6){
     chooseCatalogItem(item,{jump:true});lastDraggedAt=performance.now();return;
    }
    lastDraggedAt=performance.now();
    const p=dropPoint(event);
    if(p){setPointerTarget(p);if(!placeDraft())render();}
    else report('Drop on the floor grid or use the 3D view.');
   });
   const cancelDrag=event=>{
    if(drag?.pointerId===event.pointerId){drag=null;hoverQueue.clear();}
   };
   handle.addEventListener('pointercancel',cancelDrag);
   handle.addEventListener('lostpointercapture',cancelDrag);
   tile.append(choose,handle);tiles.append(tile);
  }
 }
 let searchFrame=null;
 function queueCatalog(){
  page=0;
  if(searchFrame!==null)cancelAnimationFrame(searchFrame);
  searchFrame=requestAnimationFrame(()=>{searchFrame=null;renderCatalog();});
 }
 for(const input of [search,category,theme,colorFilter,roomFilter,functionFilter,buildTypeFilter,packFilter,tierFilter,primaryFilter])input.addEventListener(input===search?'input':'change',queueCatalog);

 const expand=btn('Expand catalog',()=>{expanded=!expanded;expand.textContent=expanded?'Collapse catalog':'Expand catalog';rowPick.hidden=!expanded;page=0;renderCatalog();});
 const filters=make('div');filters.className='w-build-catalog-filters';
 rowPick.addEventListener('change',renderCatalog);
 filters.append(search,category,theme,colorFilter,expand,rowPick,btn('Previous items',()=>{page--;renderCatalog();}),
  btn('Next items',()=>{page++;renderCatalog();}));
 const taxonomy=make('details');taxonomy.className='w-build-taxonomy';
 taxonomy.append(make('summary','Rooms / Functions / Build / TGG packs'));
 const taxonomyFilters=make('div');taxonomyFilters.className='w-build-catalog-filters';
 taxonomyFilters.append(roomFilter,functionFilter,buildTypeFilter,packFilter,tierFilter,primaryFilter,btn('Reset taxonomy filters',()=>{
  for(const input of [roomFilter,functionFilter,buildTypeFilter,packFilter,tierFilter,primaryFilter])input.value='';
  queueCatalog();
 }));
 taxonomy.append(taxonomyFilters,make('p','Room uses are suggestions; actual placement still checks furnishing zones and collision. Packs curate real TGG catalog models.'));
 catalogPanel.append(catalogHeading,tiles,filters,catalogCount,taxonomy,catalogHint);

 const inspector=make('details');inspector.className='w-build-catalog-inspector';
 inspector.append(make('summary','Item details & catalog inspector'));
 const metadata=make('div');metadata.setAttribute('aria-label','Selected catalog metadata');
 const assetView=make('div');assetView.setAttribute('aria-label','Selected catalog model and swatch');
 let selectedAssetKey='';
 const assetHydrator=createPreviewHydrator({load:({id,swatch})=>resolveCatalogAsset(id,swatch,unit),present:asset=>{
  assetView.replaceChildren(make('p',asset.source));if(asset.available){const image=make('img');image.src=asset.thumbnail;image.alt='Selected swatch preview';image.width=144;image.height=96;assetView.append(image,make('p',asset.shape+' · '+asset.swatch+' · catalog preview (not a new GLB)'));}
 }});
 const appraisal=make('div');appraisal.setAttribute('aria-label','Condition appraisal preview');
 const condition=make('input');condition.type='range';condition.min='0';condition.max='100';condition.step='5';condition.value='100';
 condition.setAttribute('aria-label','Preview item condition percent');
 const inspection=make('p');
 const tradeSheet=make('textarea');tradeSheet.rows=4;tradeSheet.maxLength=240000;tradeSheet.placeholder='Paste a TGG catalog review JSON or CSV';tradeSheet.setAttribute('aria-label','Catalog review JSON or CSV');
 tradeSheet.style.width='100%';
 const tradeStatus=make('p');tradeStatus.setAttribute('role','status');
 function currentCatalogRecord(id){
  const def=index.get(id);if(!def)return null;
  return catalogRecord(def,{slots:roomStyles.furnitureSeatModel(def)||[],swatches:furnitureSwatches(def.id)});
 }
 function showAppraisal(){
  const def=index.get(select.value);if(!def){appraisal.replaceChildren();return;}
  const estimate=previewCondition(def,Number(condition.value));
  appraisal.textContent='Condition '+estimate.percent+'% · '+estimate.label+' · hypothetical value '+money(estimate.notionalValue??0)+
    ' · actual existing resale '+money(estimate.actualResale??0)+'. Preview only; wear is not persisted or used for checkout.';
 }
 function showMetadata(){
  if(!inspector.open)return;
  const def=index.get(select.value);if(!def){metadata.replaceChildren(make('p','Select a catalog item to inspect.'));return;}
  const meta=catalogMetadata(def);const record=currentCatalogRecord(def.id);
  const key=def.id+'|'+swatch;if(key!==selectedAssetKey){selectedAssetKey=key;assetHydrator.select({id:def.id,swatch});}
  const f=meta.footprint,m=meta.ratings;
  metadata.replaceChildren(
   make('h3',def.label),assetView,
   make('p','Identity · '+def.id+' · '+(def.shape||'Original model')+' · '+(record.identity.collection||'Base TGG')),
   make('p','Rooms · '+meta.rooms.map(v=>v.label).join(' / ')),
   make('p','Functions · '+meta.functions.map(v=>v.label).join(' / ')+' · Build · '+meta.buildType.label),
   make('p','TGG packs · '+(meta.packs.map(v=>v.label).join(' / ')||'Core catalog')+' · '+meta.tier.label+' price tier · '+meta.primaryGroup.label),
   make('p','Price '+money(meta.price??0)+' · Price delta $0 · Current resale '+money(meta.resale??0)+' · Fixed depreciation '+money(record.economy.depreciation??0)),
   make('p','Footprint · '+f.width+' × '+f.depth+' m · Height '+f.height+' m · '+record.spatial.slots.length+' authored seat/rest slots'),
   make('p',meta.placement+' · '+meta.clearance),
   make('p','Finish options · '+record.spatial.swatches.length+' · use existing swatches below'),
   make('p','Preview ratings /5 · Comfort '+m.comfort+' · Energy '+m.energy+' · Nourishment '+m.nourishment+' · Hygiene '+m.hygiene+' · Recreation '+m.recreation+' · Creativity '+m.creativity),
   make('p','Preview skills · '+(meta.skills.join(' / ')||'None indicated')+' · No automatic XP or motive change.'),
   make('p','Search tags · '+meta.tags.join(' · ')+' · Price tiers are browsing labels, not unlock permissions.')
  );
  showAppraisal();
 }
 condition.addEventListener('input',showAppraisal);
 inspector.addEventListener('toggle',showMetadata);
 function saveCatalogReview(format){
  try{
   const record=currentCatalogRecord(select.value);if(!record){tradeStatus.textContent='Select an existing catalog model.';return;}
   const content=exportCatalogSheet([record],format);
   tradeSheet.value=content; const url=URL.createObjectURL(new Blob([content],{type:format==='json'?'application/json':'text/csv'}));
   const a=make('a');a.href=url;a.download='tgg-catalog-review.'+format;document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
   tradeStatus.textContent='Exported selected model metadata; no purchase or blueprint changes.';
  }catch(e){tradeStatus.textContent=e.message;}
 }
 function loadCatalogReview(){
  const result=importCatalogSheet(tradeSheet.value,currentCatalogRecord);
  if(!result.ok){tradeStatus.textContent=result.reason;return;}
  const item=index.get(result.records[0].identity.id);
  if(item)chooseCatalogItem(item);
  tradeStatus.textContent='Validated '+result.records.length+' catalog record(s). First item previewed; nothing placed or purchased.';
 }
 inspection.textContent='Inspector reveals existing model metadata only. It does not unlock hidden items, bypass collision or grant free purchases. POS/signage or smart-TV software without verified models remain future work.';
 inspector.append(metadata,condition,appraisal,inspection,tradeSheet,
  btn('Export catalog JSON',()=>saveCatalogReview('json')),btn('Export catalog CSV',()=>saveCatalogReview('csv')),
  btn('Load catalog review',loadCatalogReview),tradeStatus);

 const inventory=make('details');inventory.className='w-build-inventory';
 inventory.append(make('summary','Household Inventory (placed items)'),make('p','Review the current draft and saved household room placements. This is not a storage or transfer system.'));
 const inventoryList=make('div');inventoryList.setAttribute('aria-label','Placed household items');inventory.append(inventoryList);
 function showInventory(){
  if(!inventory.open)return;
  const labels={'2b':'Apartment 2B',[FAMILY_BUILD_UNIT]:'Chester Family House',[FAMILY_YARD_UNIT]:'Chester yard','808':'Studio 808'};
  const household=[FAMILY_BUILD_UNIT,FAMILY_YARD_UNIT,'2b'];
  const rooms=[{...draft,label:roomName,draft:true},...household.filter(u=>u!==unit).map(u=>({...readRoom(save,u),label:labels[u]}))];
  const rows=inventoryRows(rooms,catalogFurniture);
  inventoryList.replaceChildren(make('p',rows.length+' placed or staged item(s)'));
  for(const row of rows)inventoryList.append(make('p',row.state+' · '+row.roomLabel+' · '+row.label+' · '+row.swatch+' · Existing resale '+money(row.resale??0)));
 }
 inventory.addEventListener('toggle',showInventory);

// Appraisal uses the same save/room/placement options and the existing history.
 const lotReview=make('details');lotReview.className='w-build-catalog-inspector';
 lotReview.append(make('summary','Lot appraisal & budget review'));
 const lotInfo=make('div');lotInfo.setAttribute('aria-label','Lot appraisal report');
 const lotCondition=make('input');lotCondition.type='range';lotCondition.min='0';lotCondition.max='100';lotCondition.value='100';lotCondition.setAttribute('aria-label','Preview lot condition percent');
 const lotMarkup=make('input');lotMarkup.type='range';lotMarkup.min='0';lotMarkup.max='100';lotMarkup.value='0';lotMarkup.setAttribute('aria-label','Hypothetical retail markup percent');
 const lotJSON=make('textarea');lotJSON.rows=5;lotJSON.maxLength=64000;lotJSON.setAttribute('aria-label','Lot review JSON');
 const lotStatus=make('p');lotStatus.setAttribute('role','status');
 function lotSettings(){return {options,condition:Number(lotCondition.value),markup:Number(lotMarkup.value)};}
 function showLotReview(){
  if(!lotReview.open)return;
  const result=evaluateLotReview(save,draft,lotSettings());
  if(!result.ok){lotInfo.replaceChildren(make('p',result.reason));return;}
  const r=result.report,v=r.valuation,b=r.budget,e=r.environment;
  lotInfo.replaceChildren(
   make('p','Existing checkout · Cash '+money(b.startingCash)+' · layout '+money(b.layoutCost)+' · after Apply '+money(b.afterApply)),
   make('p','Catalog value '+money(v.catalogCost)+' · existing resale '+money(v.actualResale)),
   make('p','Condition '+lotCondition.value+'% · proposed appraisal resale '+money(v.proposedResale)+' · hypothetical depreciation '+money(v.proposedDepreciation)),
   make('p','Proposed retail markup '+v.markup+'% · quote '+money(v.retailValue)+' · not a sale'),
   make('p','Environment review · '+e.distinctModels+' distinct models · '+e.weightedCount+' weighted items · '+e.authoredSeatOrRestSlots+' seat/rest slots'),
   make('p',Object.entries(e.score).map(([k,n])=>k+' '+n+'/100').join(' · ')||'No furnished environment score.'),
   make('p',r.policy));
 }
 function downloadLot(){
  const result=exportLotReview(save,draft,lotSettings());
  if(!result.ok){lotStatus.textContent=result.reason;return;}
  lotJSON.value=result.document;
  const url=URL.createObjectURL(new Blob([result.document],{type:'application/json'}));
  const a=make('a');a.href=url;a.download='tgg-lot-review.json';document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  lotStatus.textContent='Exported validated lot review; nothing committed to your household.';
 }
 function stageLot(){
  const result=importLotReview(save,lotJSON.value,options);
  if(!result.ok){lotStatus.textContent=result.reason;return;}
  lotCondition.value=String(result.review.condition);lotMarkup.value=String(result.review.markup);
  stage(result.room);
  lotStatus.textContent='Validated lot staged in the existing undo / redo history. Apply remains required; no cash or save changed.';
 }
 lotCondition.addEventListener('input',showLotReview);lotMarkup.addEventListener('input',showLotReview);
 lotReview.addEventListener('toggle',showLotReview);
 lotReview.append(make('p','Hypothetical appraisal for the staged furnishing area. Actual game economy remains unchanged.'),
  make('label','Condition preview'),lotCondition,make('label','Retail markup preview'),lotMarkup,lotInfo,lotJSON,
  btn('Export lot review',downloadLot),btn('Validate and stage lot review',stageLot),lotStatus);

 function candidate(){
  let id=selected||provisionalId;
  if(!id){
   do{id='furniture-'+Date.now().toString(36)+'-'+(++serial);}while(draft.items.some(i=>i.id===id));
   provisionalId=id;
  }
  return {id,catalogId:select.value,x,z,rotation,...(swatch==='original'?{}:{swatch})};
 }
 function proposed(){const item=candidate();return {...draft,items:[...draft.items.filter(i=>i.id!==item.id),item]};}
 function snapCandidate(){
  if(!snap)return;
  const tile=nearestPreviewTile(draft,candidate(),colliders,livingMinX);
  if(tile){x=tile.x;z=tile.z;}
 }
 function editItem(i,clone=false){
  selected=clone?null:i.id;provisionalId=null;
  showCandidate=true;selectById(i.catalogId);swatch=i.swatch||'original';rotation=i.rotation;
  x=i.x;z=i.z;if(clone)snapCandidate();render();
 }
 const snapControl=btn('Grid snapping: On',()=>{
  snap=!snap;
  if(snap){x=Math.round(x*4)/4;z=Math.round(z*4)/4;}render();
 });
 const angle=make('input');angle.type='range';angle.min='0';angle.max='359.9';angle.step='0.1';
 angle.setAttribute('aria-label','Smooth rotation');angle.addEventListener('input',()=>{
  rotation=Number(angle.value);showCandidate=true;render();
 });
 const undo=btn('Undo',()=>{draft=history.undo();clearCandidate();render();});
 const redo=btn('Redo',()=>{draft=history.redo();clearCandidate();render();});
 const eyedropper=btn('Eyedropper (E)',()=>{const item=draft.items.find(i=>i.id===selected)||draft.items.at(-1);if(item)editItem(item,true);});
 const swatches=make('div');swatches.className='w-build-swatches';swatches.setAttribute('role','group');
 swatches.setAttribute('aria-label','Furniture finish swatches');
 let shownSwatches=null,swatchButtons=[];
 function renderSwatches(){
  const options=furnitureSwatches(select.value);
  if(shownSwatches!==options){
   shownSwatches=options;
   swatches.replaceChildren();
   swatchButtons=options.map(finish=>{
    const b=btn(finish.label,()=>{swatch=finish.id;showCandidate=true;render();});
    b.removeAttribute('style');b.className='w-build-swatch';b.setAttribute('aria-label',finish.label);b.title=finish.label;
    const dot=make('span');dot.className='w-build-swatch-dot';dot.setAttribute('aria-hidden','true');
    if(finish.color)dot.style.background=finish.color;
    const label=make('span',finish.label);label.className='w-build-sr-only';
    b.replaceChildren(dot,label);
    swatches.append(b);return b;
   });
  }
  swatchButtons.forEach((b,n)=>b.setAttribute('aria-pressed',String(options[n].id===swatch)));
 }
 const cameraBar=make('div');cameraBar.className='w-build-camera-controls';cameraBar.setAttribute('aria-label','Build camera');
 for(const [id,label] of [['overhead','Overhead'],['free','Free camera'],['left','Pan left'],['right','Pan right'],['up','Pan up'],['down','Pan down'],['orbit','Orbit camera'],['in','Zoom in'],['out','Zoom out'],['reset','Reset camera']])cameraBar.append(btn(label,()=>onCamera?.(id)));
 const groupBar=make('nav');groupBar.className='w-build-categories';groupBar.setAttribute('aria-label','Build and Buy categories');
 const finishPanel=make('section');finishPanel.hidden=true;finishPanel.setAttribute('aria-label','Walls & Floors');
 const finishSelects={};
 for(const [key,label,surfaceOptions] of [['wall','Wall finish',roomStyles.WALL_FINISHES||[]],['floor','Floor finish',roomStyles.FLOOR_FINISHES||[]]]) {
  const selectFinish=make('select');selectFinish.setAttribute('aria-label',label);
  for(const item of surfaceOptions){const o=make('option',item.label);o.value=item.id;selectFinish.append(o);}
  if(surfaceOptions.length){const line=make('label',label+' ');line.append(selectFinish);finishPanel.append(line);}
  finishSelects[key]=selectFinish;
  selectFinish.addEventListener('change',()=>{
   const result=stageWholeUnitFinish(save,draft,{options,kind:key,finish:selectFinish.value});
   if(!result.ok){report(result.reason);render();return;}
   stage(result.room);
  });
 }
// Only a review grid of the existing furnishing pocket. No per-cell
 // paint changes are written to the room, saves or world render.
 const paint=make('details');paint.append(make('summary','Surface stroke / fill cost review'));
 paint.append(make('p','Estimate quarter-metre tiles or boundary segments in one furnishing pocket. Boundary edges are not physical wall meshes. Shift+click a tile fills the selected pocket. Whole-unit finish controls above remain the only saved material changes.'));
 const paintZone=facetSelect('Surface review furnishing pocket','Choose pocket',roomStyles.buildZones(unit,livingMinX).map(z=>({id:z.id,label:z.label||z.id})));
 paintZone.options[0].remove();
 const paintKind=facetSelect('Surface review kind','Surface',[{id:'floor',label:'Floor tiles'},{id:'wall',label:'Boundary edges'}]);paintKind.options[0].remove();
 const paintFinish=make('select');paintFinish.setAttribute('aria-label','Surface review finish');
 const paintBoard=make('div');paintBoard.setAttribute('aria-label','Surface cost review grid');
 Object.assign(paintBoard.style,{display:'grid',gap:'2px',overflow:'auto',maxHeight:'185px'});
 const paintResult=make('p');paintResult.setAttribute('aria-label','Surface cost estimate');
 let paintPoints=[],paintButtons=[];
 function quotePaint(mode='stroke'){
  const r=planSurfaceReview(save,draft,{options,zoneId:paintZone.value,kind:paintKind.value,finish:paintFinish.value,mode,points:paintPoints});
  if(!r.ok){paintResult.textContent=r.reason;return;}
  paintResult.textContent=r.report.selection+' selected · '+r.report.changed+' changed · hypothetical cost '+money(r.report.estimatedCost)+' · no live charge. '+r.report.note;
 }
 function resetPaint(){
  paintPoints=[];paintButtons=[];paintBoard.replaceChildren();
  const geometry=surfaceReviewGrid(unit,paintZone.value);
  const finishes=paintKind.value==='floor'?roomStyles.FLOOR_FINISHES:roomStyles.WALL_FINISHES;
  paintFinish.replaceChildren();for(const f of finishes){const o=make('option',f.label);o.value=f.id;paintFinish.append(o);}
  if(!geometry){paintResult.textContent='No indoor furnishing pocket available.';return;}
  paintBoard.style.gridTemplateColumns='repeat('+geometry.cols+', minmax(18px,1fr))';
  function addPoint(p){
   if(!paintPoints.some(v=>v.x===p.x&&v.z===p.z&&v.edge===p.edge))paintPoints.push(p);
  }
  for(let z=0;z<geometry.rows;z++)for(let x=0;x<geometry.cols;x++){
   const points=paintKind.value==='floor'?[{x,z}]:[
    ...(z===0?[{x,z,edge:'N'}]:[]),...(z===geometry.rows-1?[{x,z,edge:'S'}]:[]),
    ...(x===0?[{x,z,edge:'W'}]:[]),...(x===geometry.cols-1?[{x,z,edge:'E'}]:[])];
   if(!points.length){paintBoard.append(make('span'));continue;}
   const cell=btn(paintKind.value==='floor'?'·':points.map(p=>p.edge).join(''),event=>{
    if(event.shiftKey){paintPoints=[];for(const entry of paintButtons){entry.points.forEach(addPoint);entry.cell.setAttribute('aria-pressed','true');}quotePaint('fill');return;}
    points.forEach(addPoint);cell.setAttribute('aria-pressed','true');quotePaint();
   });
   cell.removeAttribute('style');cell.setAttribute('aria-label','Paint estimate cell '+x+','+z+(paintKind.value==='wall'?' edges '+points.map(p=>p.edge).join(''):''));
   cell.setAttribute('aria-pressed','false');
   Object.assign(cell.style,{minHeight:'18px',padding:'1px',fontSize:'.7rem',cursor:'crosshair'});
   paintButtons.push({cell,points});paintBoard.append(cell);
  }
  quotePaint();
 }
 paintZone.addEventListener('change',resetPaint);paintKind.addEventListener('change',resetPaint);paintFinish.addEventListener('change',()=>quotePaint());
 paint.addEventListener('toggle',()=>{if(paint.open){if(!paintButtons.length)resetPaint();else quotePaint();}});
 paint.append(paintZone,paintKind,paintFinish,paintBoard,btn('Fill selected pocket (review)',()=>{
  paintPoints=[];for(const entry of paintButtons){entry.points.forEach(p=>paintPoints.push(p));entry.cell.setAttribute('aria-pressed','true');}quotePaint('fill');
 }),btn('Clear paint review',()=>{paintPoints=[];paintButtons.forEach(v=>v.cell.setAttribute('aria-pressed','false'));quotePaint();}),paintResult);
 if(!yard)finishPanel.append(paint);

 const architecture=make('details');architecture.className='w-build-catalog-inspector';
 architecture.append(make('summary','Architecture sketch & furnishing presets'),
  make('p','Structural review only: draw shared edges and test enclosure & door links in an existing furnishing pocket. No walls, holes, collisions, or structural changes are committed.'));
 const archZone=facetSelect('Architecture furnishing pocket','Choose pocket',roomStyles.buildZones(unit,livingMinX).map(z=>({id:z.id,label:z.label||z.id})));archZone.options[0].remove();
 const archX=make('input');archX.type='number';archX.min='0';archX.value='0';archX.setAttribute('aria-label','Review edge x');
 const archZ=make('input');archZ.type='number';archZ.min='0';archZ.value='0';archZ.setAttribute('aria-label','Review edge z');
 const archSide=facetSelect('Review edge side','Side',['N','E','S','W'].map(id=>({id,label:id})));archSide.options[0].remove();
 const archKind=facetSelect('Review edge type','Type',['wall','door','archway','window'].map(id=>({id,label:id})));archKind.options[0].remove();
 const archText=make('textarea');archText.rows=5;archText.maxLength=120000;archText.setAttribute('aria-label','Architecture review edges JSON');
 const archReport=make('p');archReport.setAttribute('aria-label','Architecture sketch report');
 let referenceEdges=[],reviewEdges=[];
 let activeFloor='ground';const floorSketches=new Map([['ground',[]]]),floorReferences=new Map();
 const floorSelect=facetSelect('Architecture review floor','Floor',LEVELS.map(l=>({id:l.id,label:l.label+' · '+l.height.toFixed(1)+' m'})));floorSelect.options[0].remove();
 const levelStatus=make('p');levelStatus.setAttribute('aria-label','Vertical review report');
 const portalText=make('textarea');portalText.rows=6;portalText.maxLength=30000;portalText.setAttribute('aria-label','Vertical portal review JSON');
 portalText.value=JSON.stringify({portals:[],blocked:[],route:{from:{floor:'ground',x:0,z:0},to:{floor:'rooftop',x:0,z:0}}},null,2);
 const reviewLevel=()=>{try{const d=JSON.parse(portalText.value);if(!d||Object.keys(d).some(k=>!['portals','blocked','route'].includes(k))){levelStatus.textContent='Invalid vertical review JSON.';return;}
 const r=reviewVerticalPlan({unit,zoneId:archZone.value,floors:[...floorSketches].map(([id,edges])=>({id,edges})),portals:d.portals??[],blocked:d.blocked??[],route:d.route});
 if(!r.ok){levelStatus.textContent=r.reason;return;}
 levelStatus.textContent=r.report.levels.map(l=>l.label+' '+l.height.toFixed(1)+' m ('+l.rooms+' rooms)').join(' · ')+' · '+r.report.portals.length+' vertical portals · '+money(r.report.quote.portalEstimate)+' hypothetical estimate · '+(r.report.route.ok?'Review route connected ('+r.report.route.links.length+' links)':r.report.route.reason)+' · '+r.report.note;
 }catch{levelStatus.textContent='Invalid vertical review JSON.';}};
 floorSelect.addEventListener('change',()=>{floorReferences.set(activeFloor,referenceEdges);activeFloor=floorSelect.value;referenceEdges=floorReferences.get(activeFloor)||[];setArch(floorSketches.get(activeFloor)||[]);});
 const radar=make('div');radar.setAttribute('aria-label','Architecture review radar');radar.className='w-build-room-radar';
 const radarInfo=make('p');radarInfo.setAttribute('aria-label','Radar room score');
 let heatmap=false,selectedZone='';
 const radarToggle=btn('Show room score heatmap',()=>{heatmap=!heatmap;radarToggle.textContent=heatmap?'Show room zoning':'Show room score heatmap';showArch();});
 const svgNode=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
 function drawRadar(){
  const result=reviewArchitectureRadar({unit,zoneId:archZone.value,after:reviewEdges,room:activeFloor==='ground'?draft:{...draft,items:[]},options});
  if(!result.ok){radar.replaceChildren(make('p',result.reason));return;}
  const r=result.report,step=12,colors=['#43695f','#755c47','#43617e','#77618c','#788257'];
  const svg=svgNode('svg',{viewBox:'-3 -3 '+(r.grid.cols*step+6)+' '+(r.grid.rows*step+6),role:'img','aria-label':'Draft floorplan room zoning radar',width:'100%'});
  svg.style.maxHeight='220px';svg.style.background='#14191f';
  const heat=new Map(r.heat.map(row=>[row.id,row]));
  const roomOrder=new Map(r.rooms.map((room,i)=>[room.id,i]));
  const showRoom=id=>{
   const row=heat.get(id);selectedZone=id;
   radarInfo.textContent=row?id+' · '+row.items.length+' existing furnishings · review score '+row.score+'/100 · '+Object.entries(row.ratings).map(([k,v])=>k+' '+v).join(' · '):'Exterior or unenclosed sketch cell; no enclosed-room score.';
  };
  for(let z=0;z<r.grid.rows;z++)for(let x=0;x<r.grid.cols;x++){
   const id=r.cells[z][x],value=heat.get(id)?.score??0;
   const fill=id==='outside'?'#242b31':heatmap?'hsl('+Math.round(value*1.2)+' 58% '+(23+value*.17)+'%)':colors[roomOrder.get(id)%colors.length];
   const tile=svgNode('rect',{x:x*step,y:z*step,width:step,height:step,fill,stroke:'#33404a','stroke-width':'.4','data-room':id,'data-score':value});
   const title=svgNode('title');title.textContent=id+' score '+value+'/100';tile.append(title);tile.addEventListener('click',()=>showRoom(id));svg.append(tile);
  }
  for(const edge of r.edges){
   const c=edge.kind==='window'?'#52c9f2':edge.kind==='door'?(edge.open?'#6be7a7':'#efad64'):edge.kind==='archway'?'#d5a4ff':'#f5da91';
   const line=svgNode('line',{x1:edge.x*step,y1:edge.z*step,x2:(edge.x+(edge.axis==='H'?1:0))*step,y2:(edge.z+(edge.axis==='V'?1:0))*step,stroke:c,'stroke-width':edge.kind==='wall'?2.3:3,'data-opening':edge.kind,'data-open':edge.open??true});
   if(edge.kind==='window'||edge.kind==='door'&&edge.open)line.setAttribute('stroke-dasharray','4 2');
   const title=svgNode('title');title.textContent=edge.kind+(edge.open!==undefined?' '+(edge.open?'open':'closed'):'');line.append(title);svg.append(line);
  }
  radar.replaceChildren(svg,make('p','Gold walls · Green open door · Amber closed door · Blue window · Violet archway. Sketch only; window never connects walk traversal.'));
  if(selectedZone)showRoom(selectedZone);else radarInfo.textContent=r.rooms.length+' enclosed review zones · select a tile for existing furnishing score.';
 }
 function toggleOpening(){
  const g=surfaceReviewGrid(unit,archZone.value);
  const probe=g&&canonicalEdge(g,{x:Number(archX.value),z:Number(archZ.value),side:archSide.value,kind:archKind.value});
  if(!probe){archReport.textContent='Invalid or out-of-bounds wall edge.';return;}
  const previous=reviewEdges.find(v=>canonicalEdge(g,v)?.key===probe.key),edge=previous&&canonicalEdge(g,previous);
  if(!edge||!['door','window'].includes(edge.kind)){archReport.textContent='Select an existing door or window review edge.';return;}
  setArch(reviewEdges.map(v=>canonicalEdge(g,v)?.key===probe.key?{...v,open:!edge.open}:v));
 }
 function showArch(){
  const r=reviewArchitecture({unit,zoneId:archZone.value,before:referenceEdges,after:reviewEdges});
  if(!r.ok){archReport.textContent=r.reason;radar.replaceChildren();return r;}
  const q=r.report.quote;archReport.textContent=r.report.uniqueEdges+' unique edges · '+r.report.rooms.length+' enclosed rooms · '+r.report.traversalLinks.length+' door/arch traversal links · build '+money(q.buildCost)+' · demolition '+money(q.demolitionCost)+' · hypothetical total '+money(q.total)+' · no live charge';
  drawRadar();return r;
 }
 function setArch(value){reviewEdges=value;floorSketches.set(activeFloor,value);archText.value=JSON.stringify(reviewEdges,null,2);showArch();unifiedReview.refresh();}
 function changeEdge(remove=false){
  const g=surfaceReviewGrid(unit,archZone.value),candidate={x:Number(archX.value),z:Number(archZ.value),side:archSide.value,kind:archKind.value};
  const edge=g&&canonicalEdge(g,candidate);if(!edge){archReport.textContent='Invalid or out-of-bounds wall edge.';return;}
  const next=reviewEdges.filter(v=>canonicalEdge(g,v)?.key!==edge.key);if(!remove)next.push(candidate);setArch(next);
 }
 function validateArchText(){
  try{const raw=JSON.parse(archText.value);const result=reviewArchitecture({unit,zoneId:archZone.value,before:referenceEdges,after:raw});
  if(!result.ok){archReport.textContent=result.reason;return;}setArch(raw);}catch{archReport.textContent='Invalid architecture JSON.';}
 }
 archZone.addEventListener('change',()=>{referenceEdges=[];floorReferences.clear();floorSketches.clear();activeFloor='ground';floorSelect.value='ground';levelStatus.textContent='New pocket selected; no portal review validated.';setArch([]);});
 architecture.addEventListener('toggle',()=>{if(architecture.open)showArch();});
 if(!yard)architecture.append(archZone,floorSelect,make('p','Conceptual levels at 3.2 m increments; upper-level heatmaps have no actual furnished geometry.'),archX,archZ,archSide,archKind,
  btn('Add or replace review edge',()=>changeEdge()),btn('Remove review edge',()=>changeEdge(true)),btn('Toggle selected door/window (review)',toggleOpening),btn('Sketch enclosing perimeter',()=>setArch(perimeterPlan(unit,archZone.value))),
  btn('Set sketch as estimate reference',()=>{referenceEdges=structuredClone(reviewEdges);showArch();}),btn('Clear sketch only',()=>setArch([])),
  archText,btn('Validate structural review JSON',validateArchText),archReport,radarToggle,radar,radarInfo,
  make('h3','Vertical portal and route review'),make('p','Explicit review footprints, endpoints and blocked cells only. No new floor meshes or walking are simulated.'),
  btn('Copy selected sketch to conceptual levels',()=>{for(const l of LEVELS)if(l.id!==activeFloor)floorSketches.set(l.id,structuredClone(reviewEdges));levelStatus.textContent='Copied sketch to four conceptual levels only. Validate a portal proposal next.';}),
  btn('Prepare aligned elevator proposal',()=>{portalText.value=JSON.stringify({portals:[{id:'review-lift',kind:'elevator',from:{floor:'ground',x:1,z:1},to:{floor:'rooftop',x:1,z:1}}],blocked:[],route:{from:{floor:'ground',x:1,z:1},to:{floor:'rooftop',x:1,z:1}}},null,2);}),
  portalText,btn('Validate vertical portal review',reviewLevel),levelStatus);
 const presetChoice=facetSelect('Furnishing preset','Select preset',ARCHITECTURE_PRESETS);presetChoice.options[0].remove();
 const presetBudget=make('input');presetBudget.type='number';presetBudget.min='0';presetBudget.max='1000000';presetBudget.step='1';presetBudget.value='2000';presetBudget.setAttribute('aria-label','Furnishing preset budget');
 const presetStatus=make('p');presetStatus.setAttribute('role','status');
 architecture.append(make('p','Preview existing-model furnishing presets. No objects are removed, and if every addition cannot be placed safely the entire preset is refused.'),
  presetChoice,presetBudget,btn('Validate and stage furnishing preset',()=>{
   const result=reviewFurnishingPreset(save,draft,{options,id:presetChoice.value,budget:Number(presetBudget.value)});
   if(!result.ok){presetStatus.textContent=result.reason;return;}
   stage(result.room);presetStatus.textContent='Preset validated: '+result.added.length+' additions · '+money(result.quote.additionalCost)+' additional cost · Apply remains required.';
  }),presetStatus);
 // Opt-in only for the disposable Game Studio host. The live game does not
 // supply this factory; it cannot expose the prompt staging surface there.
 const familyAiReview=family&&typeof familyFurnishContext==='function'?make('section'):null;
 if(familyAiReview){
  familyAiReview.setAttribute('aria-label','TGG AI whole-house furnishings');
  const summary=make('p','Local TGG plan: keep existing fixtures, clear walking routes, preview useful catalog pieces. No charges before Apply.');
  summary.setAttribute('role','status');
  const rows=make('ul');
  const previewAll=btn('Preview whole-house furnishing plan',()=>{
   const quote=changeRoom(save,draft,options);
   if(!quote.ok){summary.textContent=quote.reason;return;}
   const context=familyFurnishContext();
   const result=proposeFamilyFurnishing({...context,room:draft,cash:Math.max(0,save.profile.cash-quote.cost),
     validateDraft:next=>validateRoom(next,options)});
   rows.replaceChildren();
   if(!result.ok||result.nativeValidationRequired){summary.textContent=result.reason||'Native plan validation required.';return;}
   for(const r of result.report)rows.append(make('li',r.room.replaceAll('-',' ')+': '+(r.state==='proposed'?r.label+' · '+money(r.price):r.reason)));
   const checked=validateRoom(result.room,options);
   const finalQuote=checked.ok?changeRoom(save,checked.room,options):checked;
   if(!checked.ok||!finalQuote.ok){summary.textContent=finalQuote.reason||'Plan failed the native Apply quote.';return;}
   stage(checked.room);
   summary.textContent=result.additions.length+' proposed pieces · '+money(result.quotedCost)+' quote only · '+result.route.baselineClear+' measured clear samples retained · Apply required.';
  });
  familyAiReview.append(make('h3','TGG AI · furnish the whole house'),summary,previewAll,rows);
 }
 const promptReview=typeof mountDisposablePromptReview==='function'&&unit===FAMILY_BUILD_UNIT?mountDisposablePromptReview({
  getContext:()=>{const quote=changeRoom(save,draft,options);return {room:draft,colliders,availableCash:quote.ok?save.profile.cash-quote.cost:0,valid:quote.ok,reason:quote.reason};},
  previewRoom:(room,zoneId)=>onDisposablePromptPreview?.(room,zoneId),
  stageRoom:(candidate,expectedDraft)=>{if(JSON.stringify(draft)!==expectedDraft)return {ok:false,reason:'Editor draft changed; compile again.'};
   const checked=validateRoom(candidate,options);if(!checked.ok)return checked;
   const quote=changeRoom(save,checked.room,options);if(!quote.ok)return quote;
   stage(checked.room);return {ok:true};}
 }):null;
 const unifiedReview=mountUnifiedReview(()=>({room:draft,options,save,needs,zoneId:archZone.value,edges:floorSketches.get('ground')||[],propertyId:storefrontIdFromUnit(unit)}));
 const tabs=['All',...TGG_CATALOG_SECTIONS];
 // Preserve named legacy controls for existing layouts and verified tests.
 for(const label of [...tabs,'Electronics & Studio 808','Walls & Floors']){
  const tab=btn(label,()=>{
   activeGroup=label==='All'||label==='Walls & Floors'?null:label;
   page=0;category.value='';
   const finishing=!yard&&(label==='Walls & Floors'||label==='Walls/Floors/Doors/Windows');
   finishPanel.hidden=!finishing;catalogPanel.hidden=false;
   for(const b of groupBar.children)b.setAttribute('aria-pressed',String(b===tab));
   renderCatalog();
   (finishing?finishPanel:catalogPanel).scrollIntoView({block:'nearest'});
  });
  tab.setAttribute('aria-pressed',String(label==='All'));groupBar.append(tab);
 }
 const roomPick=make('select');roomPick.setAttribute('aria-label','Furnishing room');
 for(const entry of zones){const o=make('option',entry.label||entry.id);o.value=entry.id;roomPick.append(o);}
 roomPick.addEventListener('change',()=>{
  activeZone=zones.find(item=>item.id===roomPick.value)||zones[0];
  x=Math.round((activeZone.minX+activeZone.maxX)*2)/4;z=Math.round((activeZone.minZ+activeZone.maxZ)*2)/4;
  onCamera?.({x,z});render();
 });
 function gridBounds(){
  const fit=(lo,hi,n)=>{
   const start=Math.max(lo,Math.min(hi-(gridLimit-1)/4,Math.round((n-(gridLimit-1)/8)*4)/4));
   return [start,Math.min(hi,start+(gridLimit-1)/4)];
  };
  const [minX,maxX]=fit(activeZone.minX,activeZone.maxX,x);
  const [minZ,maxZ]=fit(activeZone.minZ,activeZone.maxZ,z);
  return {minX,maxX,minZ,maxZ};
 }
 function viewPoint(event){
  const p=projectBuildFloor?.(event.clientX,event.clientY);if(!p)return null;
  const precision=snap&&!event.altKey?4:1000;
  return {x:Math.round(p.x*precision)/precision,z:Math.round(p.z*precision)/precision};
 }
 function dropPoint(event){
  const gridHit=gridPoint(event);if(gridHit)return gridHit;
  const r=previewSurface.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)return null;
  return viewPoint(event);
 }
 function setPointerTarget(point){
  x=point.x;z=point.z;
  const at=zones.find(q=>x>=q.minX&&x<=q.maxX&&z>=q.minZ&&z<=q.maxZ);
  if(at&&at!==activeZone){activeZone=at;roomPick.value=at.id;}
 }
 function applyHover(clientX,clientY,altKey,fromCatalog){
  if(disposed||!dialog.open||!showCandidate)return;
  const sample={clientX,clientY,altKey};
  const p=fromCatalog?dropPoint(sample):viewPoint(sample);
  if(!p||(p.x===x&&p.z===z))return;
  x=p.x;z=p.z;
  renderHover();
 }
 function placeFromView(event){
  hoverQueue.clear();
  const p=viewPoint(event);if(!p)return;
  if(!showCandidate){
   const target=draft.items.find(item=>contains(footprint(item),p.x,p.z));
   if(target){editItem(target);return;}
  }
  showCandidate=true;setPointerTarget(p);
  if(!placeDraft())render();
 }
 previewSurface.addEventListener('pointerdown',event=>{
  suppressClickUntil=0;
  if(!showCandidate||event.pointerType!=='touch'||!event.isPrimary)return;
  touchDrag={id:event.pointerId,startX:event.clientX,startY:event.clientY,moved:false};
  previewSurface.setPointerCapture?.(event.pointerId);
 });
 previewSurface.addEventListener('pointermove',event=>{
  if(!showCandidate)return;
  if(event.pointerType==='touch'){
   if(touchDrag?.id!==event.pointerId)return;
   touchDrag.moved||=Math.hypot(event.clientX-touchDrag.startX,event.clientY-touchDrag.startY)>=6;
   if(!touchDrag.moved)return;
  }
  hoverQueue.push(event.clientX,event.clientY,event.altKey,false);
 });
 previewSurface.addEventListener('pointerup',event=>{
  if(touchDrag?.id!==event.pointerId)return;
  const moved=touchDrag.moved;
  touchDrag=null;
  if(!moved)return;
  suppressClickUntil=performance.now()+400;
  const rect=previewSurface.getBoundingClientRect();
  if(event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom)placeFromView(event);
  else hoverQueue.clear();
 });
 for(const type of ['pointercancel','lostpointercapture'])previewSurface.addEventListener(type,event=>{
  if(touchDrag?.id===event.pointerId){touchDrag=null;hoverQueue.clear();}
 });
 previewSurface.addEventListener('pointerleave',event=>{
  if(event.pointerType==='mouse')hoverQueue.clear();
 });
 previewSurface.addEventListener('click',event=>{
  if(suppressClickUntil>performance.now()){suppressClickUntil=0;return;}
  placeFromView(event);
 });
 grid.addEventListener('click',event=>{
  if(snap&&!event.altKey||event.detail===0)return;
  const p=gridPoint(event);if(p){event.stopPropagation();event.preventDefault();x=p.x;z=p.z;showCandidate=true;render();}
 },{capture:true});
 // Picking an item rebuilds its row and may leave focus on the document
 // (especially after touch). Keep shortcuts modal-scoped even in that case.
 function handleBuildKey(event){
  if(!dialog.open||event.repeat||event.isComposing)return;
  if(event.target?.closest?.('input:not([type=range]),textarea,select,[contenteditable="true"]'))return;
  const key=event.key.toLowerCase(),primary=event.ctrlKey||event.metaKey;
  const consume=()=>{event.preventDefault();event.stopPropagation();};
  if(key==='b'&&!primary&&!event.altKey){consume();requestClose();return;}
  if(fixtureMode){if(primary&&['z','y'].includes(key)){consume();fixtureUndo?.click();}return;}
  if(key==='g'&&!primary&&!event.altKey){consume();setFloorPlan(collapsed||!showFloorPlan);return;}
  if(key==='r'&&!primary&&!event.altKey){consume();rotation=(rotation+90)%360;showCandidate=true;render();return;}
  if(key==='delete'&&!primary&&!event.altKey){
   consume();
   if(selected)stage({...draft,items:draft.items.filter(i=>i.id!==selected)});
   else report('Select a staged item before removing it.');
   return;
  }
  if(primary&&(key==='z'||key==='y')){
   consume();
   if(key==='y'||event.shiftKey)redo.click();else undo.click();
  }else if(key==='e'&&!event.altKey&&!primary){consume();eyedropper.click();}
 }
 function contains(box,gx,gz){return box&&gx>=box.minX&&gx<=box.maxX&&gz>=box.minZ&&gz<=box.maxZ;}
 function setGrid(){
  grid.replaceChildren();gridButtons.length=0;
  grid.dataset.enlarged=String(gridLimit>7);
  gridWindow=gridBounds();
  const {minX,maxX,minZ,maxZ}=gridWindow;
  grid.style.gridTemplateColumns='repeat('+(Math.round((maxX-minX)*4)+1)+',1fr)';
  // A draft change, not a pointer sample, recalculates existing silhouettes.
  const footprints=draft.items.filter(i=>i.id!==selected).map(footprint);
  for(let row=0;row<=Math.round((maxZ-minZ)*4);row++)for(let col=0;col<=Math.round((maxX-minX)*4);col++){
   const gx=minX+col/4,gz=minZ+row/4;
   const b=btn('·',()=>{x=gx;z=gz;showCandidate=true;render();});
   b.setAttribute('aria-label','Grid '+gx+', '+gz);
   Object.assign(b.style,{margin:'0',minHeight:gridLimit>7?'23px':'32px',padding:'0',color:'#fff',border:'1px solid #718098'});
   gridButtons.push({b,x:gx,z:gz,base:footprints.some(box=>contains(box,gx,gz))?'#365f59':'#293647',color:'',marked:null});
   grid.append(b);
  }
 }
 function presentHover(item,bounds,valid){
  const gx=item?.x??x,gz=item?.z??z,yaw=item?.rotation??rotation;
  const text=(snap?'Grid ':'Free ')+gx.toFixed(2)+', '+gz.toFixed(2)+' · '+yaw+'°';
  if(coords.textContent!==text)coords.textContent=text;
  onPreview?.(item?{item,valid:valid.ok,wide}:null);
  const activeColor=valid?.ok?'#287d6a':'#a64747';
  for(const cell of gridButtons){
   const color=contains(bounds,cell.x,cell.z)?activeColor:cell.base;
   if(color!==cell.color){cell.color=color;cell.b.style.background=color;}
   const marked=cell.x===gx&&cell.z===gz;
   if(marked!==cell.marked){
    cell.marked=marked;cell.b.textContent=marked?'●':'·';cell.b.setAttribute('aria-pressed',String(marked));
   }
  }
  report(valid?(valid.ok?catalogFurniture(item.catalogId).label+' fits here. Choose Place / move to stage it.':valid.reason):
   'Doorway clearance is enforced before placing or applying.');
 }
 function renderHover(){
  const p=proposed(),item=p.items.at(-1),bounds=footprint(item);
  const key=item.x+':'+item.z+':'+item.rotation;
  let validity=hoverResults.get(key);
  if(!validity){
   const checked=validateRoom(p,options);
   validity={ok:checked.ok,reason:checked.reason};
   // Cache only a small window of data, not a snapshot per tile or event.
   if(hoverResults.size===32)hoverResults.delete(hoverResults.keys().next().value);
   hoverResults.set(key,validity);
  }
  presentHover(item,bounds,validity);
 }
 function render(){
  hoverQueue.clear();hoverResults.clear();onLayout?.(draft);
  list.replaceChildren();
  for(const [key,ui] of Object.entries(finishSelects))ui.value=draft.finishes?.[key]||'original';
  if(showFloorPlan)setGrid();
  snapControl.textContent=snap?'Grid snapping: On':'Free-placement: On';
  snapControl.setAttribute('aria-pressed',String(snap));angle.value=String(rotation);
  undo.disabled=!history.canUndo;redo.disabled=!history.canRedo;eyedropper.disabled=!draft.items.length;
  renderSwatches();showMetadata();showInventory();showLotReview();if(paint.open)quotePaint();if(architecture.open&&!yard)showArch();unifiedReview.refresh();promptReview?.refresh();
  const p=showCandidate?proposed():null,item=p?.items.at(-1);
  const valid=p?validateRoom(p,options):null;
  presentHover(item,item?footprint(item):null,valid);
  for(const i of draft.items){
   const c=catalogFurniture(i.catalogId);
   const row=make('div');
   row.append(make('span',c.label+' · '+i.x+', '+i.z),
    btn('Move',()=>editItem(i)),
    btn('Select for sledgehammer',()=>editItem(i)),
    btn('Clone '+c.label,()=>editItem(i,true)),
    btn('Sell',()=>stage({...draft,items:draft.items.filter(v=>v.id!==i.id)})));
   list.append(row);
  }
  const actions=furnitureAdvertisements(valid?.ok?valid.room:draft,{colliders});
  const suggestion=suggestFurnitureAction(needs,actions,{planned:true});
  usePanel.replaceChildren(make('h3','Smart furniture'));
  if(!actions.length)usePanel.append(make('p','Place a seat or fridge to preview what it could do.'));
  for(const o of actions)usePanel.append(make('p',o.label+' · '+(o.action==='sit'?'Sit':'Grab snack')+
    (o.clear?' · Clear approach':' · Approach blocked')+(o.availableInLive?'':' · Planned interaction')));
  if(suggestion)usePanel.append(make('p','Best match for current needs: '+suggestion.option.label+' · '+suggestion.need+'. Preview only.'));
  const result=changeRoom(save,draft,options);
  const changed=hasChanges();
  if(!changed)leaveWarning.hidden=true;
  apply.disabled=!changed||!result.ok;
  apply.style.opacity=apply.disabled?'0.55':'1';
  balance.textContent=result.ok
   ? 'Cash '+money(save.profile.cash)+' · '+(changed?(result.cost<0?'Refund ':'Layout cost ')+money(Math.abs(result.cost))+' · After '+money(save.profile.cash-result.cost):'No pending purchase')
   : result.reason;
 }
 function hasChanges(){
  const comparable=room=>JSON.stringify({
   items:[...room.items].sort((a,b)=>a.id.localeCompare(b.id)),
   wall:room.finishes?.wall||'original',floor:room.finishes?.floor||'original',
  });
  return comparable(draft)!==comparable(original);
 }
 function stopPointerWork(){hoverQueue.clear();drag=null;touchDrag=null;}
 function setCollapsed(next){
  collapsed=next;stopPointerWork();dialog.dataset.collapsed=String(collapsed);shelf.hidden=collapsed;
  const label=collapsed?'Expand Build / Buy dock':'Collapse Build / Buy dock';
  collapse.setAttribute('aria-label',label);collapse.title=label;
  collapse.setAttribute('aria-expanded',String(!collapsed));
  floorToggle.setAttribute('aria-expanded',String(showFloorPlan&&!collapsed));
 }
 function setFloorPlan(next){
  showFloorPlan=next;stopPointerWork();floor.hidden=!next;
  floorToggle.setAttribute('aria-expanded',String(next));
  if(next){
   if(collapsed)setCollapsed(false);
   setGrid();if(showCandidate)renderHover();
   else presentHover(null,null,null);
   floor.scrollIntoView({block:'nearest'});
   planHeading.focus({preventScroll:true});
  }
 }

 function close(){stopPointerWork();if(fixtureMode)closeFamilyFixturePreview(fixtureEditor,()=>dialog.close());else dialog.close();}
 function requestClose(){
  stopPointerWork();
  if(fixtureMode){close();return;}
  if(!hasChanges()){close();return;}
  if(collapsed)setCollapsed(false);
  leaveWarning.hidden=false;
  leaveWarning.textContent='Your draft has changes. Apply to save and return to Live Mode, or choose Discard draft to leave without charging.';
  checkout.scrollIntoView({block:'nearest'});
  (apply.disabled?discard:apply).focus({preventScroll:true});
 }
 const apply=btn('Apply layout & return',()=>{
  const result=onApply(draft);
  if(result?.ok)close();else report(result?.reason||'Layout was not saved.');
 });
 apply.setAttribute('aria-label','Apply layout');
 Object.assign(apply.style,{background:'#a2dfbd',color:'#112419',borderColor:'#a2dfbd'});
 const starterPanel=make('section');starterPanel.setAttribute('aria-label','Starter furnishings');
 starterPanel.append(make('h3','Furnish a corner'));
 for(const choice of FIRST_FURNISHINGS){
  const preview=btn('Preview '+choice.label,()=>{
   const plan=previewFirstFurnishing(save,draft,colliders,choice.id);
   if(!plan.ok){draftNotice.textContent=plan.reason;return;}
   if(!plan.added.length){draftNotice.textContent=choice.label+' is already in your draft.';return;}
   stage(plan.room);
   draftNotice.textContent=choice.label+' staged · '+money(plan.cost)+' in additions. Apply to place it in 2B.';
   render();
  });
  preview.title=choice.detail;
  starterPanel.append(preview);
 }
 starterPanel.append(draftNotice);
 const discard=btn('Discard draft',close);
 checkout.append(balance,leaveWarning,discard);
 const toolbar=make('nav');toolbar.className='w-build-tool-bar';toolbar.setAttribute('aria-label','Build / Buy actions');
 const collapse=iconTool(btn('Collapse Build / Buy dock',()=>setCollapsed(!collapsed)),'shelf');
 collapse.setAttribute('aria-controls',sectionId);collapse.setAttribute('aria-expanded','true');
 const floorToggle=iconTool(btn('2D Floor Plan',()=>setFloorPlan(collapsed||!showFloorPlan)),'plan');
 floorToggle.setAttribute('aria-controls',floorId);floorToggle.setAttribute('aria-expanded','false');
 floorToggle.setAttribute('aria-keyshortcuts','G');
 const tools=make('div');tools.className='w-build-tool-scroll';
 tools.append(iconTool(btn('Rotate 90°',()=>{rotation=(rotation+90)%360;showCandidate=true;render();}),'rotate'),
  iconTool(undo,'undo'),iconTool(redo,'redo'),iconTool(eyedropper,'copy'),
  iconTool(btn('Sledgehammer (Delete)',()=>{if(selected)stage({...draft,items:draft.items.filter(i=>i.id!==selected)});else report('Select a staged item before removing it.');}),'delete'));
 toolbar.append(collapse,floorToggle,tools,iconTool(btn('Place / move',placeDraft),'place'),iconTool(apply,'save'));
 toolbar.lastChild.classList.add('w-build-tool-save');
 const finishes=make('div');finishes.className='w-build-finishes';
 finishes.append(swatches,status);
 const browse=btn('Browse prebuilt furniture',()=>{
  if(collapsed)setCollapsed(false);
  catalogHeading.focus({preventScroll:true});catalogPanel.scrollIntoView({block:'start',inline:'nearest'});
 });
 const gridExpand=btn('Enlarge floor grid (up to 13×13)',()=>{
  stopPointerWork();gridLimit=gridLimit===7?13:7;
  gridExpand.textContent=gridLimit===13?'Standard floor grid (up to 7×7)':'Enlarge floor grid (up to 13×13)';
  gridExpand.setAttribute('aria-pressed',String(gridLimit===13));render();
 });
 gridExpand.setAttribute('aria-pressed','false');
 floor.append(planHeading,planHint,coords,gridExpand,grid,snapControl,angle);
 shelf.append(...(familyAiReview?[familyAiReview]:[]),groupBar,catalogPanel,finishes,checkout,inspector,inventory,lotReview,...(promptReview?[promptReview.panel]:[]),architecture,unifiedReview.panel,finishPanel,cameraBar,note,browse,
  ...(zones.length>1?[roomPick]:[]),...(studio||storefront||family||yard?[]:[starterPanel]),
  floor,select,btn('New item',()=>{selected=null;showCandidate=true;provisionalId=null;snapCandidate();render();}),list,usePanel,
  ...(studio||storefront||family||yard?[]:[make('h3','TGG Room Designer · offline'),
  make('p','Describe additions to your current draft. Supported: chair, stool, sofa, table, recording workspace, lounge or minimal room. No purchases until Apply.'),
  description,btn('Generate layout preview',()=>{
    const quote=changeRoom(save,draft,options);
    if(!quote.ok){designStatus.textContent=quote.reason;return;}
    const result=designRoom(description.value,{room:draft,colliders,cash:Math.max(0,save.profile.cash-quote.cost)});
    if(!result.ok){designStatus.textContent=result.reason;return;}
    const finalQuote=changeRoom(save,result.room,options);
    if(!finalQuote.ok){designStatus.textContent=finalQuote.reason;return;}
    stage(result.room);
    designStatus.textContent=result.label+' · '+result.added.length+' additions · '+money(result.cost)+' additional catalog cost. Review and Apply to commit.';
  }),designStatus]),
  json,btn('Export blueprint',()=>{json.value=JSON.stringify(draft,null,2);}),
  btn('Load blueprint',()=>{const r=validateRoom(json.value,options);if(!r.ok){report(r.reason);return;}stage(r.room);}),
  );
 let fixturePanel=null,fixtureUndo=null;
 if(family&&fixtureEditor){
   fixturePanel=make('section');fixturePanel.className='w-build-fixture-panel';fixturePanel.hidden=true;
   fixturePanel.setAttribute('aria-label','Authored fixture design');
   const status=make('p','Choose authored mirror, coffee-table or sectional placement. Apply saves only this career’s design.');
   status.setAttribute('role','status');
   let current={...fixtureEditor.plan},prior={...current};
   const height=make('select');height.setAttribute('aria-label','Sister bedroom mirror height');
   for(const [key,label] of [['lower','Lower (1.45 m)'],['original','Original (1.60 m)'],['higher','Higher (1.75 m)']]){
     const option=make('option',label);option.value=key;height.append(option);
   }
   height.value=current.mirror;
   const table=make('select');table.setAttribute('aria-label','Living room coffee table layout');
   for(const [key,label] of [['west','West corner (clear walkway)'],['south','South wall (clear walkway)']]){
     const option=make('option',label);option.value=key;table.append(option);
   }
   table.value=current.coffeeTable||'west';
   const sectional=make('select');sectional.setAttribute('aria-label','Living room sectional layout');
   for(const [key,label] of [['original','Original couch placement'],['wall','Back against north wall (clear walkway)']]){
     const option=make('option',label);option.value=key;sectional.append(option);
   }
   const sectionalDefault=fixtureEditor.sectionalDefault||'original';
   sectional.value=current.sectional||sectionalDefault;
   const width=make('select');width.setAttribute('aria-label','Living room size');
   for(const [key,label] of [['medium','Medium · 47.25 m²'],['wide','Wide · 52.5 m²']]){
     const option=make('option',label);option.value=key;width.append(option);
   }
   const widthDefault=fixtureEditor.livingPresetDefault||'wide';
   width.value=current.livingPreset||widthDefault;
   function showWidth(){onCamera?.({x:width.value==='wide'?-9.8:-9.1,z:5.25,fixtureAngle:Math.PI/4,fixtureZoom:1});onCamera?.('overhead');}
   function showSectional(){onCamera?.({...SECTIONAL_LAYOUTS[sectional.value],fixtureAngle:Math.PI/4,fixtureZoom:.75});onCamera?.('overhead');}
   function showTable(){onCamera?.({...COFFEE_LAYOUTS[table.value],fixtureZoom:.62});onCamera?.('overhead');}
   function syncFixtureFields(){height.value=current.mirror;table.value=current.coffeeTable||'west';sectional.value=current.sectional||sectionalDefault;width.value=current.livingPreset||widthDefault;}
   function preview(next){
     const result=fixtureEditor.preview(next);
     if(!result.ok){status.textContent=result.reason;syncFixtureFields();return;}
     prior=current;current={...result.plan};syncFixtureFields();
     status.textContent='Valid authored layout · mirror '+current.mirror+' · table '+(current.coffeeTable||'west')+' · couch '+(current.sectional||sectionalDefault)+' · room '+(current.livingPreset||widthDefault)+' · not saved yet.';
   }
   height.addEventListener('change',()=>preview({...current,mirror:height.value}));
   height.addEventListener('focus',()=>{onCamera?.({x:-2.55,z:-8.9,fixtureAngle:Math.PI/4,fixtureZoom:1});onCamera?.('free');});
   table.addEventListener('focus',showTable);
   table.addEventListener('change',()=>{preview(current.version>=3?{...current,coffeeTable:table.value}:{version:2,mirror:current.mirror,coffeeTable:table.value});showTable();});
   sectional.addEventListener('focus',showSectional);
   sectional.addEventListener('change',()=>{preview(current.version===4?{...current,sectional:sectional.value}:{version:3,mirror:current.mirror,coffeeTable:current.coffeeTable||'west',sectional:sectional.value});showSectional();});
   width.addEventListener('focus',showWidth);
   width.addEventListener('change',()=>{preview({version:4,mirror:current.mirror,coffeeTable:current.coffeeTable||'west',sectional:current.sectional||sectionalDefault,livingPreset:width.value});showWidth();});
   fixtureUndo=btn('Undo fixture edit',()=>preview(prior));
   const reset=btn('Reset original fixture',()=>preview(current.version===1?{version:1,mirror:'original'}:current.version===2?{version:2,mirror:'original',coffeeTable:'west'}:current.version===3?{version:3,mirror:'original',coffeeTable:'west',sectional:sectionalDefault}:{version:4,mirror:'original',coffeeTable:'west',sectional:sectionalDefault,livingPreset:'wide'}));
   const saveFixture=btn('Apply fixture design & return',()=>{
     const result=fixtureEditor.commit(current);
     if(result?.ok)close();else {status.textContent=result?.reason||'Design was not saved.';current={...fixtureEditor.plan};syncFixtureFields();}
   });
   fixturePanel.append(make('h3','Sister bedroom · mirror'),status,height,make('h3','Living room · coffee table'),table,make('h3','Living room · sectional'),sectional,make('h3','Living room · physical size'),width,fixtureUndo,reset,saveFixture,btn('Discard fixture preview & return',close));
   const openFixture=btn('Edit authored fixture',()=>{
     if(fixtureMode){close();return;}
     if(hasChanges()){report('Apply or discard your furniture draft first.');return;}
     stopPointerWork();clearCandidate();onPreview?.(null);setCollapsed(false);
     fixtureMode=true;dialog.dataset.fixtureMode='true';fixturePanel.hidden=false;shelf.hidden=true;toolbar.hidden=true;
     apply.disabled=true;previewSurface.style.pointerEvents='none';
     for(const node of modeBar.querySelectorAll('.w-build-mode-export'))node.disabled=true;
     openFixture.textContent='Discard fixture preview & return';
     onCamera?.({x:-2.55,z:-8.9,fixtureAngle:Math.PI/4,fixtureZoom:1});onCamera?.('free');height.focus();
   });
   modeBar.append(openFixture);
 }
 dialog.append(previewSurface,modeBar,heading,toolbar,shelf,...(fixturePanel?[fixturePanel]:[]));
 select.addEventListener('change',()=>{selected=null;showCandidate=true;provisionalId=null;swatch='original';snapCandidate();render();});
 dialog.addEventListener('cancel',event=>{if(fixtureMode){event.preventDefault();close();return;}if(hasChanges()){event.preventDefault();requestClose();}});
 dialog.addEventListener('close',()=>{disposed=true;promptReview?.dispose();unifiedReview.dispose();assetHydrator.dispose();stopPointerWork();window.removeEventListener('keydown',handleBuildKey,true);if(searchFrame!==null)cancelAnimationFrame(searchFrame);onPreview?.(null);dialog.remove();onClose?.();},{once:true});
 document.body.append(dialog);render();renderCatalog();dialog.showModal();window.addEventListener('keydown',handleBuildKey,true);
 // Frame the actual first furnishing area, not the midpoint of the whole lot.
 // Every room-picker change can subsequently pan or set a different center.
 onCamera?.({x:(activeZone.minX+activeZone.maxX)/2,z:(activeZone.minZ+activeZone.maxZ)/2});
 return {close:()=>{stopPointerWork();if(dialog.open)close();else dialog.remove();}};
}
