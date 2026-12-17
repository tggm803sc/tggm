import { furnitureAdvertisements, suggestFurnitureAction } from '../life/furniture-advertisements.js';
import { readNeeds } from '../life/needs.js';
import { BUILD_SWATCHES, PRO_ROOM_FORMAT, buildZone, FURNITURE_CATALOG, footprint, readRoom, changeRoom, validateRoom } from '../life/furniture-room.js';

import { buildBuyHistory } from './build-buy-history.js';
import { storefrontDefinition, storefrontIdFromUnit } from '../storefront-empire.js';
import { estateZoneForUnit } from '../hollywood-estate.js';
import { createFurnitureIcon } from './furniture-catalog-icon.js';
import { designRoom, FIRST_FURNISHINGS, previewFirstFurnishing } from '../life/room-designer.js';
import { BUILD_KITS, BUILD_THEMES, BUILD_CATEGORIES, filterBuildItems } from '../life/build-kits.js';

const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
const money=n=>'$'+Number(n).toLocaleString('en-US');

/** Find a valid preview without staging a purchase or moving an existing item. */
export function nearestPreviewTile(room,item,colliders){
 const other=room.items.filter(i=>i.id!==item.id);
 const zone=buildZone(room.unit);
 let best=null,distance=Infinity;
 for(let row=0;row<=(zone.maxZ-zone.minZ)*4;row++)for(let col=0;col<=(zone.maxX-zone.minX)*4;col++){
  const x=zone.minX+col/4,z=zone.minZ+row/4;
  const d=(x-item.x)**2+(z-item.z)**2;
  if(d>=distance)continue;
  if(!validateRoom({...room,items:[...other,{...item,x,z}]},{colliders}).ok)continue;
  best={x,z};distance=d;
  if(d===0)return best;
 }
 return best;
}

/** Small touch-friendly floor-plan editor. Draft changes never change cash or
 * the world; Apply calls the existing career save owner once. */
export function openFurnitureBuild({save,colliders,onApply,onClose,onPreview,unit='2b',player}){
 const original=readRoom(save,unit),zone=buildZone(unit),studio=unit==='808';
 const storefront=storefrontDefinition(storefrontIdFromUnit(unit));
 const estate=estateZoneForUnit(unit);
 const roomName=estate?.label || storefront?.name || (studio?'Studio 808':'Apartment 2B');
 const cols=(zone.maxX-zone.minX)*4+1, rows=(zone.maxZ-zone.minZ)*4+1;
 const options={colliders,unit,player};
 let draft={...original,format:PRO_ROOM_FORMAT}, serial=0, selected=null, showCandidate=false;
 let x=estate?.anchor[0] ?? (storefront?3.25:studio?5:12.25),
     z=estate?.anchor[1] ?? (storefront?-1:studio?-3.5:7),rotation=180,swatch='original',snap=true;
 const history=buildBuyHistory(draft);
 function clearCandidate(){selected=null;showCandidate=false;}
 function stage(next){draft=history.stage({...next,format:PRO_ROOM_FORMAT});clearCandidate();render();}
 const dialog=make('dialog');
 dialog.setAttribute('aria-label',roomName+' Build and Buy');
 Object.assign(dialog.style,{width:'min(92vw,560px)',maxHeight:'88dvh',overflow:'auto',background:'#141d29',color:'#f2f4f7',border:'1px solid #65748b',borderRadius:'14px',padding:'16px',zIndex:'150'});
 const wide=!!onPreview&&typeof window!=='undefined'&&window.matchMedia?.('(min-width: 960px)').matches;
 if(wide)Object.assign(dialog.style,{margin:'auto auto auto 2vw',width:'min(41vw,560px)'});
 const heading=make('h2',roomName+' · Build / Buy Pro');
 const note=make('p','Choose a prebuilt item or a furnished corner. Nothing is charged until you apply your layout.');
 const status=make('p');status.setAttribute('role','status');
 const draftNotice=make('p');draftNotice.setAttribute('role','status');
 const checkout=make('div');checkout.setAttribute('aria-label','Layout checkout');
 Object.assign(checkout.style,{position:'sticky',top:'-16px',zIndex:'2',background:'#141d29',padding:'8px 0',borderBottom:'1px solid #65748b'});
 const balance=make('p');balance.style.margin='0';balance.setAttribute('role','status');
 const select=make('select');select.setAttribute('aria-label','Furniture catalog');
 for(const c of FURNITURE_CATALOG){const option=make('option',c.label+' · '+money(c.price));option.value=c.id;select.append(option);}
 const catalogPanel=make('section');catalogPanel.setAttribute('aria-label','Expandable furniture catalog');
 const catalogHeading=make('h3','Furniture catalog');catalogHeading.tabIndex=-1;
 const search=make('input');search.type='search';search.placeholder='Search furniture';search.setAttribute('aria-label','Search furniture');
 const category=make('select');category.setAttribute('aria-label','Furniture category');
 const theme=make('select');theme.setAttribute('aria-label','Furniture collection');
 for(const [value,label] of [['','All categories'],...BUILD_CATEGORIES.map(c=>[c,c])]){const o=make('option',label);o.value=value;category.append(o);}
 for(const [value,label] of [['','All collections'],...BUILD_THEMES.map(c=>[c.id,c.label])]){const o=make('option',label);o.value=value;theme.append(o);}
 const tiles=make('div');Object.assign(tiles.style,{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(110px,1fr))',gap:'6px'});
 const catalogCount=make('p');catalogCount.setAttribute('role','status');
 let page=0,expanded=false,drag=null;
 const grid=make('div');Object.assign(grid.style,{position:'relative',display:'grid',gridTemplateColumns:'repeat('+cols+',1fr)',gap:'3px',margin:'12px 0'});
 const coords=make('p');
 const planHeading=make('h3',roomName+' floor plan');planHeading.tabIndex=-1;
 const planHint=make('p','Pick an item and choose a spot. Use Alt or toggle Free-placement for a precise position. Green is clear; red means placement is blocked.');
 const catalogHint=make('p','Pick an item to jump to the floor plan, or drag it onto a visible square.');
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
 function report(s){status.textContent=s;}
 function placeDraft(){
  const next=proposed(),r=validateRoom(next,options);
  if(!r.ok){report(r.reason);return false;}
  stage(r.room);return true;
 }
 function gridPoint(event){
  const r=grid.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)return null;
  if(!r.width||!r.height)return null;
  const u=(event.clientX-r.left)/r.width,v=(event.clientY-r.top)/r.height;
  if(!snap||event.altKey)return {
   x:Math.round((zone.minX+u*(zone.maxX-zone.minX))*1000)/1000,
   z:Math.round((zone.minZ+v*(zone.maxZ-zone.minZ))*1000)/1000,
  };
  const col=Math.min(cols-1,Math.max(0,Math.floor(u*cols)));
  const row=Math.min(rows-1,Math.max(0,Math.floor(v*rows)));
  return {x:zone.minX+col/4,z:zone.minZ+row/4};
 }
 function chooseCatalogItem(item,{jump=false}={}){
  if(!FURNITURE_CATALOG.some(c=>c.id===item.id))return;
  selected=null;showCandidate=true;swatch='original';select.value=item.id;snapCandidate();render();
  if(jump){
   planHeading.focus({preventScroll:true});
   planHeading.scrollIntoView({block:'nearest',inline:'nearest'});
  }
 }
 function renderCatalog(){
  const results=filterBuildItems(FURNITURE_CATALOG,{query:search.value,category:category.value,theme:theme.value});
  const size=expanded?24:8,pages=Math.max(1,Math.ceil(results.length/size));
  page=Math.max(0,Math.min(page,pages-1));tiles.replaceChildren();
  catalogCount.textContent=BUILD_KITS.length+' starter kits · '+results.length+' matching items · page '+(page+1)+' / '+pages;
  for(const item of results.slice(page*size,(page+1)*size)){
   const tile=make('div');Object.assign(tile.style,{border:'1px solid #607086',borderRadius:'8px',padding:'6px',minWidth:'0'});
   const choose=btn(item.label+' · '+money(item.price),()=>chooseCatalogItem(item,{jump:true}));
   const caption=make('span',choose.textContent);
   const icon=createFurnitureIcon(document,item);
   if(icon){
    Object.assign(icon.style,{display:'block',width:'100%',height:'53px',marginBottom:'3px'});
    choose.replaceChildren(icon,caption);
   }
   choose.dataset.catalogId=item.id;
   Object.assign(choose.style,{width:'100%',margin:'2px 0',overflowWrap:'anywhere',background:'#1d2939'});
   const handle=btn('Drag to grid',()=>chooseCatalogItem(item,{jump:true}));
   handle.style.touchAction='none';handle.style.margin='0';handle.style.width='100%';
   handle.setAttribute('aria-label','Drag '+item.label+' to grid');
   handle.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    event.preventDefault();chooseCatalogItem(item);
    drag={pointerId:event.pointerId,x:event.clientX,y:event.clientY};handle.setPointerCapture(event.pointerId);
   });
   handle.addEventListener('pointermove',event=>{
    if(drag?.pointerId!==event.pointerId)return;
    const p=gridPoint(event);if(p&&(p.x!==x||p.z!==z)){x=p.x;z=p.z;render();}
   });
   handle.addEventListener('pointerup',event=>{
    if(drag?.pointerId!==event.pointerId)return;
    const {x:startX,y:startY}=drag;drag=null;
    if(Math.hypot(event.clientX-startX,event.clientY-startY)<6){chooseCatalogItem(item,{jump:true});return;}
    const p=gridPoint(event);
    if(p){x=p.x;z=p.z;placeDraft();}else report('Drop on the floor grid to place a draft item.');
   });
   handle.addEventListener('pointercancel',()=>{drag=null;});
   handle.addEventListener('lostpointercapture',()=>{drag=null;});
   tile.append(choose,handle);tiles.append(tile);
  }
 }
 for(const input of [search,category,theme])input.addEventListener(input===search?'input':'change',()=>{page=0;renderCatalog();});
 const expand=btn('Expand catalog',()=>{expanded=!expanded;expand.textContent=expanded?'Collapse catalog':'Expand catalog';dialog.style.width=wide?'min(41vw,560px)':expanded?'min(96vw,920px)':'min(92vw,560px)';page=0;renderCatalog();});
 catalogPanel.append(catalogHeading,catalogHint,search,category,theme,expand,catalogCount,tiles,
  btn('Previous items',()=>{page--;renderCatalog();}),btn('Next items',()=>{page++;renderCatalog();}));
 function candidate(){
  let id=selected;
  if(!id){do{id='furniture-'+Date.now().toString(36)+'-'+(++serial);}while(draft.items.some(i=>i.id===id));}
  return {id,catalogId:select.value,x,z,rotation,...(swatch==='original'?{}:{swatch})};
 }
 function proposed(){const item=candidate();return {...draft,items:[...draft.items.filter(i=>i.id!==item.id),item]};}
 function snapCandidate(){
  if(!snap)return;
  const tile=nearestPreviewTile(draft,candidate(),colliders);
  if(tile){x=tile.x;z=tile.z;}
 }
 function editItem(i,clone=false){
  selected=clone?null:i.id;
  showCandidate=true;select.value=i.catalogId;swatch=i.swatch||'original';rotation=i.rotation;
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
 const swatches=make('div');swatches.setAttribute('aria-label','Furniture finish swatches');
 const swatchButtons=BUILD_SWATCHES.map(finish=>{
  const b=btn(finish.label,()=>{swatch=finish.id;showCandidate=true;render();});
  if(finish.color)b.style.borderBottom='5px solid '+finish.color;swatches.append(b);return b;
 });
 grid.addEventListener('click',event=>{
  if(snap&&!event.altKey||event.detail===0)return;
  const p=gridPoint(event);if(p){event.stopPropagation();event.preventDefault();x=p.x;z=p.z;showCandidate=true;render();}
 },{capture:true});
 dialog.addEventListener('keydown',event=>{
  if(event.target.matches('input:not([type=range]),textarea,select')||event.repeat)return;
  const key=event.key.toLowerCase();
  if((event.ctrlKey||event.metaKey)&&(key==='z'||key==='y')){
   event.preventDefault();
   if(key==='y'||event.shiftKey)redo.click();else undo.click();
  }else if(key==='e'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();eyedropper.click();}
 });
 function render(){
  grid.replaceChildren();list.replaceChildren();
  snapControl.textContent=snap?'Grid snapping: On':'Free-placement: On';
  snapControl.setAttribute('aria-pressed',String(snap));angle.value=String(rotation);
  undo.disabled=!history.canUndo;redo.disabled=!history.canRedo;eyedropper.disabled=!draft.items.length;
  swatchButtons.forEach((b,n)=>b.setAttribute('aria-pressed',String(BUILD_SWATCHES[n].id===swatch)));
  coords.textContent=(snap?'Grid ':'Free ')+x.toFixed(2)+', '+z.toFixed(2)+' · '+rotation+'°';
  const p=showCandidate?proposed():null,preview=p?footprint(p.items.at(-1)):null;
  const valid=p?validateRoom(p,options):null;
  onPreview?.(p?{item:p.items.at(-1),valid:valid.ok,wide}:null);
  for(let row=0;row<=(zone.maxZ-zone.minZ)*4;row++)for(let col=0;col<=(zone.maxX-zone.minX)*4;col++){
   const gx=zone.minX+col/4,gz=zone.minZ+row/4;
   const hit=b=>b&&gx>=b.minX&&gx<=b.maxX&&gz>=b.minZ&&gz<=b.maxZ;
   const occupied=draft.items.some(i=>i.id!==selected&&hit(footprint(i)));
   const b=btn(gx===x&&gz===z?'●':'·',()=>{x=gx;z=gz;showCandidate=true;render();});
   b.setAttribute('aria-label','Grid '+gx+', '+gz);
   b.setAttribute('aria-pressed',String(gx===x&&gz===z));
   Object.assign(b.style,{margin:'0',minHeight:'32px',padding:'0',background:hit(preview)?(valid.ok?'#287d6a':'#a64747'):occupied?'#365f59':'#293647',color:'#fff',border:'1px solid #718098'});
   grid.append(b);
  }
  for(const i of draft.items){
   const c=FURNITURE_CATALOG.find(v=>v.id===i.catalogId);
   const row=make('div');
   row.append(make('span',c.label+' · '+i.x+', '+i.z),
    btn('Move',()=>editItem(i)),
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
  const changed=JSON.stringify([...draft.items].sort((a,b)=>a.id.localeCompare(b.id))) !==
   JSON.stringify([...original.items].sort((a,b)=>a.id.localeCompare(b.id)));
  apply.disabled=!changed||!result.ok;
  apply.style.opacity=apply.disabled?'0.55':'1';
  balance.textContent=result.ok
   ? 'Cash '+money(save.profile.cash)+' · '+(changed?(result.cost<0?'Refund ':'Layout cost ')+money(Math.abs(result.cost))+' · After '+money(save.profile.cash-result.cost):'No pending purchase')
   : result.reason;
  report(valid?(valid.ok?FURNITURE_CATALOG.find(c=>c.id===select.value).label+' fits here. Choose Place / move to stage it.':valid.reason):'Doorway clearance is enforced before placing or applying.');
 }
 function close(){dialog.close();}
 const apply=btn('Apply layout',()=>{
  const result=onApply(draft);
  if(result?.ok)close();else report(result?.reason||'Layout was not saved.');
 });
 Object.assign(apply.style,{background:'#a2dfbd',color:'#112419',borderColor:'#a2dfbd'});
 const starterPanel=make('section');starterPanel.setAttribute('aria-label','Starter furnishings');
 starterPanel.append(make('h3','Furnish a corner'));
 for(const choice of FIRST_FURNISHINGS){
  const preview=btn('Preview '+choice.label,()=>{
   const plan=previewFirstFurnishing(save,draft,colliders,choice.id);
   if(!plan.ok){draftNotice.textContent=plan.reason;return;}
   if(!plan.added.length){draftNotice.textContent=choice.label+' is already in your draft.';return;}
   stage(plan.room);
   draftNotice.textContent=choice.label+' staged · '+money(plan.cost)+' in additions. Apply to place it in '+roomName+'.';
   render();
  });
  preview.title=choice.detail;
  starterPanel.append(preview);
 }
 starterPanel.append(draftNotice);
 checkout.append(balance,apply,btn('Cancel',close));
 const browse=btn('Browse prebuilt furniture',()=>{
  catalogHeading.focus({preventScroll:true});catalogHeading.scrollIntoView({block:'start',inline:'nearest'});
 });
 dialog.append(heading,checkout,note,browse,...(studio||storefront||estate?[]:[starterPanel]),planHeading,planHint,select,coords,grid,snapControl,angle,swatches,undo,redo,eyedropper,
  btn('Rotate 90°',()=>{rotation=(rotation+90)%360;showCandidate=true;render();}),
  btn('Place / move',placeDraft),
  btn('New item',()=>{selected=null;showCandidate=true;snapCandidate();render();}),catalogPanel,list,usePanel,
  ...(studio||storefront||estate?[]:[make('h3','TGG Room Designer · offline'),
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
  status);
 select.addEventListener('change',()=>{selected=null;showCandidate=true;swatch='original';snapCandidate();render();});
 dialog.addEventListener('close',()=>{onPreview?.(null);dialog.remove();onClose?.();},{once:true});
 document.body.append(dialog);render();renderCatalog();dialog.showModal();
 return {close:()=>{if(dialog.open)dialog.close();else dialog.remove();}};
}
