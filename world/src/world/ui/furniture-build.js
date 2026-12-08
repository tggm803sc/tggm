import { BUILD_ZONE, FURNITURE_CATALOG, ROOM_FORMAT, footprint, readRoom, changeRoom, roomPreset, validateRoom } from '../life/furniture-room.js';

import { designRoom } from '../life/room-designer.js';

const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
const money=n=>'$'+Number(n).toLocaleString('en-US');

/** Small touch-friendly floor-plan editor. Draft changes never change cash or
 * the world; Apply calls the existing career save owner once. */
export function openFurnitureBuild({save,colliders,onApply,onClose}){
 let draft=readRoom(save), serial=0, selected=null, x=12.25,z=7,rotation=180;
 const dialog=make('dialog');
 dialog.setAttribute('aria-label','Apartment 2B Build and Buy');
 Object.assign(dialog.style,{width:'min(92vw,560px)',maxHeight:'88dvh',overflow:'auto',background:'#141d29',color:'#f2f4f7',border:'1px solid #65748b',borderRadius:'14px',padding:'16px',zIndex:'150'});
 const heading=make('h2','Apartment 2B · Build / Buy');
 const note=make('p','Choose a catalog item and a grid point. Rotate, place, or sell. Preview only until Apply.');
 const status=make('p');status.setAttribute('role','status');
 const select=make('select');select.setAttribute('aria-label','Furniture catalog');
 for(const c of FURNITURE_CATALOG){const option=make('option',c.label+' · '+money(c.price));option.value=c.id;select.append(option);}
 const grid=make('div');Object.assign(grid.style,{position:'relative',display:'grid',gridTemplateColumns:'repeat(9,1fr)',gap:'3px',margin:'12px 0'});
 const coords=make('p');
 const description=make('input');description.type='text';description.maxLength=240;description.placeholder='Recording workspace under $200';description.setAttribute('aria-label','Describe furniture layout');description.style.width='100%';
 const designStatus=make('p');designStatus.setAttribute('role','status');
 const list=make('div');
 const json=make('textarea');json.rows=4;json.placeholder='Paste a JSON room blueprint';json.setAttribute('aria-label','Room blueprint JSON');json.style.width='100%';
 const btn=(label,fn)=>{const b=make('button',label);b.type='button';b.style.margin='4px';b.style.minHeight='42px';b.addEventListener('click',fn);return b;};
 function report(s){status.textContent=s;}
 function candidate(){
  let id=selected;
  if(!id){do{id='furniture-'+Date.now().toString(36)+'-'+(++serial);}while(draft.items.some(i=>i.id===id));}
  return {id,catalogId:select.value,x,z,rotation};
 }
 function proposed(){const item=candidate();return {...draft,items:[...draft.items.filter(i=>i.id!==item.id),item]};}
 function render(){
  grid.replaceChildren();list.replaceChildren();
  coords.textContent='Grid '+x.toFixed(2)+', '+z.toFixed(2)+' · '+rotation+'°';
  const p=proposed(),preview=footprint(p.items.at(-1));
  const valid=validateRoom(p,{colliders});
  for(let row=0;row<=6;row++)for(let col=0;col<=8;col++){
   const gx=BUILD_ZONE.minX+col/4,gz=BUILD_ZONE.minZ+row/4;
   const hit=b=>b&&gx>=b.minX&&gx<=b.maxX&&gz>=b.minZ&&gz<=b.maxZ;
   const occupied=draft.items.some(i=>i.id!==selected&&hit(footprint(i)));
   const b=btn(gx===x&&gz===z?'●':'·',()=>{x=gx;z=gz;render();});
   b.setAttribute('aria-label','Grid '+gx+', '+gz);
   b.setAttribute('aria-pressed',String(gx===x&&gz===z));
   Object.assign(b.style,{margin:'0',minHeight:'32px',padding:'0',background:hit(preview)?(valid.ok?'#287d6a':'#a64747'):occupied?'#55647a':'#293647',color:'#fff',border:'1px solid #718098'});
   grid.append(b);
  }
  for(const i of draft.items){
   const c=FURNITURE_CATALOG.find(v=>v.id===i.catalogId);
   const row=make('div');
   row.append(make('span',c.label+' · '+i.x+', '+i.z),
    btn('Move',()=>{selected=i.id;select.value=i.catalogId;x=i.x;z=i.z;rotation=i.rotation;render();}),
    btn('Sell',()=>{draft={...draft,items:draft.items.filter(v=>v.id!==i.id)};selected=null;render();}));
   list.append(row);
  }
  const result=changeRoom(save,draft,{colliders});
  report(result.ok?'Cash '+money(save.profile.cash)+' · '+(result.cost<0?'Refund ':'Cost ')+money(Math.abs(result.cost))+' · '+(valid.ok?'Preview fits':valid.reason):result.reason);
 }
 function close(){dialog.close();}
 const apply=btn('Apply layout',()=>{
  const result=onApply(draft);
  if(result?.ok)close();else report(result?.reason||'Layout was not saved.');
 });
 dialog.append(heading,note,select,coords,grid,
  btn('Rotate 90°',()=>{rotation=(rotation+90)%360;render();}),
  btn('Place / move',()=>{const next=proposed(),r=validateRoom(next,{colliders});if(!r.ok){report(r.reason);return;}draft=r.room;selected=null;render();}),
  btn('New item',()=>{selected=null;render();}),list,
  btn('Recording lounge preset',()=>{draft=roomPreset('recording-lounge');selected=null;render();}),
  btn('Studio preset',()=>{draft=roomPreset('studio');selected=null;render();}),
  make('h3','TGG Room Designer · offline'),
  make('p','Describe additions to your current draft. Supported: chair, stool, sofa, table, recording workspace, lounge or minimal room. No purchases until Apply.'),
  description,btn('Generate layout preview',()=>{
    const quote=changeRoom(save,draft,{colliders});
    if(!quote.ok){designStatus.textContent=quote.reason;return;}
    const result=designRoom(description.value,{room:draft,colliders,cash:Math.max(0,save.profile.cash-quote.cost)});
    if(!result.ok){designStatus.textContent=result.reason;return;}
    const finalQuote=changeRoom(save,result.room,{colliders});
    if(!finalQuote.ok){designStatus.textContent=finalQuote.reason;return;}
    draft=result.room;selected=null;render();
    designStatus.textContent=result.label+' · '+result.added.length+' additions · '+money(result.cost)+' additional catalog cost. Review and Apply to commit.';
  }),designStatus,
  json,btn('Export blueprint',()=>{json.value=JSON.stringify(draft,null,2);}),
  btn('Load blueprint',()=>{const r=validateRoom(json.value,{colliders});if(!r.ok){report(r.reason);return;}draft=r.room;selected=null;render();}),
  status,apply,btn('Cancel',close));
 select.addEventListener('change',render);
 dialog.addEventListener('close',()=>{dialog.remove();onClose?.();},{once:true});
 document.body.append(dialog);render();dialog.showModal();
 return {close:()=>{if(dialog.open)dialog.close();else dialog.remove();}};
}
