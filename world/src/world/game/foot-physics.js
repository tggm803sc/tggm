/**
 * On-foot physics for the Living City.
 *
 * The runtime's on-foot solver was a 2D circle push-out: the player was pinned to
 * `y = 0` while the pavement top sits at 0.22 m, collisions ignored height, and a
 * frame hitch moved the capsule in one jump that a thin wall could miss. This
 * module replaces that with the pieces a walker actually needs, in plain maths so
 * it can be tested without a renderer:
 *
 *  - a vertical capsule (radius + height) against axis-aligned boxes,
 *  - swept movement in substeps, so a long frame cannot tunnel a wall,
 *  - ground probing over walkable surfaces (road, footway, apron, interior floor),
 *  - step-up over a kerb, step-down onto the road, gravity and landing,
 *  - slope limits and controlled depenetration when a solid appears on top of the
 *    player (a closing door, a moving car).
 *
 * The world is data: `colliders` are `{minX,maxX,minZ,maxZ,minY?,maxY?}` and
 * `surfaces` are `{minX,maxX,minZ,maxZ,top,slope?}`. Nothing here touches three.js.
 */

import { exitLeaf, leafCapsuleOverlap } from './door-collision.js';

export const FOOT_PHYSICS_VERSION = 2;

export const FOOT = Object.freeze({
  radius: 0.42,
  height: 1.78,
  /** A kerb is 0.22 m and an apron 0.25 m; 0.32 clears both without climbing walls. */
  stepHeight: 0.32,
  /** Walking off a kerb drops instead of snapping, so the feet stay on the ground. */
  stepDown: 0.3,
  /** tan(35°): anything steeper is a slope you slide off, not a ramp you climb. */
  slopeLimit: 0.7,
  gravity: 22,
  /** Never move more than this in one collision pass (m). */
  maxSubstep: 0.12,
  /** Depth below the surface that still counts as standing on it. */
  snapDepth: 0.02,
  depenetrationPasses: 3,
});

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/** Ground surfaces as a uniform grid, so a probe is a handful of boxes, not thousands. */
export function buildSurfaceIndex(surfaces = [], { cell = 8 } = {}) {
  const list = (surfaces || []).filter((surface) => surface
    && Number.isFinite(surface.minX) && Number.isFinite(surface.maxX)
    && Number.isFinite(surface.minZ) && Number.isFinite(surface.maxZ)
    && Number.isFinite(surface.top));
  const grid = new Map();
  const key = (ix, iz) => `${ix}:${iz}`;
  list.forEach((surface, index) => {
    for (let ix = Math.floor(surface.minX / cell); ix <= Math.floor(surface.maxX / cell); ix += 1) {
      for (let iz = Math.floor(surface.minZ / cell); iz <= Math.floor(surface.maxZ / cell); iz += 1) {
        const bucket = grid.get(key(ix, iz));
        if (bucket) bucket.push(index);
        else grid.set(key(ix, iz), [index]);
      }
    }
  });
  return { surfaces: list, grid, cell, bounds: surfaceBounds(list) };
}

function surfaceBounds(list) {
  if (!list.length) return null;
  return {
    minX: Math.min(...list.map((surface) => surface.minX)),
    maxX: Math.max(...list.map((surface) => surface.maxX)),
    minZ: Math.min(...list.map((surface) => surface.minZ)),
    maxZ: Math.max(...list.map((surface) => surface.maxZ)),
  };
}

/**
 * The walkable height under a point.
 *
 * `feetY` is the current foot height: a surface may only be stepped onto when it
 * is within `stepHeight` of the feet and not steeper than the limit. The highest
 * qualifying surface wins, so a footway over a ground plane resolves to the
 * footway rather than the plane below it.
 */
export function groundAt(index, x, z, { feetY = Infinity, stepHeight = FOOT.stepHeight, slopeLimit = FOOT.slopeLimit } = {}) {
  if (!index || !index.surfaces?.length) return null;
  const ix = Math.floor(x / index.cell);
  const iz = Math.floor(z / index.cell);
  const bucket = index.grid.get(`${ix}:${iz}`);
  if (!bucket) return null;
  let best = null;
  for (const id of bucket) {
    const surface = index.surfaces[id];
    if (x < surface.minX || x > surface.maxX || z < surface.minZ || z > surface.maxZ) continue;
    const slope = Number(surface.slope) || 0;
    const climbing = surface.top > feetY + 0.001;
    if (climbing && slope > slopeLimit) continue;
    if (surface.top > feetY + stepHeight + 1e-6) continue;
    if (!best || surface.top > best.top) best = surface;
  }
  if (!best) return null;
  return { top: best.top, surface: best };
}

/** A solid is anything tall enough to be a wall at these feet, if it is still solid. */
export function blockedByCapsule(boxes, x, z, feetY, { radius = FOOT.radius, height = FOOT.height, stepHeight = FOOT.stepHeight } = {}) {
  for (const box of boxes || []) {
    if (box.solid === false) continue;
    const minY = Number.isFinite(box.minY) ? box.minY : -Infinity;
    const maxY = Number.isFinite(box.maxY) ? box.maxY : Infinity;
    // Below the feet is a floor, above the head is a ceiling.
    if (maxY <= feetY + stepHeight + 1e-6) continue;
    if (minY >= feetY + height) continue;
    if (x + radius <= box.minX || x - radius >= box.maxX) continue;
    if (z + radius <= box.minZ || z - radius >= box.maxZ) continue;
    if (box.footLeaf && !leafCapsuleOverlap(box.footLeaf,x,z,radius)) continue;
    return box;
  }
  return null;
}

/** Push a capsule out of any solid it is standing inside (a door closing on it). */
export function depenetrate(boxes, x, z, feetY, options = {}) {
  const radius = options.radius ?? FOOT.radius;
  let nextX = x;
  let nextZ = z;
  for (let pass = 0; pass < FOOT.depenetrationPasses; pass += 1) {
    const box = blockedByCapsule(boxes, nextX, nextZ, feetY, options);
    if (!box) return { x: nextX, z: nextZ, moved: pass > 0 };
    if (box.footLeaf) {
      const point=exitLeaf(box.footLeaf,nextX,nextZ,radius);
      nextX=point.x;nextZ=point.z;
      continue;
    }
    // Leave through the nearest face rather than the middle of the box.
    const left = nextX + radius - box.minX;
    const right = box.maxX - (nextX - radius);
    const back = nextZ + radius - box.minZ;
    const front = box.maxZ - (nextZ - radius);
    const smallest = Math.min(left, right, back, front);
    if (smallest === left) nextX = box.minX - radius - 1e-4;
    else if (smallest === right) nextX = box.maxX + radius + 1e-4;
    else if (smallest === back) nextZ = box.minZ - radius - 1e-4;
    else nextZ = box.maxZ + radius + 1e-4;
  }
  return { x: nextX, z: nextZ, moved: true };
}

/**
 * Swept horizontal move.
 *
 * The travel is split into steps no longer than `maxSubstep`, and each step is
 * resolved one axis at a time so a blocked wall still allows a slide along it.
 * Substepping is what stops a 6 m/s sprint at a 30 fps hitch (20 cm) from passing
 * through a 12 cm fence post.
 */
export function moveCapsule(state, dx, dz, boxes, options = {}) {
  const maxSubstep = options.maxSubstep ?? FOOT.maxSubstep;
  const distance = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(distance / maxSubstep));
  const stepX = dx / steps;
  const stepZ = dz / steps;
  let x = state.x;
  let z = state.z;
  let blockedX = false;
  let blockedZ = false;
  for (let step = 0; step < steps; step += 1) {
    if (stepX) {
      if (!blockedByCapsule(boxes, x + stepX, z, state.y, options)) x += stepX;
      else blockedX = true;
    }
    if (stepZ) {
      if (!blockedByCapsule(boxes, x, z + stepZ, state.y, options)) z += stepZ;
      else blockedZ = true;
    }
  }
  return { x, z, steps, blockedX, blockedZ, blocked: blockedX || blockedZ };
}

/**
 * One fixed-timestep walk tick.
 *
 * `input` is `{ dirX, dirZ, speed }` in metres per second on the horizontal
 * plane. The returned state is a new object: callers can keep the last tick for a
 * soaked acceptance run and compare it against the previous one.
 */
export function stepFoot(state, input, world = {}, dt = 1 / 60) {
  const delta = clamp(Number(dt) || 0, 0, 0.1);
  const options = {
    radius: world.radius ?? FOOT.radius,
    height: world.height ?? FOOT.height,
    stepHeight: world.stepHeight ?? FOOT.stepHeight,
  };
  const boxes = world.colliders || [];
  const feetY = Number.isFinite(state.y) ? state.y : 0;
  let x = Number.isFinite(state.x) ? state.x : 0;
  let z = Number.isFinite(state.z) ? state.z : 0;

  // A solid that appears on top of the player (a car stopping on them) is pushed
  // out before movement, not left to jitter inside the box for a frame.
  const startSolid = blockedByCapsule(boxes, x, z, feetY, options);
  let depenetrated = false;
  if (startSolid) {
    const pushed = depenetrate(boxes, x, z, feetY, options);
    x = pushed.x;
    z = pushed.z;
    depenetrated = pushed.moved;
  }

  const speed = Number(input?.speed) || 0;
  const dirX = Number(input?.dirX) || 0;
  const dirZ = Number(input?.dirZ) || 0;
  const move = moveCapsule({ x, y: feetY, z }, dirX * speed * delta, dirZ * speed * delta, boxes, options);
  x = move.x;
  z = move.z;

  const index = world.surfaces || null;
  // groundAt already allows one stepHeight above the feet. Adding it here too
  // let the probe see ledges two steps up, pick one as "ground", then refuse to
  // climb it — which is how a staircase could shadow its own treads and how a
  // walker could stand under a roof it should have climbed onto.
  const probe = groundAt(index, x, z, {
    feetY,
    stepHeight: options.stepHeight ?? FOOT.stepHeight,
    slopeLimit: world.slopeLimit ?? FOOT.slopeLimit,
  });
  const groundTop = probe ? probe.top : (Number.isFinite(world.floorY) ? world.floorY : 0);

  let y = feetY;
  let vy = Number.isFinite(state.vy) ? state.vy : 0;
  let grounded = Boolean(state.grounded);
  let landed = false;

  const climb = groundTop - y;
  if (grounded) {
    if (climb > -FOOT.stepDown && climb <= (options.stepHeight ?? FOOT.stepHeight) + 1e-6) {
      // Step up a kerb, or follow the ground down a step.
      y = groundTop;
      vy = 0;
    } else if (climb <= -FOOT.stepDown) {
      // Walked off something taller than a step: fall to the surface below.
      grounded = false;
      vy = Math.min(0, vy);
    }
  }
  if (!grounded) {
    vy -= (world.gravity ?? FOOT.gravity) * delta;
    y += vy * delta;
    if (y <= groundTop) {
      y = groundTop;
      vy = 0;
      grounded = true;
      landed = true;
    }
  }

  // A floor the probe could not see (interior floor, platform edge) still owns the
  // player: never let the feet end below the authored floor.
  const floorY = Number.isFinite(world.floorY) ? world.floorY : -Infinity;
  if (y < floorY) {
    y = floorY;
    vy = 0;
    grounded = true;
  }

  return {
    x,
    y,
    z,
    vy,
    grounded,
    landed,
    depenetrated,
    groundTop,
    surface: probe?.surface?.kind || null,
    steps: move.steps,
    blockedX: move.blockedX,
    blockedZ: move.blockedZ,
    blocked: move.blocked,
  };
}

/** Animation follows collision-resolved movement, not held input. A collision
 * push or spawn correction is not a walking stride. Keep gameplay velocity
 * and the movement solver untouched; only the visual gait uses this value.
 */
export function footAnimationSpeed(before, after, dt, requestedSpeed, depenetrated = false) {
  const delta = clamp(Number(dt) || 0, 0, 0.1);
  if (depenetrated || delta <= 0 || !Number.isFinite(requestedSpeed) || requestedSpeed <= 0
      || ![before?.x, before?.z, after?.x, after?.z].every(Number.isFinite)) return 0;
  return Math.min(requestedSpeed, Math.hypot(after.x - before.x, after.z - before.z) / delta);
}
