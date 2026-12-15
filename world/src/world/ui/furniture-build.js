import { furnitureAdvertisements, suggestFurnitureAction } from '../life/furniture-advertisements.js';
import { readNeeds } from '../life/needs.js';
import { BUILD_ZONE, FURNITURE_CATALOG, footprint, readRoom, changeRoom, validateRoom } from '../life/furniture-room.js';

import { createFurnitureIcon } from './furniture-catalog-icon.js';
import { designRoom, FIRST_FURNISHINGS, previewFirstFurnishing } from '../life/room-designer.js';
import { BUILD_KITS, BUILD_THEMES, BUILD_CATEGORIES, filterBuildItems } from '../life/build-kits.js';

const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
const money=n=>'$'+Number(n).toLocaleString('en-US');

/** Isometric view of the same furnishing zone, with no second renderer or save path. */
export function renderBuildCutaway(svg,{items,ghost,valid,selected,colliders=[]}){
 const doc=svg.ownerDocument,ns='http://www.w3.org/2000/svg';
 const zone=BUILD_ZONE,baseX=zone.minX,baseZ=zone.minZ;
 const p=(x,z,y=0)=>[290+(x-baseX-z+baseZ)*126,144+(x-baseX+z-baseZ)*52-y*76];
 const poly=(id,vertices,fill,stroke='#141d29')=>{
  const e=doc.createElementNS(ns,'polygon');
  for(const [k,v] of Object.entries({'data-part':id,points:vertices.map(v=>p(...v).join(',')).join(' '),fill,stroke,'stroke-width':1,'stroke-linejoin':'round'}))e.setAttribute(k,v);
  svg.append(e);
 };
 const face=(b,y=0)=>[[b.minX,b.minZ,y],[b.maxX,b.minZ,y],[b.maxX,b.maxZ,y],[b.minX,b.maxZ,y]];
 const solid=(id,b,h,colors)=>{
  const q=face(b),t=face(b,h);
  poly(id,[q[1],q[2],t[2],t[1]],colors[0]);
  poly(id,[q[2],q[3],t[3],t[2]],colors[1]);
  poly(id,t,colors[2]);
 };
 svg.replaceChildren();
 const title=doc.createElementNS(ns,'title');title.textContent=ghost?(valid?'Fits here':'Blocked here')+' · '+(FURNITURE_CATALOG.find(x=>x.id===ghost.catalogId)?.label??'Furniture'):'Apartment 2B furnishing zone cutaway';svg.append(title);
 svg.setAttribute('aria-label',title.textContent);
 const far=face(zone),top=face(zone,.95);
 poly('rear-wall',[far[0],far[1],top[1],top[0]],'#445d70');
 poly('rear-wall',[far[0],far[3],top[3],top[0]],'#344d61');
 poly('floor',far,'#526b78','#aac1c8');
 for(let row=0;row<6;row++)for(let col=0;col<8;col++){
  const x=baseX+col/4,z=baseZ+row/4;
  poly('grid',face({minX:x,maxX:x+.25,minZ:z,maxZ:z+.25}),'none','#697f89');
 }
 for(const b of colliders){
  const clipped={minX:Math.max(zone.minX,b.minX),maxX:Math.min(zone.maxX,b.maxX),minZ:Math.max(zone.minZ,b.minZ),maxZ:Math.min(zone.maxZ,b.maxZ)};
  if(clipped.minX<clipped.maxX&&clipped.minZ<clipped.maxZ)poly('obstacle',face(clipped),'#623f46','#cc92a0');
 }
 const drawn=items.filter(i=>i.id!==selected).map(item=>({item,preview:false}));
 if(ghost)drawn.push({item:ghost,preview:true});
 drawn.sort((a,b)=>a.item.x+a.item.z-b.item.x-b.item.z);
 for(const {item,preview} of drawn){
  const b=footprint(item),c=FURNITURE_CATALOG.find(x=>x.id===item.catalogId);
  if(!b||!c)continue;
  const colors=preview?(valid?['#176852','#25876a','#8cf1bd']:['#7a2c32','#a54449','#ff9a9a']):['#3d515e','#526c7e',typeof c.color==='number'?'#'+c.color.toString(16).padStart(6,'0'):'#8aa5ad'];
  solid(preview?(valid?'valid-preview':'blocked-preview'):'staged-item',b,Math.min(1.65,c.h??.6),colors);
 }
}

/** Small touch-friendly floor-plan editor. Draft changes never change cash or
 * the world; Apply calls the existing career save owner once. */
export function openFurnitureBuild({save,colliders,onApply,onClose,onPreview}){
 const original=readRoom(save);
 let draft=original, serial=0, selected=null, showCandidate=false, x=12.25,z=7,rotation=180;
 const dialog=make('dialog');
 dialog.setAttribute('aria-label','Apartment 2B Build and Buy');
 Object.assign(dialog.style,{width:'min(92vw,560px)',maxHeight:'88dvh',overflow:'auto',background:'#141d29',color:'#f2f4f7',border:'1px solid #65748b',borderRadius:'14px',padding:'16px',zIndex:'150'});
 const heading=make('h2','Apartment 2B · Build / Buy');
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
 let page=0,expanded=false,drag=null,cutaway=false;
 const grid=make('div');Object.assign(grid.style,{position:'relative',display:'grid',gridTemplateColumns:'repeat(9,1fr)',gap:'3px',margin:'12px 0'});
 const diagram=make('details');
 diagram.append(make('summary','Placement diagram'));
 const cutawaySvg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 cutawaySvg.setAttribute('viewBox','55 0 535 355');
 cutawaySvg.setAttribute('role','img');
 Object.assign(cutawaySvg.style,{display:'block',width:'100%',background:'#1b2938',borderRadius:'10px'});
 diagram.append(cutawaySvg,make('p','2B furnishing zone · Green fits. Red is blocked.'));
 diagram.addEventListener('toggle',()=>{if(diagram.open&&!cutaway)render();});
 const coords=make('p');
 const planHeading=make('h3','2B floor plan');planHeading.tabIndex=-1;
 const planHint=make('p','Tap a furniture card, tap a square, then choose Place / move. You can also drag from the catalog onto a square.');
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
  const next=proposed(),r=validateRoom(next,{colliders});
  if(!r.ok){report(r.reason);return false;}
  draft=r.room;selected=null;showCandidate=false;render();return true;
 }
 function gridPoint(event){
  const r=grid.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)return null;
  const col=Math.min(8,Math.max(0,Math.floor((event.clientX-r.left)/r.width*9)));
  const row=Math.min(6,Math.max(0,Math.floor((event.clientY-r.top)/r.height*7)));
  return {x:BUILD_ZONE.minX+col/4,z:BUILD_ZONE.minZ+row/4};
 }
 function chooseCatalogItem(item,{jump=false}={}){
  if(!FURNITURE_CATALOG.some(c=>c.id===item.id))return;
  selected=null;showCandidate=true;select.value=item.id;render();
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
 const skin=make('style');
 skin.textContent="dialog[data-furniture-view='cutaway']::backdrop{background:rgba(11,17,25,.08)}";
 const resize=()=>{
  dialog.dataset.furnitureView=cutaway?'cutaway':'plan';
  diagram.hidden=cutaway;
  if(cutaway){
   const wide=window.matchMedia('(min-width: 920px)').matches;
   Object.assign(dialog.style,{width:wide?'min(38vw,560px)':'min(95vw,700px)', margin:wide?'0':'0 auto',
    position:'fixed',inset:wide?'1dvh 1vw auto auto':'auto 0 1dvh 0',maxHeight:wide?'94dvh':'46dvh'});
  }else Object.assign(dialog.style,{width:expanded?'min(96vw,920px)':'min(92vw,560px)',
    margin:'auto',position:'fixed',inset:'0',maxHeight:'88dvh'});
 };
 const toggle=btn('3D room preview',()=>{
  cutaway=!cutaway;toggle.textContent=cutaway?'Return to floor plan':'3D room preview';
  toggle.setAttribute('aria-pressed',String(cutaway));resize();render();
 });
 toggle.setAttribute('aria-pressed','false');
 toggle.hidden=typeof onPreview!=='function';
 const expand=btn('Expand catalog',()=>{expanded=!expanded;expand.textContent=expanded?'Collapse catalog':'Expand catalog';resize();page=0;renderCatalog();});
 catalogPanel.append(catalogHeading,catalogHint,search,category,theme,expand,catalogCount,tiles,
  btn('Previous items',()=>{page--;renderCatalog();}),btn('Next items',()=>{page++;renderCatalog();}));
 function candidate(){
  let id=selected;
  if(!id){do{id='furniture-'+Date.now().toString(36)+'-'+(++serial);}while(draft.items.some(i=>i.id===id));}
  return {id,catalogId:select.value,x,z,rotation};
 }
 function proposed(){const item=candidate();return {...draft,items:[...draft.items.filter(i=>i.id!==item.id),item]};}
 function render(){
  grid.replaceChildren();list.replaceChildren();
  coords.textContent='Grid '+x.toFixed(2)+', '+z.toFixed(2)+' · '+rotation+'°';
  const p=showCandidate?proposed():null,preview=p?footprint(p.items.at(-1)):null;
  const valid=p?validateRoom(p,{colliders}):null;
  if(diagram.open&&!cutaway)renderBuildCutaway(cutawaySvg,{items:draft.items,ghost:p?.items.at(-1),valid:valid?.ok===true,selected:showCandidate?selected:null,colliders});
  onPreview?.(cutaway?{room:draft,candidate:p?.items.at(-1)??null,valid:valid?.ok===true,selected:showCandidate?selected:null}:null);
  for(let row=0;row<=6;row++)for(let col=0;col<=8;col++){
   const gx=BUILD_ZONE.minX+col/4,gz=BUILD_ZONE.minZ+row/4;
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
    btn('Move',()=>{selected=i.id;showCandidate=true;select.value=i.catalogId;x=i.x;z=i.z;rotation=i.rotation;render();}),
    btn('Sell',()=>{draft={...draft,items:draft.items.filter(v=>v.id!==i.id)};selected=null;showCandidate=false;render();}));
   list.append(row);
  }
  const actions=furnitureAdvertisements(valid?.ok?valid.room:draft,{colliders});
  const suggestion=suggestFurnitureAction(needs,actions,{planned:true});
  usePanel.replaceChildren(make('h3','Smart furniture'));
  if(!actions.length)usePanel.append(make('p','Place a seat or fridge to preview what it could do.'));
  for(const o of actions)usePanel.append(make('p',o.label+' · '+(o.action==='sit'?'Sit':'Grab snack')+
    (o.clear?' · Clear approach':' · Approach blocked')+(o.availableInLive?'':' · Planned interaction')));
  if(suggestion)usePanel.append(make('p','Best match for current needs: '+suggestion.option.label+' · '+suggestion.need+'. Preview only.'));
  const result=changeRoom(save,draft,{colliders});
  const changed=JSON.stringify([...draft.items].sort((a,b)=>a.id.localeCompare(b.id))) !==
   JSON.stringify([...original.items].sort((a,b)=>a.id.localeCompare(b.id)));
  apply.disabled=!changed||!result.ok;
  apply.style.opacity=apply.disabled?'0.55':'1';
  balance.textContent=result.ok
   ? 'Cash '+money(save.profile.cash)+' · '+(changed?(result.cost<0?'Refund ':'Layout cost ')+money(Math.abs(result.cost))+' · After '+money(save.profile.cash-result.cost):'No pending purchase')
   : result.reason;
  report(valid?(valid.ok?FURNITURE_CATALOG.find(c=>c.id===select.value).label+' fits here. Choose Place / move to stage it.':valid.reason):'Green squares show furniture already in the draft.');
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
   draft=plan.room;selected=null;showCandidate=false;
   draftNotice.textContent=choice.label+' staged · '+money(plan.cost)+' in additions. Apply to place it in 2B.';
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
 dialog.append(skin,heading,checkout,note,toggle,browse,starterPanel,planHeading,planHint,diagram,select,coords,grid,
  btn('Rotate 90°',()=>{rotation=(rotation+90)%360;showCandidate=true;render();}),
  btn('Place / move',placeDraft),
  btn('New item',()=>{selected=null;showCandidate=true;render();}),catalogPanel,list,usePanel,
  make('h3','TGG Room Designer · offline'),
  make('p','Describe additions to your current draft. Supported: chair, stool, sofa, table, recording workspace, lounge or minimal room. No purchases until Apply.'),
  description,btn('Generate layout preview',()=>{
    const quote=changeRoom(save,draft,{colliders});
    if(!quote.ok){designStatus.textContent=quote.reason;return;}
    const result=designRoom(description.value,{room:draft,colliders,cash:Math.max(0,save.profile.cash-quote.cost)});
    if(!result.ok){designStatus.textContent=result.reason;return;}
    const finalQuote=changeRoom(save,result.room,{colliders});
    if(!finalQuote.ok){designStatus.textContent=finalQuote.reason;return;}
    draft=result.room;selected=null;showCandidate=false;render();
    designStatus.textContent=result.label+' · '+result.added.length+' additions · '+money(result.cost)+' additional catalog cost. Review and Apply to commit.';
  }),designStatus,
  json,btn('Export blueprint',()=>{json.value=JSON.stringify(draft,null,2);}),
  btn('Load blueprint',()=>{const r=validateRoom(json.value,{colliders});if(!r.ok){report(r.reason);return;}draft=r.room;selected=null;showCandidate=false;render();}),
  status);
 select.addEventListener('change',()=>{showCandidate=true;render();});
 dialog.addEventListener('close',()=>{onPreview?.(null);dialog.remove();onClose?.();},{once:true});
 document.body.append(dialog);render();renderCatalog();dialog.showModal();
 return {close:()=>{if(dialog.open)dialog.close();else dialog.remove();}};
}
