// TGG shared lot format. All distances use the declared metre grid.
// No renderer, save service, networking, eval or executable asset references.
export const LOT_VERSION='tgg.lot.v1';
export const TILE_METRES=.25;
export const LOT_CATALOG_VERSION='tgg.base-furniture.v1';
export const LOT_CATALOG=Object.freeze({
  'lounge-chair':Object.freeze({w:3,d:3,slot:Object.freeze([1,3]),action:'sit',needs:Object.freeze({comfort:12,energy:4,stress:-5})}),
  'tgg-compact-fridge':Object.freeze({w:2,d:2,slot:Object.freeze([0,2]),action:'snack',needs:Object.freeze({hunger:25})}),
});
const floors=new Set(['concrete','wood','tile']);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const int=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const key=(x,z)=>x+','+z;
const edge=(axis,x,z)=>axis+':'+key(x,z);
const fail=()=>{throw new TypeError('Invalid TGG lot');};
export function makeLot(width=12,depth=8){
  return readLot({format:LOT_VERSION,catalog:LOT_CATALOG_VERSION,width,depth,tileMetres:TILE_METRES,walls:[],floors:[],objects:[]});
}
function rotate(x,z,w,d,q){
  if(q===1)return [d-1-z,x];
  if(q===2)return [w-1-x,d-1-z];
  if(q===3)return [z,w-1-x];
  return [x,z];
}
export function readLot(input){
  if(typeof input==='string'&&input.length>100000)fail();
  const v=typeof input==='string'?JSON.parse(input):input;
  if(!exact(v,['format','catalog','width','depth','tileMetres','walls','floors','objects'])||
    v.format!==LOT_VERSION||v.catalog!==LOT_CATALOG_VERSION||v.tileMetres!==TILE_METRES||
    !int(v.width,1,64)||!int(v.depth,1,64)||!Array.isArray(v.walls)||v.walls.length>1024||
    !Array.isArray(v.floors)||v.floors.length>v.width*v.depth||!Array.isArray(v.objects)||v.objects.length>128)fail();
  const {width:w,depth:d}=v;
  const onLot=(x,z)=>int(x,0,w-1)&&int(z,0,d-1);
  const ws=new Set(),fs=new Set(),ids=new Set(),occupied=new Set(),reserved=new Set();
  const walls=v.walls.map(o=>{
    if(!exact(o,['axis','x','z'])||!['h','v'].includes(o.axis)||
      !int(o.x,0,o.axis==='h'?w-1:w)||!int(o.z,0,o.axis==='h'?d:d-1))fail();
    const k=edge(o.axis,o.x,o.z);if(ws.has(k))fail();ws.add(k);
    return {axis:o.axis,x:o.x,z:o.z};
  });
  const surfaces=v.floors.map(o=>{
    if(!exact(o,['x','z','material'])||!onLot(o.x,o.z)||!floors.has(o.material))fail();
    const k=key(o.x,o.z);if(fs.has(k))fail();fs.add(k);
    return {x:o.x,z:o.z,material:o.material};
  });
  const objects=v.objects.map(o=>{
    if(!exact(o,['id','catalogId','x','z','turns'])||typeof o.id!=='string'||!/^[a-z0-9-]{1,40}$/.test(o.id)||ids.has(o.id)||
      typeof o.catalogId!=='string'||!Object.hasOwn(LOT_CATALOG,o.catalogId)||!onLot(o.x,o.z)||!int(o.turns,0,3))fail();
    ids.add(o.id);
    const model=LOT_CATALOG[o.catalogId],own=new Set(),cells=[];
    for(let oz=0;oz<model.d;oz++)for(let ox=0;ox<model.w;ox++){
      const [rx,rz]=rotate(ox,oz,model.w,model.d,o.turns);
      const x=o.x+rx,z=o.z+rz,k=key(x,z);
      if(!onLot(x,z)||occupied.has(k)||reserved.has(k))fail();
      occupied.add(k);own.add(k);cells.push([x,z]);
    }
    for(const [x,z] of cells){
      if(own.has(key(x+1,z))&&ws.has(edge('v',x+1,z)))fail();
      if(own.has(key(x,z+1))&&ws.has(edge('h',x,z+1)))fail();
    }
    const [rx,rz]=rotate(...model.slot,model.w,model.d,o.turns),x=o.x+rx,z=o.z+rz,k=key(x,z);
    if(!onLot(x,z)||occupied.has(k)||reserved.has(k))fail();
    // The standing tile must have an unobstructed edge toward its own object.
    const back=[[x,z-1,'h',x,z],[x+1,z,'v',x+1,z],[x,z+1,'h',x,z+1],[x-1,z,'v',x,z]][o.turns];
    if(!own.has(key(back[0],back[1]))||ws.has(edge(back[2],back[3],back[4])))fail();
    reserved.add(k);
    return {id:o.id,catalogId:o.catalogId,x:o.x,z:o.z,turns:o.turns};
  });
  walls.sort((a,b)=>a.axis.localeCompare(b.axis)||a.z-b.z||a.x-b.x);
  surfaces.sort((a,b)=>a.z-b.z||a.x-b.x);
  objects.sort((a,b)=>a.id.localeCompare(b.id));
  return {format:LOT_VERSION,catalog:LOT_CATALOG_VERSION,width:w,depth:d,tileMetres:TILE_METRES,walls,floors:surfaces,objects};
}
export const writeLot=lot=>JSON.stringify(readLot(lot),null,2);
export function findLotRooms(input){
  const lot=readLot(input),{width:w,depth:d}=lot;
  const walls=new Set(lot.walls.map(o=>edge(o.axis,o.x,o.z)));
  const ids=Array(w*d).fill(-1);
  const index=(x,z)=>z*w+x;
  function flood(seeds,id){
    const queue=[];
    function visit(x,z){
      if(x<0||z<0||x>=w||z>=d||ids[index(x,z)]!==-1)return;
      ids[index(x,z)]=id;queue.push([x,z]);
    }
    for(const [x,z] of seeds)visit(x,z);
    for(let i=0;i<queue.length;i++){
      const [x,z]=queue[i];
      if(!walls.has(edge('v',x,z)))visit(x-1,z);
      if(!walls.has(edge('v',x+1,z)))visit(x+1,z);
      if(!walls.has(edge('h',x,z)))visit(x,z-1);
      if(!walls.has(edge('h',x,z+1)))visit(x,z+1);
    }
  }
  const outside=[];
  for(let x=0;x<w;x++){
    if(!walls.has(edge('h',x,0)))outside.push([x,0]);
    if(!walls.has(edge('h',x,d)))outside.push([x,d-1]);
  }
  for(let z=0;z<d;z++){
    if(!walls.has(edge('v',0,z)))outside.push([0,z]);
    if(!walls.has(edge('v',w,z)))outside.push([w-1,z]);
  }
  flood(outside,0);
  let rooms=0;
  for(let z=0;z<d;z++)for(let x=0;x<w;x++)if(ids[index(x,z)]<0)flood([[x,z]],++rooms);
  return {width:w,depth:d,rooms,ids};
}

// Data-only path preview. On this unit-cost, four-neighbor grid BFS gives the
// same shortest length as A*. A renderer still owns continuous body clearance.
export function planLotAction(input,start,needs){
  const lot=readLot(input),{width:w,depth:d}=lot;
  const onLot=(x,z)=>int(x,0,w-1)&&int(z,0,d-1);
  if(!onLot(start?.x,start?.z))return null;
  const occupied=new Set(),walls=new Set(lot.walls.map(o=>edge(o.axis,o.x,o.z)));
  const candidates=lot.objects.map(o=>{
    const m=LOT_CATALOG[o.catalogId];
    for(let z=0;z<m.d;z++)for(let x=0;x<m.w;x++){
      const [rx,rz]=rotate(x,z,m.w,m.d,o.turns);occupied.add(key(o.x+rx,o.z+rz));
    }
    const [rx,rz]=rotate(...m.slot,m.w,m.d,o.turns);
    return {objectId:o.id,catalogId:o.catalogId,action:m.action,goal:{x:o.x+rx,z:o.z+rz},ads:m.needs};
  });
  const first=key(start.x,start.z);
  if(occupied.has(first))return null;
  const queue=[{x:start.x,z:start.z}],parents=new Map([[first,null]]),distances=new Map([[first,0]]);
  for(let i=0;i<queue.length;i++){
    const {x,z}=queue[i],from=key(x,z);
    for(const [nx,nz,wall] of [[x+1,z,edge('v',x+1,z)],[x-1,z,edge('v',x,z)],[x,z+1,edge('h',x,z+1)],[x,z-1,edge('h',x,z)]]){
      const to=key(nx,nz);
      if(!onLot(nx,nz)||parents.has(to)||occupied.has(to)||walls.has(wall))continue;
      parents.set(to,from);distances.set(to,distances.get(from)+1);queue.push({x:nx,z:nz});
    }
  }
  const needValue=(stage,value)=>Number.isFinite(value)?Math.max(0,Math.min(100,value)):stage==='stress'?0:100;
  const viable=candidates.flatMap(o=>{
    const target=key(o.goal.x,o.goal.z);
    if(!distances.has(target))return [];
    const utility=Object.entries(o.ads).reduce((sum,[k,ad])=>{
      const n=needValue(k,needs?.[k]);
      return sum+Math.abs(ad)*(k==='stress'?n:100-n)/100;
    },0);
    const distance=distances.get(target)*lot.tileMetres;
    const score=utility-distance*1.5;
    return score>0?[{...o,target,score,distance}]:[];
  }).sort((a,b)=>b.score-a.score||a.distance-b.distance||a.objectId.localeCompare(b.objectId));
  const best=viable[0];
  if(!best)return null;
  const path=[];
  for(let k=best.target;k!==null;k=parents.get(k)){
    const [x,z]=k.split(',').map(Number);path.push({x,z});
  }
  path.reverse();
  return {objectId:best.objectId,catalogId:best.catalogId,action:best.action,path,distanceMetres:best.distance,score:best.score};
}
