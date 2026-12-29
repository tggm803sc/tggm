// Keep the authored house interior and career furniture in house-local metres.
export const CHESTER_HOUSE_SETBACK = 17;
// House-local footprint of the finished living slab (not the porch or garage).
export const FAMILY_LIVING_SLAB = Object.freeze({minX:-9,maxX:9,minZ:-7,maxZ:7});
// West living-room addition; separate from the original rectangular slab so
// the street grass cutout never consumes the north side or the back yard.
export const FAMILY_LIVING_WING = Object.freeze({minX:-12,maxX:-9,minZ:3.5,maxZ:7});
// A rear bedroom addition leaves the original hall, backyard entrance and garage intact.
export const FAMILY_SISTER_ROOM = Object.freeze({id:'sister-bedroom',label:'Sister’s bedroom',minX:-4.6,maxX:-1.05,minZ:-11.1,maxZ:-7.15,floor:'#827b71'});
// More than one capsule diameter behind the rear addition, wholly inside the
// existing Stackhouse lot (rear lot edge = -20m in house-local coordinates).
export const FAMILY_BACKYARD_REAR_Z = -13.10;
export const FAMILY_BACKYARD_FENCE_INNER_Z = FAMILY_BACKYARD_REAR_Z + .06;
export const FAMILY_BACKYARD_LAWN = Object.freeze([
  [-9.2,FAMILY_SISTER_ROOM.minX-.15,FAMILY_BACKYARD_REAR_Z,-7.10],
  [FAMILY_SISTER_ROOM.minX-.15,FAMILY_SISTER_ROOM.maxX+.15,FAMILY_BACKYARD_REAR_Z,FAMILY_SISTER_ROOM.minZ-.15],
  [FAMILY_SISTER_ROOM.maxX+.15,4.35,FAMILY_BACKYARD_REAR_Z,-7.10],
  [8.25,9.2,FAMILY_BACKYARD_REAR_Z,-7.10],
  [4.35,8.25,FAMILY_BACKYARD_REAR_Z,-10.15],
].map(Object.freeze));
export const FAMILY_SISTER_PASSAGE = Object.freeze({x:-2.85,z:-7.15,width:1.65});
export const FAMILY_FINISHED_FLOOR_Y = .03;
export const FAMILY_PORCH_EXIT = Object.freeze({ x:0, z:10.8, heading:-Math.PI/2 });
export const FAMILY_FALLBACK_CAR = Object.freeze({ x:-5.6, z:9.6, heading:Math.PI/2 });
export const familyToChester = p => ({ ...p, z:p.z-CHESTER_HOUSE_SETBACK });
export const chesterToFamily = p => ({ ...p, z:p.z+CHESTER_HOUSE_SETBACK });

// House-local, inside the structural doorway, facing into the hall.
export const FAMILY_FOYER_ENTRY = Object.freeze({ x:0, z:5.35, heading:Math.PI });
