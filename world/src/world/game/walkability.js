/**
 * TGG Walkability Supervisor.
 *
 * Geometry loading is not proof that a room is playable. This module audits an
 * interior with the same numbers the runtime uses:
 *
 *  - the player capsule (radius 0.42 m) against every wall and prop collider,
 *  - walkable ground surfaces (family homes used to publish only `y`, so the
 *    surface index was empty and the solver fell back to y = 0),
 *  - a grid route through the actual openings, then a simulated walk along that
 *    route with `stepFoot`, in both directions.
 *
 * It also reports doorway clearances and finds a safe recovery point for the
 * Unstuck action. Nothing here changes a save or disables collision.
 */
import {
  FOOT,
  blockedByCapsule,
  buildSurfaceIndex,
  groundAt,
  stepFoot,
} from './foot-physics.js';

export const WALKABILITY_VERSION = 1;

/** Extra room either side of the capsule: an opening narrower than this is reported. */
export const DOOR_SAFETY_CLEARANCE = 0.2;

/** Grounds authored with `y` before the surface index required `top`. */
export function normaliseGrounds(grounds = []) {
  return (grounds || []).map((surface) => ({
    ...surface,
    top: Number.isFinite(surface.top) ? surface.top : Number(surface.y) || 0,
  }));
}

const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX;
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * Openings in one room edge.
 *
 * A wall is a collider crossing the edge line. Project every such collider onto
 * the edge axis, merge the spans, and whatever is left inside the room span is
 * an opening. `passable` compares the width with the capsule diameter plus the
 * safety clearance.
 */
export function edgeOpenings(edge, colliders, radius = FOOT.radius) {
  const vertical = edge.axis === 'x';
  const line = edge.at;
  const from = edge.from;
  const to = edge.to;
  const spans = [];
  for (const box of colliders || []) {
    // A wall that starts above head height is a storey above, not a doorway
    // obstruction: the courtyard door is still 1.6 m wide under the new floor.
    const bottom = box.y ?? box.minY ?? 0;
    if (bottom >= 2.0) continue;
    if (vertical) {
      if (line < box.minX - 0.35 || line > box.maxX + 0.35) continue;
      spans.push([Math.max(from, box.minZ), Math.min(to, box.maxZ)]);
    } else {
      if (line < box.minZ - 0.35 || line > box.maxZ + 0.35) continue;
      spans.push([Math.max(from, box.minX), Math.min(to, box.maxX)]);
    }
  }
  const merged = spans
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0])
    .reduce((list, span) => {
      const last = list[list.length - 1];
      if (last && span[0] <= last[1] + 1e-6) last[1] = Math.max(last[1], span[1]);
      else list.push([...span]);
      return list;
    }, []);
  const gaps = [];
  let cursor = from;
  for (const [a, b] of merged) {
    if (a - cursor > 0.05) gaps.push({ from: cursor, to: a, width: a - cursor });
    cursor = Math.max(cursor, b);
  }
  if (to - cursor > 0.05) gaps.push({ from: cursor, to, width: to - cursor });
  const minimum = radius * 2 + DOOR_SAFETY_CLEARANCE;
  return gaps.map((gap) => ({ ...gap, minimum, passable: gap.width >= minimum }));
}

/** Every room edge that touches another room, so only real partitions are audited. */
export function interiorEdges(rooms = []) {
  const edges = [];
  const add = (edge) => {
    if (!edges.some((row) => row.room === edge.room && row.axis === edge.axis && row.at === edge.at
      && row.from === edge.from && row.to === edge.to)) edges.push(edge);
  };
  rooms.forEach((room) => {
    add({ room: room.id, axis: 'x', at: room.minX, from: room.minZ, to: room.maxZ });
    add({ room: room.id, axis: 'x', at: room.maxX, from: room.minZ, to: room.maxZ });
    add({ room: room.id, axis: 'z', at: room.minZ, from: room.minX, to: room.maxX });
    add({ room: room.id, axis: 'z', at: room.maxZ, from: room.minX, to: room.maxX });
  });
  return edges;
}

/** Doorway audit for a room list. Only openings wide enough to walk are doors. */
export function doorwayReport({ rooms = [], colliders = [], radius = FOOT.radius } = {}) {
  const doors = [];
  for (const edge of interiorEdges(rooms)) {
    for (const gap of edgeOpenings(edge, colliders, radius)) {
      // 0.5 m slivers are wall returns, not doorways.
      if (gap.width < 0.5) continue;
      doors.push({
        room: edge.room,
        axis: edge.axis,
        at: edge.at,
        from: gap.from,
        to: gap.to,
        width: Number(gap.width.toFixed(2)),
        passable: gap.passable,
      });
    }
  }
  return {
    doors,
    narrow: doors.filter((door) => !door.passable),
    minimum: Number((radius * 2 + DOOR_SAFETY_CLEARANCE).toFixed(2)),
  };
}

/** The nearest free, grounded point to (x, z), or null if the room is solid. */
export function safeSpot({
  colliders = [],
  surfaces = null,
  x = 0,
  z = 0,
  feetY = 0,
  radius = FOOT.radius,
  maxRadius = 8,
} = {}) {
  const free = (px, pz) => {
    if (blockedByCapsule(colliders, px, pz, feetY, { radius })) return false;
    if (!surfaces) return true;
    const probe = groundAt(surfaces, px, pz, { feetY: feetY + FOOT.stepHeight });
    return probe ? probe.top : true;
  };
  if (free(x, z)) return { x, z, moved: 0, found: true };
  for (let ring = 0.25; ring <= maxRadius; ring += 0.25) {
    const steps = Math.max(8, Math.round((Math.PI * 2 * ring) / 0.3));
    for (let i = 0; i < steps; i += 1) {
      const angle = (i / steps) * Math.PI * 2;
      const px = x + Math.cos(angle) * ring;
      const pz = z + Math.sin(angle) * ring;
      if (free(px, pz)) return { x: Number(px.toFixed(2)), z: Number(pz.toFixed(2)), moved: ring, found: true };
    }
  }
  return { x, z, moved: 0, found: false };
}

const snapFree = (free, x, z, reach = 1.6) => {
  if (free(x, z)) return { x, z };
  for (let ring = 0.2; ring <= reach; ring += 0.2) {
    const steps = Math.max(8, Math.round((Math.PI * 2 * ring) / 0.25));
    for (let i = 0; i < steps; i += 1) {
      const angle = (i / steps) * Math.PI * 2;
      const px = x + Math.cos(angle) * ring;
      const pz = z + Math.sin(angle) * ring;
      if (free(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
};

/**
 * Grid route through the free cells of an interior.
 *
 * The grid is deliberately conservative (a cell is only walkable when the full
 * capsule fits), so a route proves clearance rather than grazing a corner.
 */
export function planRoute({ colliders = [], surfaces = null, start, goal, bounds, radius = FOOT.radius, cell = 0.2 } = {}) {
  const area = bounds || {
    minX: Math.min(start.x, goal.x) - 3,
    maxX: Math.max(start.x, goal.x) + 3,
    minZ: Math.min(start.z, goal.z) - 3,
    maxZ: Math.max(start.z, goal.z) + 3,
  };
  const cols = Math.ceil((area.maxX - area.minX) / cell) + 1;
  const rows = Math.ceil((area.maxZ - area.minZ) / cell) + 1;
  const free = (x, z) => {
    if (blockedByCapsule(colliders, x, z, 0, { radius })) return false;
    if (!surfaces) return true;
    return !!groundAt(surfaces, x, z, { feetY: FOOT.stepHeight });
  };
  const index = (ix, iz) => iz * cols + ix;
  const pointAt = (ix, iz) => ({ x: area.minX + ix * cell, z: area.minZ + iz * cell });
  const freeAtCell = (ix, iz) => ix >= 0 && iz >= 0 && ix < cols && iz < rows
    && free(area.minX + ix * cell, area.minZ + iz * cell);
  // Snap to a free *cell centre*, not just a free arbitrary point: a point can
  // be free while the cell it rounds into is blocked, which made a reachable
  // room report "no walkable route".
  const cellFor = (point) => {
    const ix = clamp(Math.round((point.x - area.minX) / cell), 0, cols - 1);
    const iz = clamp(Math.round((point.z - area.minZ) / cell), 0, rows - 1);
    if (freeAtCell(ix, iz)) return { ix, iz };
    for (let ring = 1; ring <= 12; ring += 1) {
      for (let dx = -ring; dx <= ring; dx += 1) {
        for (let dz = -ring; dz <= ring; dz += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          if (freeAtCell(ix + dx, iz + dz)) return { ix: ix + dx, iz: iz + dz };
        }
      }
    }
    return null;
  };
  const startCell = cellFor(start);
  const goalCell = cellFor(goal);
  if (!startCell) return { ok: false, reason: 'spawn is inside a solid', points: [] };
  if (!goalCell) return { ok: false, reason: 'goal unreachable', points: [] };
  const from = pointAt(startCell.ix, startCell.iz);
  const to = pointAt(goalCell.ix, goalCell.iz);
  const queue = [index(startCell.ix, startCell.iz)];
  const cameFrom = new Int32Array(cols * rows).fill(-1);
  cameFrom[queue[0]] = queue[0];
  let found = -1;
  const goalIndex = index(goalCell.ix, goalCell.iz);
  for (let head = 0; head < queue.length && found < 0; head += 1) {
    const current = queue[head];
    if (current === goalIndex) {
      found = current;
      break;
    }
    const ix = current % cols;
    const iz = Math.floor(current / cols);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ix + dx;
      const nz = iz + dz;
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
      const next = index(nx, nz);
      if (cameFrom[next] !== -1) continue;
      if (!free(area.minX + nx * cell, area.minZ + nz * cell)) continue;
      cameFrom[next] = current;
      queue.push(next);
    }
  }
  if (found < 0) return { ok: false, reason: 'no walkable route', points: [] };
  const cells = [];
  for (let cursor = found; ; cursor = cameFrom[cursor]) {
    cells.push(cursor);
    if (cursor === cameFrom[cursor]) break;
  }
  cells.reverse();
  const raw = cells.map((id) => ({
    x: area.minX + (id % cols) * cell,
    z: area.minZ + Math.floor(id / cols) * cell,
  }));
  // Keep every fourth cell plus the goal: enough to follow, cheap to simulate.
  const points = raw.filter((_, i) => i % 4 === 0 || i === raw.length - 1);
  points[points.length - 1] = { x: to.x, z: to.z };
  return { ok: true, points, from, to };
}

/** Walk the planned points with the real capsule solver. */
export function simulateRoute({ points = [], colliders = [], surfaces = null, start, speed = 2.6, maxSeconds = 45 } = {}) {
  let state = { x: start.x, y: 0, z: start.z, vy: 0, grounded: true };
  const ticks = Math.round(maxSeconds * 60);
  let cursor = 0;
  let stalled = 0;
  let last = { x: state.x, z: state.z };
  for (let tick = 0; tick < ticks; tick += 1) {
    if (cursor >= points.length) return { ok: true, x: state.x, y: state.y, z: state.z, ticks: tick };
    const point = points[cursor];
    const dx = point.x - state.x;
    const dz = point.z - state.z;
    const distance = Math.hypot(dx, dz);
    // Tight arrival radius: a loose 0.3 m skipped the first stair tread's centre
    // and let the walker pass under the whole flight at ground level.
    if (distance < 0.12) {
      cursor += 1;
      continue;
    }
    state = stepFoot(state, { dirX: dx / distance, dirZ: dz / distance, speed }, {
      colliders,
      surfaces,
      floorY: 0,
    }, 1 / 60);
    if (Math.hypot(state.x - last.x, state.z - last.z) < 0.001) stalled += 1;
    else stalled = 0;
    last = { x: state.x, z: state.z };
    if (stalled > 120) {
      return { ok: false, reason: 'stalled against a solid', x: state.x, y: state.y, z: state.z, ticks: tick, blocked: blockedByCapsule(colliders, state.x, state.z, state.y)?.tag || null };
    }
  }
  return { ok: false, reason: 'timeout', x: state.x, y: state.y, z: state.z, ticks };
}

/**
 * Full report: valid spawn, narrow doorways, and real walks from the spawn to
 * every room and back. `rooms` is the scene's own room list.
 */
export function auditWalkability({
  colliders = [],
  grounds = [],
  spawn,
  rooms = [],
  radius = FOOT.radius,
  cell = 0.2,
} = {}) {
  const surfaces = buildSurfaceIndex(normaliseGrounds(grounds));
  const banned = spawn ? blockedByCapsule(colliders, spawn.x, spawn.z, 0, { radius }) : null;
  const spawnGround = spawn ? groundAt(surfaces, spawn.x, spawn.z, { feetY: FOOT.stepHeight }) : null;
  const bounds = rooms.length
    ? {
        minX: Math.min(...rooms.map((room) => room.minX)) - 1,
        maxX: Math.max(...rooms.map((room) => room.maxX)) + 1,
        minZ: Math.min(...rooms.map((room) => room.minZ)) - 1,
        maxZ: Math.max(...rooms.map((room) => room.maxZ)) + 1,
      }
    : undefined;
  const findings = [];
  if (banned) findings.push({ kind: 'spawn-inside-solid', tag: banned.tag || 'solid' });
  if (spawn && !spawnGround) findings.push({ kind: 'spawn-off-ground' });

  const walks = [];
  for (const room of rooms) {
    const target = {
      x: room.spawn?.x ?? (room.minX + room.maxX) / 2,
      z: room.spawn?.z ?? (room.minZ + room.maxZ) / 2,
    };
    const route = planRoute({ colliders, surfaces, start: spawn, goal: target, bounds, radius, cell });
    if (!route.ok) {
      findings.push({ kind: 'unreachable-room', room: room.id, reason: route.reason });
      walks.push({ room: room.id, outbound: false, inbound: false });
      continue;
    }
    const outbound = simulateRoute({ points: route.points, colliders, surfaces, start: spawn });
    const inboundRoute = planRoute({ colliders, surfaces, start: route.to, goal: spawn, bounds, radius, cell });
    const inbound = inboundRoute.ok
      ? simulateRoute({ points: inboundRoute.points, colliders, surfaces, start: route.to })
      : { ok: false, reason: inboundRoute.reason };
    if (!outbound.ok) findings.push({ kind: 'blocked-route', room: room.id, direction: 'outbound', reason: outbound.reason });
    if (!inbound.ok) findings.push({ kind: 'blocked-route', room: room.id, direction: 'inbound', reason: inbound.reason });
    walks.push({ room: room.id, outbound: outbound.ok, inbound: inbound.ok, ticks: outbound.ticks });
  }

  const doorways = doorwayReport({ rooms, colliders, radius });
  doorways.narrow.forEach((door) => findings.push({ kind: 'narrow-doorway', room: door.room, width: door.width, minimum: doorways.minimum }));

  return {
    version: WALKABILITY_VERSION,
    spawn: spawn ? { ...spawn, blockedBy: banned?.tag || null, grounded: !!spawnGround } : null,
    doorways,
    walks,
    findings,
    ok: findings.length === 0,
  };
}
