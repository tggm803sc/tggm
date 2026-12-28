export function editRoom(rooms, raw, lot, grid=.25) {
  if(!Number.isFinite(grid)||grid<=0||!raw||typeof raw.id!=='string'||!raw.id)return {ok:false,reason:'invalid'};
  const keys=['minX','maxX','minZ','maxZ'];
  if(!lot||!keys.every(k=>Number.isFinite(raw[k])&&Number.isFinite(lot[k])))return {ok:false,reason:'invalid'};
  const room={...raw};
  for(const k of keys)room[k]=Math.round(raw[k]/grid)*grid;
  if(room.maxX-room.minX<1||room.maxZ-room.minZ<1)return {ok:false,reason:'minimum-size'};
  if(room.minX<lot.minX||room.maxX>lot.maxX||room.minZ<lot.minZ||room.maxZ>lot.maxZ)return {ok:false,reason:'lot-boundary'};
  if(rooms.some(r=>r.id!==room.id&&room.minX<r.maxX&&room.maxX>r.minX&&room.minZ<r.maxZ&&room.maxZ>r.minZ))return {ok:false,reason:'room-overlap'};
  return {ok:true,rooms:[...rooms.filter(r=>r.id!==room.id).map(r=>({...r})),room]};
}
