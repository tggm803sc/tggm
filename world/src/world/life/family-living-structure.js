/** Bounded authored living-room shells, in house-local metres. No mutable
 * global room state, arbitrary geometry, or user-supplied wall coordinates. */
export const LIVING_STRUCTURE_FORMAT='tgg.family-living-structure.v1';
export const LIVING_STRUCTURE_PRESETS=Object.freeze([
 Object.freeze({id:'wide',label:'Wide · 52.5 m²',minX:-12}),
 Object.freeze({id:'medium',label:'Medium · 47.25 m²',minX:-10.5}),
]);
export function livingStructurePlan(preset='wide'){
 const entry=LIVING_STRUCTURE_PRESETS.find(row=>row.id===preset);
 if(!entry)throw new RangeError('Invalid living structure preset');
 const wing=Object.freeze({minX:entry.minX,maxX:-9,minZ:3.5,maxZ:7});
 const width=wing.maxX-wing.minX,centerX=(wing.minX+wing.maxX)/2;
 return Object.freeze({id:entry.id,wing,area:(3-wing.minX)*3.5,
  lid:Object.freeze({width,height:.16,depth:3.95,x:centerX-.30,z:5.325}),
  roof:Object.freeze({x:centerX,z:5.25,width:width+.30,depth:3.8}),
  map:Object.freeze({x:centerX,z:5.25,w:width,d:3.5,label:'Living room addition'}),
  placement:Object.freeze({zoneMinX:wing.minX+.25,pocketMinX:wing.minX+.5,seatMinX:wing.minX+.42}),
 });
}
export function livingStructureRoom(rooms,preset='wide'){
 const plan=livingStructurePlan(preset);
 return rooms.map(room=>room.id==='living'?{...room,minX:plan.wing.minX}:room);
}
/** Fail closed for a shrink if anyone or any portable placement occupies the
 * removed strip. Inputs must already be in house-local metres. */
export function validateLivingStructureChange(preset,{player,occupied=[],placements=[]}={}){
 const plan=livingStructurePlan(preset),limit=plan.wing.minX;
 const inside=(x,z,r=.42)=>z+r>3.5&&z-r<7.15&&x-r<limit&&x+r>-12.3;
 const actorBlocked=[player,...occupied].filter(Boolean).some(at=>!Number.isFinite(at.x)||!Number.isFinite(at.z)||inside(at.x,at.z));
 const placementBlocked=placements.some(b=>![b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)||
  (b.minZ<7.15&&b.maxZ>3.5&&b.minX<limit+.05&&b.maxX>-12.3));
 return actorBlocked||placementBlocked?{ok:false,reason:'Keep Jordan, family and placed furniture clear of the removed wall strip.'}:{ok:true,plan};
}

export const livingPresetForMinX=minX=>LIVING_STRUCTURE_PRESETS.find(row=>row.minX===minX)?.id??null;
export function readLivingStructure(scene){
 const plan=(scene?.home??scene)?.livingStructure;
 return plan?livingStructurePlan(plan.id):livingStructurePlan();
}
