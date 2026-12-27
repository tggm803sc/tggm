/**
 * Door exits: one contract for every interior a player can walk out of.
 *
 * An interior used to leave the scene only through an E prompt, which is how the
 * family home ended up with porch geometry and no city behind its front door.
 * A `doorExit` is a line across an open doorway plus the scene and standing spot
 * it leads to. The session executes it when the walker crosses the line.
 *
 * The shape is deliberately separate from a venue's `exit` ring: that is a point
 * with a radius that raises a prompt, and the two must never be confused. This
 * module is pure data and geometry, so a scene builder can declare an exit and a
 * test can validate it without a renderer.
 */

export const DOOR_EXIT_KIND = 'door-line';
/** The player's capsule radius, used to reject doorways the body cannot pass. */
export const DOOR_PLAYER_RADIUS = 0.42;

/**
 * Normalise an exit declaration.
 *
 * `axis: 'z'` is a threshold on z (a door in a north or south wall) with a width
 * on x. `axis: 'x'` is the same rotated for an east or west wall.
 */
export function defineDoorExit({
  from = null,
  to = null,
  axis = 'z',
  direction = 1,
  z = null,
  x = null,
  minX = null,
  maxX = null,
  minZ = null,
  maxZ = null,
  spawn = null,
  event = null,
  label = '',
} = {}) {
  const exit = {
    kind: DOOR_EXIT_KIND,
    from,
    to,
    axis: axis === 'x' ? 'x' : 'z',
    event,
    label,
    spawn: spawn ? { ...spawn } : null,
  };
  if (direction === -1) exit.direction = -1;
  if (exit.axis === 'x') {
    exit.x = Number(x);
    exit.minZ = Number(minZ);
    exit.maxZ = Number(maxZ);
  } else {
    exit.z = Number(z);
    exit.minX = Number(minX);
    exit.maxX = Number(maxX);
  }
  return Object.freeze(exit);
}

export function isDoorExit(value) {
  return Boolean(value && value.kind === DOOR_EXIT_KIND);
}

/** The walkable width of the opening, in metres. */
export function doorExitWidth(exit) {
  if (!isDoorExit(exit)) return 0;
  return exit.axis === 'x' ? exit.maxZ - exit.minZ : exit.maxX - exit.minX;
}

/**
 * Has the walker crossed the door line?
 *
 * Only an on-foot body can leave through a door: a car crossing the same line
 * must never be swallowed by a building.
 */
export function crossedDoorExit(exit, point, mode = 'foot') {
  if (!isDoorExit(exit) || mode !== 'foot' || !point) return false;
  if (exit.axis === 'x') {
    if (!Number.isFinite(exit.x)) return false;
    return (exit.direction === -1 ? point.x <= exit.x : point.x >= exit.x) && point.z >= exit.minZ && point.z <= exit.maxZ;
  }
  if (!Number.isFinite(exit.z)) return false;
  return (exit.direction === -1 ? point.z <= exit.z : point.z >= exit.z) && point.x >= exit.minX && point.x <= exit.maxX;
}

/**
 * Everything wrong with an exit declaration, as a list a test can assert empty.
 *
 * `bounds` is the scene the door is in, `targetBounds` the scene it leads to and
 * `colliders` the target scene's solids. Radius checks use the player capsule,
 * not a guessed clearance.
 */
export function validateDoorExit(
  exit,
  { bounds = null, targetBounds = null, colliders = [], radius = DOOR_PLAYER_RADIUS } = {},
) {
  const problems = [];
  if (!isDoorExit(exit)) return ['not a door exit'];
  if (!exit.to || !String(exit.to).startsWith('scene-')) problems.push('no target scene');
  if (exit.to && exit.from && exit.to === exit.from) problems.push('exit targets its own scene');
  if (!exit.spawn || !Number.isFinite(exit.spawn.x) || !Number.isFinite(exit.spawn.z)) {
    problems.push('no usable spawn');
  }
  const width = doorExitWidth(exit);
  if (!(width >= radius * 2 + 0.2)) {
    problems.push(`doorway ${width.toFixed(2)} m is narrower than the player capsule`);
  }
  if (bounds) {
    const insideBounds = exit.axis === 'x'
      ? Number.isFinite(exit.x) && exit.x >= bounds.minX && exit.x <= bounds.maxX
        && exit.minZ >= bounds.minZ && exit.maxZ <= bounds.maxZ
      : Number.isFinite(exit.z) && exit.z >= bounds.minZ && exit.z <= bounds.maxZ
        && exit.minX >= bounds.minX && exit.maxX <= bounds.maxX;
    if (!insideBounds) problems.push('exit line is outside its own scene bounds');
  }
  if (targetBounds && exit.spawn) {
    const { x, z } = exit.spawn;
    if (x < targetBounds.minX || x > targetBounds.maxX || z < targetBounds.minZ || z > targetBounds.maxZ) {
      problems.push('spawn is outside the target scene bounds');
    }
  }
  if (exit.spawn && colliders.length) {
    const { x, z } = exit.spawn;
    const blocked = colliders.some((box) => {
      if (!box || !Number.isFinite(box.minX) || !Number.isFinite(box.minZ)) return false;
      const top = Number.isFinite(Number(box.top)) ? Number(box.top) : Number(box.maxY);
      // A kerb, a rug or a step is floor, not an obstruction.
      if (Number.isFinite(top) && top <= 0.25) return false;
      return x > box.minX - radius && x < box.maxX + radius && z > box.minZ - radius && z < box.maxZ + radius;
    });
    if (blocked) problems.push('spawn is inside a solid in the target scene');
  }
  return problems;
}
