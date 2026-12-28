// Pure draft state; no storage or live scene mutations.
export function createPlacementEditor(rooms, {grid=.25}={}) {
  if (!Number.isFinite(grid)||grid<=0) throw new Error('Invalid grid');
  const bounds = new Map(rooms.map(r=>[r.id,{...r}]));
  let items=[], past=[], future=[];
  const copy = a=>a.map(v=>({...v}));
  const snap = v=>Math.round(v/grid)*grid;
  const rect = v=>({x:v.x,z:v.z,w:v.rotation%180===0?v.w:v.d,d:v.rotation%180===0?v.d:v.w});
  const overlaps=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2-1e-8&&Math.abs(a.z-b.z)<(a.d+b.d)/2-1e-8;
  function put(raw) {
    if (!raw || typeof raw.id!=='string'||!raw.id||typeof raw.catalogId!=='string'||![raw.x,raw.z,raw.w,raw.d,raw.rotation].every(Number.isFinite)||raw.w<=0||raw.d<=0||raw.rotation%90!==0) return {ok:false,reason:'invalid'};
    const v={id:raw.id,catalogId:raw.catalogId,roomId:raw.roomId,x:snap(raw.x),z:snap(raw.z),w:raw.w,d:raw.d,rotation:((raw.rotation%360)+360)%360};
    const r=bounds.get(v.roomId), a=rect(v);
    if(!r||a.x-a.w/2<r.minX||a.x+a.w/2>r.maxX||a.z-a.d/2<r.minZ||a.z+a.d/2>r.maxZ) return {ok:false,reason:'boundary'};
    if(items.some(b=>b.id!==v.id&&overlaps(a,rect(b)))) return {ok:false,reason:'collision'};
    commit([...items.filter(b=>b.id!==v.id),v]); return {ok:true,item:{...v}};
  }
  function commit(next){past.push(copy(items));if(past.length>100)past.shift();items=next;future=[];}
  return {put,remove(id){if(!items.some(v=>v.id===id))return false;commit(items.filter(v=>v.id!==id));return true;},undo(){if(!past.length)return false;future.push(copy(items));items=past.pop();return true;},redo(){if(!future.length)return false;past.push(copy(items));items=future.pop();return true;},snapshot(){return copy(items);}};
}
