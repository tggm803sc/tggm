/** Furnishing-pocket material review, not a structural or persistent paint editor.
 * Quarter-metre cells and boundary edge segments are estimates on existing
 * furnishing-zone bounds. No physical wall geometry/actual per-tile data
 * exists in blueprint v2; the only commit path remains whole-unit finishes.
 */
import { buildZones, FAMILY_YARD_UNIT, WALL_FINISHES, FLOOR_FINISHES, validateRoom, changeRoom } from './furniture-room.js';
const rates={wall:{original:0,limestone:2,sage:2,brick:4,plum:3,'warm-white':2},floor:{original:0,oak:4,carpet:2,tile:3,'charcoal-carpet':3,'pattern-tile':4}};
const fail=reason=>({ok:false,reason});
const int=n=>Number.isSafeInteger(n);
export function surfaceReviewGrid(unit,zoneId){
 if(unit===FAMILY_YARD_UNIT)return null;
 const zone=buildZones(unit).find(z=>z.id===zoneId);if(!zone)return null;
 const cols=Math.floor((zone.maxX-zone.minX)*4+1e-8),rows=Math.floor((zone.maxZ-zone.minZ)*4+1e-8);
 if(cols<1||rows<1||cols*rows>2000)return null;
 return Object.freeze({zoneId,cols,rows,stepMetres:.25,note:'Furnishing-zone estimate only; perimeter segments are not asserted physical walls.'});
}
export function planSurfaceReview(save,raw,{options,zoneId,kind,finish,mode='fill',points=[]}={}){
 if(!options?.unit||!['floor','wall'].includes(kind)||!['stroke','fill'].includes(mode))return fail('Choose a valid surface and review mode.');
 const list=kind==='floor'?FLOOR_FINISHES:WALL_FINISHES;
 if(!list.some(v=>v.id===finish))return fail('Unknown surface finish.');
 const grid=surfaceReviewGrid(options.unit,zoneId);if(!grid)return fail('Unknown or outdoor furnishing area.');
 const checked=validateRoom(raw,options);if(!checked.ok)return fail(checked.reason);
 const quote=changeRoom(save,checked.room,options);if(!quote.ok)return fail(quote.reason);
 const {cols,rows}=grid;
 const allowed=(p)=>p&&int(p.x)&&int(p.z)&&p.x>=0&&p.x<cols&&p.z>=0&&p.z<rows&&
 (kind==='floor'?Object.keys(p).sort().join(',')==='x,z':
 Object.keys(p).sort().join(',')==='edge,x,z'&&((p.edge==='N'&&p.z===0)||(p.edge==='S'&&p.z===rows-1)||(p.edge==='W'&&p.x===0)||(p.edge==='E'&&p.x===cols-1)));
 if(!Array.isArray(points)||points.length>4000||points.some(p=>!allowed(p)))return fail('Stroke crosses the selected furnishing zone or is not a boundary edge.');
 const entries=[];
 if(mode==='fill'){
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
   if(kind==='floor')entries.push({x,z});
   else {if(z===0)entries.push({x,z,edge:'N'});if(z===rows-1)entries.push({x,z,edge:'S'});if(x===0)entries.push({x,z,edge:'W'});if(x===cols-1)entries.push({x,z,edge:'E'});}
  }
 }else entries.push(...points);
 const unique=new Map(entries.map(p=>[p.x+','+p.z+','+(p.edge||''),p]));
 const cells=[...unique.values()];
 const old=checked.room.finishes?.[kind]||'original';
 const changed=old===finish?0:cells.length;
 const estimate=changed*rates[kind][finish];
 return {ok:true,report:{previewOnly:true,grid,kind,finish,selection:cells.length,changed,estimatedCost:estimate,
  pricePerQuarterUnit:rates[kind][finish],actualCashEffect:0,
  note:'Stroke and fill are furnishing-pocket review only. Existing whole-unit swatch is the only saved finish; no per-cell material or cost is persisted.'}};
}
export function stageWholeUnitFinish(save,raw,{options,kind,finish}={}){
 const list=kind==='floor'?FLOOR_FINISHES:kind==='wall'?WALL_FINISHES:[];
 if(!options?.unit||options.unit===FAMILY_YARD_UNIT||!list.some(f=>f.id===finish))return fail('This surface finish cannot be staged.');
 const before=validateRoom(raw,options);if(!before.ok)return fail(before.reason);
 const finishes={...before.room.finishes};if(finish==='original')delete finishes[kind];else finishes[kind]=finish;
 const room={...before.room};delete room.finishes;
 if(Object.keys(finishes).length)room.finishes=finishes;
 const quote=changeRoom(save,room,options);
 if(!quote.ok)return fail(quote.reason);
 return {ok:true,room:quote.room,budget:{layoutCost:quote.cost,afterApply:save.profile.cash-quote.cost},scope:'Whole furnishing unit only'};
}
