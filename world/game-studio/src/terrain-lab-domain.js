/** TGG Terrain & Material Lab. Deterministic local concept grid, not
 * Chester GIS, game collision, native terrain, AI service or a career save. */
export const TERRAIN_SCHEMA='tgg.terrain-draft.v1',GRID=33,CELLS=32,STEP_METRES=1,MIN_CM=-200,MAX_CM=600;
export const TERRAIN_SWATCHES=Object.freeze([
 Object.freeze({id:'grass',label:'Palmetto grass',pbr:'grass'}),
 Object.freeze({id:'dirt',label:'Chester clay',pbr:'dirt'}),
 Object.freeze({id:'granite',label:'Carolina granite',pbr:'granite'}),
 Object.freeze({id:'concrete',label:'Foundry concrete',pbr:'concrete-rough'}),
 Object.freeze({id:'asphalt',label:'Night asphalt',pbr:'asphalt-wet'}),
]);
const ids=new Set(TERRAIN_SWATCHES.map(x=>x.id)),lights=['day','sunset','night'],weather=['clear','fog','rain'];
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const clamp=n=>Math.max(MIN_CM,Math.min(MAX_CM,Math.round(n)));
const fail=reason=>({ok:false,reason});
export function newTerrainDraft(){return {schema:TERRAIN_SCHEMA,scope:'isolated-local-concept-not-chester-map',grid:GRID,stepMetres:STEP_METRES,heightsCm:Array(GRID*GRID).fill(0),swatches:Array(CELLS*CELLS).fill('grass'),lighting:'day',weather:'clear'};}
const keys=['schema','scope','grid','stepMetres','heightsCm','swatches','lighting','weather'];
export function validateTerrainDraft(d){
 if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).sort().join(',')!==[...keys].sort().join(',')||d.schema!==TERRAIN_SCHEMA||d.scope!=='isolated-local-concept-not-chester-map'||d.grid!==GRID||d.stepMetres!==STEP_METRES||
  !Array.isArray(d.heightsCm)||d.heightsCm.length!==GRID*GRID||d.heightsCm.some(n=>!int(n,MIN_CM,MAX_CM))||
  !Array.isArray(d.swatches)||d.swatches.length!==CELLS*CELLS||d.swatches.some(id=>!ids.has(id))||!lights.includes(d.lighting)||!weather.includes(d.weather))return fail('Invalid, nonlocal or oversized terrain draft.');
 return {ok:true,draft:structuredClone(d)};
}
export function importTerrainDraft(source){if(typeof source!=='string'||source.length>50000)return fail('Terrain draft exceeds limit.');try{return validateTerrainDraft(JSON.parse(source));}catch{return fail('Invalid terrain JSON.');}}
export function exportTerrainDraft(d){const r=validateTerrainDraft(d);return r.ok?{ok:true,text:JSON.stringify(r.draft)}:r;}
export function applyTerrainBrush(source,{mode,x,z,radius,strength,swatch}={}){
 const checked=validateTerrainDraft(source);if(!checked.ok)return checked;
 if(!['raise','lower','smooth','flatten','paint'].includes(mode)||!int(x,0,CELLS)||!int(z,0,CELLS)||!int(radius,1,6)||!int(strength,10,100)||(mode==='paint'&&!ids.has(swatch)))return fail('Invalid terrain brush parameters.');
 const draft=checked.draft,changed=[];
 if(mode==='paint'){
  for(let zz=0;zz<CELLS;zz++)for(let xx=0;xx<CELLS;xx++){
   if(Math.hypot(xx+.5-x,zz+.5-z)>radius)continue;
   const i=zz*CELLS+xx;if(draft.swatches[i]!==swatch){draft.swatches[i]=swatch;changed.push(i);}
  }
 }else{
  const heights=source.heightsCm,center=heights[z*GRID+x];
  for(let zz=Math.max(0,z-radius);zz<=Math.min(CELLS,z+radius);zz++)for(let xx=Math.max(0,x-radius);xx<=Math.min(CELLS,x+radius);xx++){
   const distance=Math.hypot(xx-x,zz-z);if(distance>radius)continue;
   const i=zz*GRID+xx,w=Math.max(0,1-distance/(radius+.01)),v=heights[i];
   let next=v;
   if(mode==='raise'||mode==='lower')next=v+(mode==='raise'?1:-1)*strength*w;
   else if(mode==='flatten')next=v+(center-v)*w*(strength/100);
   else{
    let sum=0,count=0;
    for(let az=Math.max(0,zz-1);az<=Math.min(CELLS,zz+1);az++)for(let ax=Math.max(0,xx-1);ax<=Math.min(CELLS,xx+1);ax++){sum+=heights[az*GRID+ax];count++;}
    next=v+(sum/count-v)*w*(strength/100);
   }
   next=clamp(next);if(next!==v){draft.heightsCm[i]=next;changed.push(i);}
  }
 }
 return {ok:true,draft,changed:changed.length};
}
export function setTerrainEffects(source,lighting,conditions){
 const r=validateTerrainDraft(source);if(!r.ok)return r;
 if(!lights.includes(lighting)||!weather.includes(conditions))return fail('Unknown local lighting/weather preset.');
 r.draft.lighting=lighting;r.draft.weather=conditions;return r;
}
/** One prompt, bounded original rule-based templates; no LLM/generation API. */
export function draftTerrainPrompt(input){
 if(typeof input!=='string'||input.length>160||!input.trim())return fail('Describe one local terrain template (1–160 characters).');
 const p=input.toLowerCase(),forms=[['hills',/\b(hills?|rolling)\b/],['valley',/\bvalley\b/],['terrace',/\bterraces?\b/],['flat',/\b(flat|plane)\b/]].filter(([,re])=>re.test(p));
 if(forms.length!==1)return fail('Choose one supported shape: rolling hills, valley, terrace or flat.');
 const materials=[['grass',/\bgrass\b/],['dirt',/\b(clay|dirt)\b/],['granite',/\b(granite|stone)\b/],['concrete',/\bconcrete\b/],['asphalt',/\basphalt\b/]].filter(([,re])=>re.test(p));
 const effects=[['rain',/\brain\b/],['fog',/\bfog\b/],['clear',/\bclear\b/]].filter(([,re])=>re.test(p));
 const moods=[['day',/\b(day|daylight)\b/],['sunset',/\b(sunset|golden hour)\b/],['night',/\bnight\b/]].filter(([,re])=>re.test(p));
 if(materials.length>1||effects.length>1||moods.length>1)return fail('Use one surface, one weather and one light preset.');
 let seed=0;for(const ch of p)seed=(Math.imul(seed,31)+ch.charCodeAt(0))>>>0;
 const phase=(seed%360)*Math.PI/180,shape=forms[0][0],d=newTerrainDraft();
 for(let z=0;z<GRID;z++)for(let x=0;x<GRID;x++){
  const xx=(x-16)/16,zz=(z-16)/16;
  const h=shape==='hills'?115+100*Math.sin(xx*3.2+phase)*Math.cos(zz*2.7-phase*.5):
   shape==='valley'?-85+320*Math.abs(xx)**1.6+24*Math.cos(zz*3):
   shape==='terrace'?Math.floor((xx+1)*2)*85:0;
  d.heightsCm[z*GRID+x]=clamp(h);
 }
 d.swatches.fill(materials[0]?.[0]||'grass');d.weather=effects[0]?.[0]||'clear';d.lighting=moods[0]?.[0]||'day';
 return {ok:true,draft:d,template:shape,method:'Deterministic local template'};
}
export function terrainSummary(d){
 const r=validateTerrainDraft(d);if(!r.ok)return null;
 return {minCm:Math.min(...d.heightsCm),maxCm:Math.max(...d.heightsCm),materialCounts:Object.fromEntries([...ids].map(id=>[id,d.swatches.filter(s=>s===id).length])),vertices:GRID*GRID,triangles:CELLS*CELLS*2,extentMetres:CELLS};
}
export function createTerrainHistory(initial=newTerrainDraft()){
 let current=validateTerrainDraft(initial).draft; if(!current)throw Error('Invalid initial terrain draft');
 const past=[],future=[];return {get canUndo(){return !!past.length;},get canRedo(){return !!future.length;},get current(){return structuredClone(current);},
 stage(next){const r=validateTerrainDraft(next);if(!r.ok)return false;if(JSON.stringify(r.draft)===JSON.stringify(current))return true;past.push(current);if(past.length>32)past.shift();current=r.draft;future.length=0;return true;},
 undo(){if(past.length){future.push(current);current=past.pop();}return structuredClone(current);},
 redo(){if(future.length){past.push(current);current=future.pop();}return structuredClone(current);}};
}
