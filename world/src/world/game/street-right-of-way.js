// Geometry shared by Chester's painted zebra, pedestrian path and brake line.
export const MAIN_CROSSING = Object.freeze({ x: 7, halfWidth: 2.42, nearZ: 5.58, farZ: 18.42 });
export const STOP_DWELL = 1.15;

/** Only react to an audible nearby horn or a car's actual forward approach. */
export function pedestrianDriverCue(pedestrian, driver, horn = false) {
  if (!Number.isFinite(driver?.x) || !Number.isFinite(driver?.z)) return null;
  const dx = pedestrian.x - driver.x, dz = pedestrian.z - driver.z;
  const distance = Math.hypot(dx, dz);
  if (distance > 15 || distance < 0.01) return null;
  const heading = Number.isFinite(driver.heading) ? driver.heading : 0;
  const sign = Math.sign(driver.speed || 1);
  const along = sign * (dx * Math.sin(heading) + dz * Math.cos(heading));
  const across = dx * Math.cos(heading) - dz * Math.sin(heading);
  if (horn) return { reason: 'horn', heading: Math.atan2(-dx, -dz) };
  if (Math.abs(driver.speed || 0) > 0.25 && along > 0 && along < 10 && Math.abs(across) < 3.2)
    return { reason: 'approaching-car', heading: Math.atan2(-dx, -dz) };
  return null;
}

// A yielding NPC behind the stop line is not an occupied crosswalk. Use
// real chassis boxes; the player's approaching vehicle is handled separately.
export function crossingOccupied(boxes, crossing = MAIN_CROSSING) {
  return boxes.some(box => box.minX < crossing.x + crossing.halfWidth &&
    box.maxX > crossing.x - crossing.halfWidth && box.minZ < crossing.farZ - 1.2 &&
    box.maxZ > crossing.nearZ + 1.2);
}

export function crossingBrakeGap(actor, crossing = MAIN_CROSSING) {
  if (actor.z < crossing.nearZ || actor.z > crossing.farZ) return Infinity;
  const line = crossing.x - actor.dir * (crossing.halfWidth + 1.2);
  const gap = (line - actor.x) * actor.dir - actor.halfLength;
  return gap < -0.045 ? Infinity : Math.max(0, gap);
}

export function stopSignReady(actor, stoppedAtLine, occupied, delta) {
  if (!stoppedAtLine) actor.stopWait = 0;
  else actor.stopWait = Math.min(STOP_DWELL, (actor.stopWait || 0) + delta);
  return actor.stopWait >= STOP_DWELL && !occupied;
}

/** The same corners and 3.2 m downstream offset as the city's zebra paint. */
export function districtCornerCrossing(intersection, xRoad, zRoad, side) {
  const x=intersection.x+side*(zRoad.w/2+3.2);
  return {id:'crossing-'+intersection.id+'-'+side,intersectionId:intersection.id, axis:'x', x, z:xRoad.z,
    nearZ:xRoad.z-xRoad.d/2-.7,farZ:xRoad.z+xRoad.d/2+.7,halfWidth:1.6};
}
