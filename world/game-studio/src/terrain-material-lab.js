import {newTerrainDraft,createTerrainHistory,applyTerrainBrush,draftTerrainPrompt,setTerrainEffects,terrainSummary,exportTerrainDraft,importTerrainDraft,TERRAIN_SWATCHES} from './terrain-lab-domain.js';
const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const button=(text,fn)=>{const b=make('button',text);b.type='button';b.className='button secondary';b.addEventListener('click',fn);return b;};
function select(label,values){const s=make('select');s.setAttribute('aria-label',label);for(const item of values){const o=make('option',typeof item==='string'?item:item.label);o.value=typeof item==='string'?item:item.id;s.append(o);}return s;}
function numeric(label,value,min,max){const n=make('input');n.type='number';n.min=String(min);n.max=String(max);n.step='1';n.value=String(value);n.setAttribute('aria-label',label);return n;}
function field(label,input){const e=make('label',label+' ');e.append(input);return e;}
function saveBlob(name,blob){const url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function mountTerrainMaterialLab(root=document){
 const existing=root.getElementById('world-workstation')||root.querySelector('[aria-labelledby="production-workspaces"]');
 if(!existing||root.getElementById('tgg-terrain-material-lab'))return;
 const panel=make('section');panel.className='panel';panel.id='tgg-terrain-material-lab';
 panel.append(make('h2','TGG Terrain & Material Lab'),make('p','Sculpt, paint and light a 32m original terrain sample inside the existing TGG Game Studio. Local deterministic templates, existing TGG PBR materials, one shared Three.js mesh and detachable GLB/JSON export. Not Chester geography, game saves or native terrain.'));
 const launch=button('Open Terrain & Material Lab',()=>openTerrainMaterialLab().catch(e=>note.textContent=e.message));const note=make('p','No model service, subscription or automatic publishing.');panel.append(launch,note);existing.after(panel);
}
export async function openTerrainMaterialLab(){
 if(document.getElementById('tgg-terrain-review-dialog'))return;
 const dialog=make('dialog');dialog.id='tgg-terrain-review-dialog';dialog.setAttribute('aria-label','Terrain & Material Lab');dialog.className='panel';
 Object.assign(dialog.style,{width:'min(1160px, 96vw)',maxHeight:'92vh',overflow:'auto',background:'#111720',color:'#ece8df',border:'1px solid #806b3c',borderRadius:'13px'});
 const title=make('h2','Terrain & Material Lab · detached preview');dialog.append(title,make('p','Every edit stays in this local draft. No Chester coordinates, project save, live rendering or worker connection.'));
 const prompt=make('input');prompt.type='text';prompt.maxLength=160;prompt.value='rolling hills grass sunset';prompt.setAttribute('aria-label','Terrain template prompt');
 const state=make('p');state.setAttribute('role','status');state.setAttribute('aria-label','Terrain status');
 const summary=make('p');summary.setAttribute('aria-label','Terrain draft summary');
 const viewport=make('div');viewport.setAttribute('aria-label','Terrain viewport');Object.assign(viewport.style,{height:'min(420px, 52vh)',minHeight:'250px',width:'100%',background:'#1b2732',overflow:'hidden'});
 const controls=make('div');controls.className='form-grid';
 const mode=select('Terrain brush mode',['raise','lower','smooth','flatten','paint']);
 const x=numeric('Terrain brush X',16,0,32),z=numeric('Terrain brush Z',16,0,32),radius=numeric('Terrain brush radius',3,1,6),strength=numeric('Terrain brush strength (cm)',50,10,100);
 const swatch=select('Terrain PBR swatch',TERRAIN_SWATCHES),light=select('Terrain lighting',['day','sunset','night']),weather=select('Terrain weather',['clear','fog','rain']);
 const json=make('textarea');json.setAttribute('aria-label','Terrain draft JSON');json.rows=4;json.maxLength=50000;json.style.width='100%';
 const history=createTerrainHistory(newTerrainDraft());let preview=null,closed=false;
 function sync(message){
  if(closed)return;const draft=history.current,s=terrainSummary(draft);preview?.update(draft);
  const stats=preview?.stats();summary.textContent=s.extentMetres+' m × '+s.extentMetres+' m · '+s.vertices+' vertices · '+s.triangles+' triangles · height '+s.minCm/100+' to '+s.maxCm/100+' m · '+Object.entries(s.materialCounts).map(([k,n])=>k+' '+n).join(' · ')+(stats?' · '+stats.materialGroups+' material groups · WebGL ready':'');
  summary.dataset.minCm=String(s.minCm);summary.dataset.maxCm=String(s.maxCm);summary.dataset.rendered=String(!!stats);summary.dataset.materialGroups=String(stats?.materialGroups??0);
  light.value=draft.lighting;weather.value=draft.weather;undo.disabled=!history.canUndo;redo.disabled=!history.canRedo;if(message)state.textContent=message;
 }
 function applyAt(px,pz){
  x.value=String(px);z.value=String(pz);
  const r=applyTerrainBrush(history.current,{mode:mode.value,x:px,z:pz,radius:Number(radius.value),strength:Number(strength.value),swatch:swatch.value});
  if(!r.ok){state.textContent=r.reason;return;}history.stage(r.draft);sync(r.changed+' '+(mode.value==='paint'?'material cells':'height samples')+' changed in this draft.');
 }
 const generate=button('Generate local terrain template',()=>{const r=draftTerrainPrompt(prompt.value);if(!r.ok){state.textContent=r.reason;return;}history.stage(r.draft);sync('Created '+r.template+' using a deterministic local template, not an AI API.');});
 const undo=button('Undo terrain edit',()=>{history.undo();sync('Previous terrain draft restored.');});
 const redo=button('Redo terrain edit',()=>{history.redo();sync('Terrain edit restored.');});
 const brush=button('Apply terrain brush',()=>applyAt(Number(x.value),Number(z.value)));
 const effect=()=>{const r=setTerrainEffects(history.current,light.value,weather.value);if(r.ok){history.stage(r.draft);sync('Local preview lighting and weather updated.');}};
 light.addEventListener('change',effect);weather.addEventListener('change',effect);
 const jsonExport=button('Export terrain JSON',()=>{const r=exportTerrainDraft(history.current);if(r.ok){json.value=r.text;saveBlob('tgg-terrain-draft.json',new Blob([r.text],{type:'application/json'}));state.textContent='Scoped draft JSON exported.';}});
 const jsonImport=button('Validate terrain JSON',()=>{const r=importTerrainDraft(json.value);if(!r.ok){state.textContent=r.reason;return;}history.stage(r.draft);sync('Validated detached terrain draft imported.');});
 const glb=button('Export terrain GLB',async()=>{if(!preview)return;glb.disabled=true;try{const bytes=await preview.exportGlb();if(!closed){saveBlob('tgg-terrain-preview.glb',new Blob([bytes],{type:'model/gltf-binary'}));state.textContent='Terrain mesh and PBR materials exported to GLB; no native import or 3D Forge handoff automatically performed.';}}catch(e){if(!closed)state.textContent='GLB export unavailable: '+e.message;}finally{glb.disabled=!preview;}});
 const close=button('Close terrain draft',()=>dialog.close());
 controls.append(field('Brush',mode),field('Grid X',x),field('Grid Z',z),field('Radius',radius),field('Strength',strength),field('PBR material',swatch),field('Lighting',light),field('Weather',weather));
 dialog.append(field('Local template prompt',prompt),generate,make('p','Try: rolling hills grass sunset, valley granite fog, terrace concrete day, or flat asphalt night. Unsupported shapes are refused.'),
  viewport,controls,brush,undo,redo,button('Orbit terrain left',()=>preview?.orbit(-.35)),button('Orbit terrain right',()=>preview?.orbit(.35)),summary,state,
  json,jsonExport,jsonImport,glb,close);
 document.body.append(dialog);dialog.showModal();
 dialog.addEventListener('close',()=>{closed=true;preview?.dispose();dialog.remove();},{once:true});
 state.textContent='Loading local Three.js preview…';glb.disabled=true;
 try{const {createTerrainPreview}=await import('./terrain-lab-renderer.js');if(closed)return;preview=createTerrainPreview(viewport,applyAt);glb.disabled=false;sync('Actual local WebGL terrain preview ready. Click terrain or use grid controls.');}
 catch(e){state.textContent='WebGL unavailable: '+e.message+'. JSON review still available.';sync();}
}
