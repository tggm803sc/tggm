import {findLotRooms,makeLot,planLotAction,readLot,writeLot} from '../../src/world/life/shared-lot-core.js';

export function mountSharedLotLab(){
  const room=document.querySelector('[data-beta-room]');
  if(!room)return;
  const node=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
  const panel=node('section');panel.className='panel';panel.id='shared-lot-lab';
  panel.setAttribute('aria-label','TGG Shared Lot Lab');
  const heading=node('h2','Shared Lot Lab');
  const description=node('p','Draw edge walls, place furniture, and export a reusable TGG lot. No career save is loaded or changed.');
  const tools=node('select');tools.setAttribute('aria-label','Lot drawing tool');
  for(const [value,label] of [['n','Toggle north wall'],['s','Toggle south wall'],['w','Toggle west wall'],['e','Toggle east wall'],['chair','Place lounge chair'],['fridge','Place compact fridge'],['floor','Paint wood floor'],['start','Set route start']]){
    const o=node('option',label);o.value=value;tools.append(o);
  }
  const status=node('p');status.setAttribute('role','status');
  const canvas=node('div');canvas.style.overflow='auto';
  const grid=node('div');grid.setAttribute('aria-label','Quarter-metre lot grid');canvas.append(grid);
  const json=node('textarea');json.rows=5;json.style.width='100%';json.setAttribute('aria-label','TGG lot JSON');
  const btn=(label,fn)=>{const b=node('button',label);b.type='button';b.className='button secondary';b.onclick=fn;return b;};
  let lot=makeLot(),turns=0,uid=0,start=null;
  const hunger=node('input');hunger.type='range';hunger.min='0';hunger.max='100';hunger.value='20';
  hunger.setAttribute('aria-label','Preview hunger fullness');hunger.oninput=()=>render();
  const routing=node('p');routing.setAttribute('aria-label','Smart object route preview');
  const rotate=btn('Rotate furniture: 0°',()=>{turns=(turns+1)%4;rotate.textContent='Rotate furniture: '+turns*90+'°';});
  function render(){
    const result=findLotRooms(lot);
    const route=start?planLotAction(lot,start,{hunger:Number(hunger.value),comfort:35,energy:70,stress:30}):null;
    const routeTiles=new Set((route?.path??[]).map(t=>t.x+','+t.z));
    routing.textContent=route
      ? 'Route preview: '+(route.action==='snack'?'Grab snack':'Sit')+' at '+route.catalogId+' · '+route.distanceMetres+' m. No action executed.'
      : start?'No reachable smart object matches these example needs.':'Choose Set route start, then tap a tile to preview a walk.';
    const wall=(a,x,z)=>lot.walls.some(v=>v.axis===a&&v.x===x&&v.z===z);
    const w=lot.width,d=lot.depth;
    grid.replaceChildren();
    Object.assign(grid.style,{display:'grid',gridTemplateColumns:'repeat('+w+', minmax(28px, 1fr))',gap:'2px'});
    for(let z=0;z<d;z++)for(let x=0;x<w;x++){
      const id=result.ids[z*w+x], anchor=lot.objects.find(o=>o.x===x&&o.z===z);
      const b=btn(anchor?(anchor.catalogId==='lounge-chair'?'C':'F'):'·',()=>edit(x,z));
      b.setAttribute('aria-label','Lot tile '+x+', '+z+(id?' room '+id:' outdoors'));
      Object.assign(b.style,{padding:'0',minHeight:'28px',background:routeTiles.has(x+','+z)?'#5347a2':id?'#285c54':'#253446',
        boxShadow:[wall('h',x,z)?'inset 0 3px #f7bf65':'',wall('h',x,z+1)?'inset 0 -3px #f7bf65':'',
          wall('v',x,z)?'inset 3px 0 #f7bf65':'',wall('v',x+1,z)?'inset -3px 0 #f7bf65':''].filter(Boolean).join(','),
        color:lot.floors.some(o=>o.x===x&&o.z===z)?'#f7bf65':'#fff'});
      grid.append(b);
    }
    status.textContent=result.rooms+' enclosed '+(result.rooms===1?'room':'rooms')+' · '+lot.objects.length+' smart furniture '+(lot.objects.length===1?'item':'items');
  }
  function edit(x,z){
    try{
      const kind=tools.value;
      if(kind==='start'){start={x,z};render();return;}
      const next=structuredClone(lot);
      if(kind==='chair'||kind==='fridge'){
        let id;do{id='item-'+(++uid);}while(next.objects.some(o=>o.id===id));
        next.objects.push({id,catalogId:kind==='chair'?'lounge-chair':'tgg-compact-fridge',x,z,turns});
      }else if(kind==='floor'){
        next.floors=next.floors.filter(o=>o.x!==x||o.z!==z);
        next.floors.push({x,z,material:'wood'});
      }else{
        const edge={axis:kind==='n'||kind==='s'?'h':'v',x:x+(kind==='e'?1:0),z:z+(kind==='s'?1:0)};
        const existing=next.walls.findIndex(o=>o.axis===edge.axis&&o.x===edge.x&&o.z===edge.z);
        if(existing<0)next.walls.push(edge);else next.walls.splice(existing,1);
      }
      lot=readLot(next);render();
    }catch{status.textContent='Edit blocked: check the lot boundary, furniture footprint, or reserved approach tile.';}
  }
  panel.append(heading,description,tools,rotate,node('span','Preview hunger fullness'),hunger,canvas,status,routing,
    btn('Export lot JSON',()=>{
      const data=writeLot(lot);json.value=data;
      const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
      const a=node('a');a.href=url;a.download='tgg-lot.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }),btn('Import lot JSON',()=>{
      try{
        const candidate=readLot(json.value);
        if(candidate.width>24||candidate.depth>24)throw Error('Workspace size');
        lot=candidate;render();
      }catch{status.textContent='Import not applied. Use a valid TGG lot no larger than 24 × 24.';}
    }),json);
  room.before(panel);render();
}
