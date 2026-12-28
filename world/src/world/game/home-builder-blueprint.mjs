export function createBlueprint(propertyId, rooms) {
  if(typeof propertyId !== 'string'||!propertyId) throw new Error('Invalid property');
  return {version:1,propertyId,rooms:rooms.map(r=>({...r})),furniture:[],devices:[],surfaces:[]};
}
export function setSimulatedDevice(draft,id,on) {
  if(typeof id!=='string'||!id||typeof on!=='boolean') throw new Error('Invalid device');
  return {...draft,devices:[...draft.devices.filter(d=>d.id!==id),{id,on}]};
}
export function encodeBlueprint(draft) {
  if(draft.version!==1||typeof draft.propertyId!=='string'||!['rooms','furniture','devices','surfaces'].every(k=>Array.isArray(draft[k]))) throw new Error('Invalid blueprint');
  return JSON.stringify(draft);
}
// Import is a draft only. Live placement must be independently revalidated.
export function decodeBlueprint(text) {
  if(typeof text!=='string'||text.length>2000000) throw new Error('Invalid blueprint size');
  const draft=JSON.parse(text);
  encodeBlueprint(draft);
  return draft;
}
