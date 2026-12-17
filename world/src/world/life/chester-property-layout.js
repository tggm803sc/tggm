// Keep the authored house interior and career furniture in house-local metres.
export const CHESTER_HOUSE_SETBACK = 17;
export const FAMILY_PORCH_EXIT = Object.freeze({ x:0, z:10.8, heading:-Math.PI/2 });
export const FAMILY_FALLBACK_CAR = Object.freeze({ x:-5.6, z:9.6, heading:Math.PI/2 });
export const familyToChester = p => ({ ...p, z:p.z-CHESTER_HOUSE_SETBACK });
export const chesterToFamily = p => ({ ...p, z:p.z+CHESTER_HOUSE_SETBACK });

// House-local, inside the structural doorway, facing into the hall.
export const FAMILY_FOYER_ENTRY = Object.freeze({ x:0, z:5.35, heading:Math.PI });
