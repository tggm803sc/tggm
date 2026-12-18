// At a bend, the shared cross section bisects the two travel headings.
// Once the car crosses it, measure against the outgoing lane, not an
// infinite extension of the incoming lane beyond the pavement join.
export function crossedLaneJoin([x0,z0], [x1,z1], [x2,z2], {x,z}) {
  const before = Math.hypot(x1-x0,z1-z0);
  const after = Math.hypot(x2-x1,z2-z1);
  if (!before || !after) return false;
  const alongX = (x1-x0)/before + (x2-x1)/after;
  const alongZ = (z1-z0)/before + (z2-z1)/after;
  return (x-x1)*alongX + (z-z1)*alongZ >= 0;
}

export function laneOffset([x0,z0], [x1,z1], {x,z}) {
  return Math.abs((x-x0)*(z1-z0) - (z-z0)*(x1-x0)) / Math.hypot(x1-x0,z1-z0);
}
