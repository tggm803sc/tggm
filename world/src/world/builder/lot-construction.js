/** Portable construction blueprint for TGG Build Studio.
 * One-metre floor tiles, integer wall edges, metres for geometry. No scripts,
 * external resources, or implied ownership. Construction is a draft until the
 * existing property/save owner commits it. Authored story interiors stay intact.
 */
export const LOT_FORMAT='tgg.lot.v1';
export const LOT_LIMIT=16;
export const WALL_HEIGHT=2.8;
export const WALL_THICKNESS=.14;
export const FINISHES=Object.freeze([
 Object.freeze({id:'paint-ivory',label:'Ivory paint',kind:'wall',color:0xe9e2d5,roughness:.88}),
 Object.freeze({id:'paint-charcoal',label:'Charcoal paint',kind:'wall',color:0x353d45,roughness:.86}),
 Object.freeze({id:'brick-russet',label:'Russet brick',kind:'wall',color:0x98634e,roughness:.92}),
 Object.freeze({id:'wood-oak',label:'Oak floor',kind:'floor',color:0xae835d,roughness:.67}),
 Object.freeze({id:'wood-walnut',label:'Walnut floor',kind:'floor',color:0x674733,roughness:.62}),
 Object.freeze({id:'tile-stone',label:'Stone tile',kind:'floor',color:0xc0bdb4,roughness:.48}),
 Object.freeze({id:'carpet-slate',label:'Slate carpet',kind:'floor',color:0x505b65,roughness:.98}),
]);
const finish=(id,kind)=>FINISHES.some(f=>f.id===id&&f.kind===kind);
const idOK=id=>typeof id==='string'&&/^[a-z0-9-]{1,40}$/.test(id);
const keys=(o,expected)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===expected.length&&expected.every(k=>Object.hasOwn(o,k));
const within=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
const validPoint=(p,w,d)=>keys(p,['x','z'])&&within(p.x,w)&&within(p.z,d);
const fail=reason=>({ok:false,reason});
export const emptyLot=(width=8,depth=8)=>({format:LOT_FORMAT,width,depth,floors:[],walls:[],openings:[]});
export function edgeKey(a,b){
 const first=a.x<b.x||(a.x===b.x&&a.z<=b.z)?a:b;
 const last=first===a?b:a;
 return first.x+','+first.z+':'+last.x+','+last.z;
}
export function validateLot(raw){
 if(typeof raw==='string'&&raw.length>160000)return fail('Lot document too large.');
 let lot;
 try{lot=typeof raw==='string'?JSON.parse(raw):raw;}catch{return fail('Invalid lot JSON.');}
 if(!keys(lot,['format','width','depth','floors','walls','openings'])||lot.format!==LOT_FORMAT||!within(lot.width,LOT_LIMIT)||!within(lot.depth,LOT_LIMIT)||!lot.width||!lot.depth)return fail('Unsupported lot or dimensions.');
 const {width,depth}=lot;
 if(!Array.isArray(lot.floors)||lot.floors.length>width*depth||!Array.isArray(lot.walls)||lot.walls.length>2*width*depth+width+depth||!Array.isArray(lot.openings)||lot.openings.length>lot.walls.length)return fail('Lot layer limit exceeded.');
 const floors=new Set(),walls=new Map(),edges=new Set(),openingWalls=new Set(),ids=new Set();
 for(const f of lot.floors){
  if(!keys(f,['x','z','finish'])||!within(f.x,width-1)||!within(f.z,depth-1)||!finish(f.finish,'floor'))return fail('Invalid floor tile or finish.');
  const k=f.x+','+f.z;if(floors.has(k))return fail('Duplicate floor tile.');floors.add(k);
 }
 for(const w of lot.walls){
  if(!keys(w,['id','a','b','finish'])||!idOK(w.id)||ids.has(w.id)||!validPoint(w.a,width,depth)||!validPoint(w.b,width,depth)||Math.abs(w.a.x-w.b.x)+Math.abs(w.a.z-w.b.z)!==1||!finish(w.finish,'wall'))return fail('Walls must be unique one-metre orthogonal grid edges.');
  const k=edgeKey(w.a,w.b);if(edges.has(k))return fail('Duplicate wall edge.');
  edges.add(k);ids.add(w.id);walls.set(w.id,w);
 }
 for(const o of lot.openings){
  if(!keys(o,['id','wallId','kind'])||!idOK(o.id)||ids.has(o.id)||!walls.has(o.wallId)||openingWalls.has(o.wallId)||!['door','window'].includes(o.kind))return fail('Openings require one existing wall and a unique ID.');
  ids.add(o.id);openingWalls.add(o.wallId);
 }
 // Return a clean deep copy; no mutable alias to input and no extra properties.
 return {ok:true,lot:JSON.parse(JSON.stringify(lot))};
}
/** Rectangular wall solids derived from the same opening used by rendering.
 * Door width is .90m, clear height 2.10m. Window is not a walk-through.
 */
export function wallSolids(wall,opening){
 const horizontal=wall.a.z===wall.b.z;
 const x=Math.min(wall.a.x,wall.b.x),z=Math.min(wall.a.z,wall.b.z);
 const segment=(lo,hi,bottom,top,part)=>({
  wallId:wall.id,part,finish:wall.finish,
  minX:horizontal?x+lo:x-WALL_THICKNESS/2,maxX:horizontal?x+hi:x+WALL_THICKNESS/2,
  minZ:horizontal?z-WALL_THICKNESS/2:z+lo,maxZ:horizontal?z+WALL_THICKNESS/2:z+hi,
  minY:bottom,maxY:top,tag:'lot-wall:'+wall.id,
 });
 if(!opening)return [segment(0,1,0,WALL_HEIGHT,'wall')];
 const inset=opening.kind==='door'?.05:.12,head=opening.kind==='door'?2.1:2.25;
 const solids=[segment(0,inset,0,WALL_HEIGHT,'jamb'),segment(1-inset,1,0,WALL_HEIGHT,'jamb'),segment(inset,1-inset,head,WALL_HEIGHT,'lintel')];
 if(opening.kind==='window')solids.push(segment(inset,1-inset,0,.9,'sill'),{...segment(inset,1-inset,.9,head,'glazing'),glass:true});
 return solids;
}
export function compileLot(raw){
 const checked=validateLot(raw);if(!checked.ok)return checked;
 const lot=checked.lot;
 const openings=new Map(lot.openings.map(o=>[o.wallId,o]));
 const solids=lot.walls.flatMap(w=>wallSolids(w,openings.get(w.id)));
 return {ok:true,lot,solids,colliders:solids.map(s=>({...s,solid:true})),floors:lot.floors.map(f=>({...f,minX:f.x,maxX:f.x+1,minZ:f.z,maxZ:f.z+1,minY:-.10,maxY:0}))};
}
/** Draft operations validate the whole new document; invalid edits are atomic. */
export function editLot(raw,action){
 const checked=validateLot(raw);if(!checked.ok)return checked;
 const lot=checked.lot;
 if(!action||typeof action!=='object')return fail('Missing edit.');
 switch(action.type){
  case 'floor': lot.floors=lot.floors.filter(f=>f.x!==action.x||f.z!==action.z);lot.floors.push({x:action.x,z:action.z,finish:action.finish});break;
  case 'wall': lot.walls.push(action.wall);break;
  case 'opening': lot.openings.push(action.opening);break;
  case 'paint':{
   const w=lot.walls.find(w=>w.id===action.wallId);if(!w)return fail('Wall not found.');w.finish=action.finish;break;
  }
  case 'remove-opening':lot.openings=lot.openings.filter(o=>o.id!==action.id);break;
  case 'remove-wall':lot.walls=lot.walls.filter(w=>w.id!==action.id);lot.openings=lot.openings.filter(o=>o.wallId!==action.id);break;
  case 'remove-floor':lot.floors=lot.floors.filter(f=>f.x!==action.x||f.z!==action.z);break;
  default:return fail('Unsupported edit.');
 }
 return validateLot(lot);
}
