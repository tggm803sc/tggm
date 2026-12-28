// Export draft room slabs to Unreal coordinates (centimetres, Z up).
// Three.js X east, Z south maps to Unreal X south, Y east.
export function exportUnrealRooms(draft){
 if(draft?.version!==1||typeof draft.propertyId!=='string'||!Array.isArray(draft.rooms))throw new Error('Invalid blueprint');
 const ids=new Set();
 const rooms=draft.rooms.map(r=>{
  if(typeof r.id!=='string'||ids.has(r.id)||![r.minX,r.maxX,r.minZ,r.maxZ].every(Number.isFinite)||r.maxX<=r.minX||r.maxZ<=r.minZ)throw new Error('Invalid room');
  ids.add(r.id);
  return {id:r.id,centerCm:{x:(r.minZ+r.maxZ)*50,y:(r.minX+r.maxX)*50,z:-6},sizeCm:{x:(r.maxZ-r.minZ)*100,y:(r.maxX-r.minX)*100,z:12},floorColor:r.floor??'#808080'};
 });
 return {schema:'tgg.home.unreal.rooms.v1',propertyId:draft.propertyId,units:'cm',upAxis:'Z',rooms};
}
