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
  solidLeaf = false,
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
    ...(solidLeaf ? { footLeaf: { x:hingeX,z:hingeZ,dirX,dirZ,width,pad } } : {}),
  };
}

/** Doors that are shut enough to be solid, as solver boxes. */
export function doorPanels(doors = [], { solidBelow = DOOR_SOLID_BELOW } = {}) {
  return doors
    .filter((door) => door && (door.solidLeaf === true || clamp(Number(door.open) || 0, 0, 1) < solidBelow))
    .map((door) => ({
      ...doorLeafFootprint(door),
      tag: `door:${door.id || 'door'}`,
      doorId: door.id || null,
    }));
}

/** The visual leaf is a thin oriented rectangle, not its large diagonal AABB. */
export function leafCapsuleOverlap(leaf, x, z, radius) {
  const dx=x-leaf.x,dz=z-leaf.z;
  const along=dx*leaf.dirX+dz*leaf.dirZ;
  const across=-dx*leaf.dirZ+dz*leaf.dirX;
  const gapAlong=Math.max(0,-along,along-leaf.width);
  const gapAcross=Math.max(0,Math.abs(across)-leaf.pad);
  return gapAlong*gapAlong+gapAcross*gapAcross<radius*radius;
}

/** The fallback depenetration for an already-overlapping capsule uses the
 * nearest face of the real leaf, not a face of the empty broad-phase box. */
export function exitLeaf(leaf,x,z,radius) {
  const dx=x-leaf.x,dz=z-leaf.z;
  let along=dx*leaf.dirX+dz*leaf.dirZ;
  let across=-dx*leaf.dirZ+dz*leaf.dirX;
  const reach=radius+0.0001;
  const ends=[along+reach,leaf.width+reach-along,across+leaf.pad+reach,leaf.pad+reach-across];
  const nearest=ends.indexOf(Math.min(...ends));
  if(nearest===0) along=-reach;
  else if(nearest===1) along=leaf.width+reach;
  else if(nearest===2) across=-leaf.pad-reach;
  else across=leaf.pad+reach;
  return {x:leaf.x+along*leaf.dirX-across*leaf.dirZ,z:leaf.z+along*leaf.dirZ+across*leaf.dirX};
}

/** Move a physical passage leaf. Centre the approach sensor on the opening,
 * so either jamb works, and never close a door onto an occupied swing. */
export function advancePassageLeaf(door, focus, dt, radius=.42, allowOpen=true) {
  const open=normaliseDoorOpen(door.open);
  if (!focus || !Number.isFinite(focus.x) || !Number.isFinite(focus.z)) return open;
  const midX=door.hingeX+Math.cos(door.heading)*door.width/2;
  const midZ=door.hingeZ+Math.sin(door.heading)*door.width/2;
  const reach=(door.autoRadius??2.55)+(open>.85 ? .28 : 0);
  const requestedOpen=allowOpen&&Math.hypot(midX-focus.x,midZ-focus.z)<reach;
  const step=clamp(Number(dt)||0,0,.10)*4.65;
  if (requestedOpen) return Math.min(1,open+step);
  const next=Math.max(0,open-step);
  const samples=Math.max(1,Math.ceil((open-next)*door.swing*door.width/.08));
  for(let i=1;i<=samples;i++) {
    const leaf=doorLeafFootprint({...door,open:open+(next-open)*i/samples,solidLeaf:true}).footLeaf;
    if(leafCapsuleOverlap(leaf,focus.x,focus.z,radius+.06)) return open;
  }
  return next;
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
  if (open >= solidBelow && !door?.solidLeaf) return false;
  const box = doorLeafFootprint(door);
  if (box.footLeaf) return leafCapsuleOverlap(box.footLeaf,x,z,radius);
  return x + radius > box.minX && x - radius < box.maxX && z + radius > box.minZ && z - radius < box.maxZ;
}
