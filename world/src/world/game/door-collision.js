/**
 * Door-state collision.
 *
 * A door is a leaf on a hinge: when it is shut it fills the opening and is solid,
 * when it is open it lies along the wall and the opening is passable. Modelling
 * that as a rotating segment (and its world AABB) keeps one rule for vehicles and
 * interiors, and lets the foot solver treat a door exactly like any other box.
 *
 * `open` is 0..1 of the leaf's travel, so a door caught half-way is still an
 * obstacle until it has cleared the opening.
 */

export const DOOR_VERSION = 1;

/** Below this fraction of travel the leaf still blocks the opening. */
export const DOOR_SOLID_BELOW = 0.35;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * The leaf's world footprint.
 *
 * The hinge is the pivot; `width` is the leaf length, `heading` is the wall's
 * facing (0 = the leaf runs along +x when shut). At `open = 1` the leaf is
 * perpendicular to the wall, i.e. rotated by `swing` radians (default 100°).
 */
export function doorLeafFootprint({
  hingeX = 0,
  hingeZ = 0,
  width = 1,
  thickness = 0.08,
  heading = 0,
  swing = Math.PI * 0.55,
  open = 0,
  hingeSide = 1,
} = {}) {
  const amount = clamp(Number(open) || 0, 0, 1);
  const angle = heading + amount * swing * (hingeSide < 0 ? -1 : 1);
  const dirX = Math.cos(angle);
  const dirZ = Math.sin(angle);
  const endX = hingeX + dirX * width;
  const endZ = hingeZ + dirZ * width;
  // A thin quad around the leaf segment: its AABB is the box the solver reads.
  const pad = Math.max(0.02, thickness / 2);
  return {
    minX: Math.min(hingeX, endX) - pad,
    maxX: Math.max(hingeX, endX) + pad,
    minZ: Math.min(hingeZ, endZ) - pad,
    maxZ: Math.max(hingeZ, endZ) + pad,
    minY: 0,
    maxY: 2.2,
    tag: 'door',
  };
}

/** Doors that are shut enough to be solid, as solver boxes. */
export function doorPanels(doors = [], { solidBelow = DOOR_SOLID_BELOW } = {}) {
  return doors
    .filter((door) => door && clamp(Number(door.open) || 0, 0, 1) < solidBelow)
    .map((door) => ({
      ...doorLeafFootprint(door),
      tag: `door:${door.id || 'door'}`,
      doorId: door.id || null,
    }));
}

/** Read a door's state from a 0..1 amount or a boolean. */
export function normaliseDoorOpen(value) {
  if (typeof value === 'boolean') return value ? 1 : 0;
  return clamp(Number(value) || 0, 0, 1);
}

/**
 * A door passes a point when the leaf does not block it. Used by acceptance to
 * prove the opening (not the leaf) is passable.
 */
export function doorBlocksPoint(door, x, z, { radius = 0.42, solidBelow = DOOR_SOLID_BELOW } = {}) {
  const open = normaliseDoorOpen(door?.open);
  if (open >= solidBelow) return false;
  const box = doorLeafFootprint(door);
  return x + radius > box.minX && x - radius < box.maxX && z + radius > box.minZ && z - radius < box.maxZ;
}
