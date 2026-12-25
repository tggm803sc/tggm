/** Multi-level architecture planning. No actual floor meshes, navigation,
 * building-code certification, live costs, collision, or saved lot changes. */
import {surfaceReviewGrid} from './tgg-surface-review.js';
import {reviewArchitecture} from './tgg-architecture-review.js';
export const LEVELS=Object.freeze([
 Object.freeze({id:'ground',label:'Ground',height:0}),
 Object.freeze({id:'mezzanine',label:'Mezzanine',height:3.2}),
 Object.freeze({id:'penthouse',label:'Penthouse',height:6.4}),
 Object.freeze({id:'rooftop',label:'Rooftop',height:9.6}),
]);
const track=new Map(LEVELS.map((l,i)=>[l.id,i]));
const PORTALS=Object.freeze({stairs:{w:4,d:11,estimate:1200},elevator:{w:5,d:5,estimate:3800}});
const fail=reason=>({ok:false,reason});
const pointKey=p=>p.floor+':'+p.x+','+p.z;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
export function reviewVerticalPlan({unit,zoneId,floors,portals=[],blocked=[],route}={}){
 const grid=surfaceReviewGrid(unit,zoneId);
 if(!grid||!Array.isArray(floors)||floors.length<1||floors.length>LEVELS.length||!Array.isArray(portals)||portals.length>12||!Array.isArray(blocked)||blocked.length>2000)return fail('Invalid or oversized multi-floor review.');
 const plans=new Map();
 for(const f of floors){
  if(!exact(f,['id','edges'])||!track.has(f.id)||plans.has(f.id))return fail('Unknown or duplicate floor.');
  const result=reviewArchitecture({unit,zoneId,after:f.edges});if(!result.ok)return fail(f.id+': '+result.reason);
  plans.set(f.id,result.report);
 }
 const bounded=p=>exact(p,['floor','x','z'])&&plans.has(p.floor)&&Number.isInteger(p.x)&&Number.isInteger(p.z)&&p.x>=0&&p.x<grid.cols&&p.z>=0&&p.z<grid.rows;
 if(blocked.some(p=>!bounded(p)))return fail('Blocked review cell is outside a selected level.');
 const blockers=new Set(blocked.map(pointKey));
 const roomAt=p=>bounded(p)?plans.get(p.floor).cells[p.z]?.[p.x]:null;
 const validPoint=p=>bounded(p)&&roomAt(p)!=='outside'&&!blockers.has(pointKey(p));
 const graph=new Map(),node=p=>p.floor+':'+roomAt(p);
 const add=(a,b,label)=>{if(!graph.has(a))graph.set(a,[]);if(!graph.has(b))graph.set(b,[]);graph.get(a).push({to:b,label});graph.get(b).push({to:a,label});};
 for(const [floor,plan] of plans){
  for(const r of plan.rooms)graph.set(floor+':'+r.id,[]);
  for(const link of plan.traversalLinks)if(link.from!=='outside'&&link.to!=='outside')add(floor+':'+link.from,floor+':'+link.to,link.kind);
 }
 const ids=new Set(),pairs=new Set(),occupied=new Set(),review=[];let total=0;
 function footprint(anchor,size){
  if(!validPoint(anchor))return null;
  const cells=[],room=roomAt(anchor);
  for(let z=anchor.z;z<anchor.z+size.d;z++)for(let x=anchor.x;x<anchor.x+size.w;x++){
   const p={floor:anchor.floor,x,z};if(!validPoint(p)||roomAt(p)!==room||occupied.has(pointKey(p)))return null;cells.push(p);
  }return cells;
 }
 for(const p of portals){
  if(!exact(p,['id','kind','from','to'])||typeof p.id!=='string'||!/^[a-z0-9-]{1,32}$/.test(p.id)||ids.has(p.id)||!Object.hasOwn(PORTALS,p.kind))return fail('Invalid or duplicate portal definition.');
  ids.add(p.id);
  const size=PORTALS[p.kind];
  if(!bounded(p.from)||!bounded(p.to))return fail('Portal has missing or out-of-bounds endpoints.');
  const a=track.get(p.from.floor),b=track.get(p.to.floor),distance=Math.abs(a-b);
  if(!distance||p.kind==='stairs'&&distance!==1)return fail('Stairs connect adjacent distinct levels only.');
  if(p.from.x!==p.to.x||p.from.z!==p.to.z)return fail('Review portal footprints must align vertically.');
  const pair=[pointKey(p.from),pointKey(p.to)].sort().join('|');if(pairs.has(pair))return fail('Duplicate vertical portal endpoints.');pairs.add(pair);
  const span=[];
  for(let n=Math.min(a,b);n<=Math.max(a,b);n++){
   const anchor={floor:LEVELS[n].id,x:p.from.x,z:p.from.z},cells=footprint(anchor,size);
   if(!cells)return fail('Portal footprint is blocked, outside an enclosed room, overlaps another portal, or misses an intermediate floor.');
   span.push(...cells);
  }
  span.forEach(c=>occupied.add(pointKey(c)));
  const cost=size.estimate*distance;total+=cost;add(node(p.from),node(p.to),p.kind);
  review.push({id:p.id,kind:p.kind,from:p.from,to:p.to,riseMetres:Number((distance*3.2).toFixed(1)),footprintMetres:{width:size.w/4,depth:size.d/4},estimate:cost});
 }
 let routeResult={ok:false,reason:'No start and destination supplied.'};
 if(route){
  if(!exact(route,['from','to'])||!validPoint(route.from)||!validPoint(route.to))routeResult={ok:false,reason:'Route start or destination is missing, outside a room, or marked blocked.'};
  else{
   const start=node(route.from),end=node(route.to),queue=[start],back=new Map([[start,null]]);
   for(let i=0;i<queue.length;i++){const current=queue[i];if(current===end)break;for(const e of graph.get(current)||[])if(!back.has(e.to)){back.set(e.to,{prior:current,label:e.label});queue.push(e.to);}}
   if(back.has(end)){
    const links=[];let p=end;while(p!==start){const prev=back.get(p);links.unshift({from:prev.prior,to:p,via:prev.label});p=prev.prior;}
    routeResult={ok:true,links,reviewOnly:true};
   }else routeResult={ok:false,reason:'No connected review route between the selected levels and enclosed rooms.'};
  }
 }
 return {ok:true,report:{previewOnly:true,levelHeightMetres:3.2,levels:LEVELS.filter(l=>plans.has(l.id)).map(l=>({...l,rooms:plans.get(l.id).rooms.length,edges:plans.get(l.id).uniqueEdges})),
  portals:review,route:routeResult,quote:{portalEstimate:total,liveCashEffect:0},
  note:'Alignment, room adjacency and explicitly marked review obstruction only. No physical stair/elevator fit, accessibility, movement or live structural cost is certified.'}};
}
