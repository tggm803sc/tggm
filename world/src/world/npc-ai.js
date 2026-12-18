/**
 * Living NPC behaviour for TGG World.
 *
 * Pure and deterministic: schedules, behaviour states, navigation, separation
 * and proximity conversations all live here so they can be regression-tested
 * without a renderer. The traffic layer only copies the result into meshes.
 */
import { resolveObstacles } from './driving.js';

export const NPC_STATE = {
  IDLE: 'idle',
  WALK: 'walk',
  TALK: 'talk',
  WORK: 'work',
};

export const NPC_STATES = Object.values(NPC_STATE);

const TAU = Math.PI * 2;

/** Pair conversations: how close, how long and how often. */
export const CONVERSATION_RADIUS = 3.4;
export const CONVERSATION_DURATION = 7;
export const CONVERSATION_COOLDOWN = 24;
export const CONVERSATION_MAX_PAIRS = 2;

export function conversationLine(citizen, offset = 0) {
  const pool = citizen?.barks?.length ? citizen.barks : ['Evening.'];
  return pool[((citizen?.barksSaid || 0) + offset) % pool.length];
}

/**
 * Where a citizen should be standing when the scene loads.
 *
 * Inside a work or idle window the crowd starts at its post instead of walking
 * in from the edge of the map, so the save hour, the sky and the crowd agree.
 * Walking windows still spread people evenly around their loop.
 */
export function initialRouteDistance(route = {}, hour = 12, index = 0) {
  const points = route.points || [];
  if (!points.length) return 0;
  const activity = activityAt(route.schedule || [], hour);
  const post = activity?.at || route.place;
  if (post && (activity.state === NPC_STATE.WORK || activity.state === NPC_STATE.IDLE)) {
    const projection = projectOnRoute(points, post);
    return projection.along + index * 0.7;
  }
  const length = routeLength(points);
  const count = Math.max(1, route.count || 1);
  return (length / count) * index;
}

/**
 * Pair nearby pedestrians into a short two-way conversation.
 *
 * Deterministic for a given clock so a reloaded city gossips the same way.
 * Conversations are shared objects: both citizens read the same turn list and
 * only the assigned speaker emits a subtitle line.
 */
export function planConversations(
  citizens = [],
  {
    now = 0,
    radius = CONVERSATION_RADIUS,
    cooldown = CONVERSATION_COOLDOWN,
    chance = 0.45,
    maxPairs = CONVERSATION_MAX_PAIRS,
    duration = CONVERSATION_DURATION,
    player = null,
    playerRadius = 2.6,
  } = {},
) {
  const pairs = [];
  const ordered = citizens.filter(Boolean).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const charged = new Set();
  for (const citizen of ordered) {
    if (citizen.conversation && now >= citizen.conversation.until) citizen.conversation = null;
    if (citizen.conversation) {
      charged.add(citizen);
      continue;
    }
    if (now - (citizen.chattedAt ?? -Infinity) < cooldown) charged.add(citizen);
    if (player && citizen.position && Math.hypot(player.x - citizen.position.x, player.z - citizen.position.z) <= playerRadius) {
      charged.add(citizen);
    }
  }

  for (let i = 0; i < ordered.length && pairs.length < maxPairs; i += 1) {
    const a = ordered[i];
    if (charged.has(a) || !a.position) continue;
    for (let j = i + 1; j < ordered.length; j += 1) {
      const b = ordered[j];
      if (charged.has(b) || !b.position) continue;
      const gap = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
      if (gap > radius) continue;
      if (chance < 1 && hashSeed(`${a.id}>${b.id}@${Math.floor(now)}`) / 4294967296 > chance) continue;
      const conversation = {
        members: { [a.id]: b.id, [b.id]: a.id },
        startedAt: now,
        until: now + duration,
        turnIndex: 0,
        turns: [
          { at: now + 0.25, speakerId: a.id, line: conversationLine(a, 0) },
          { at: now + 2.4, speakerId: b.id, line: conversationLine(b, 1) },
          { at: now + 4.4, speakerId: a.id, line: conversationLine(a, 2) },
        ],
      };
      a.conversation = conversation;
      b.conversation = conversation;
      a.chattedAt = now;
      b.chattedAt = now;
      a.state = NPC_STATE.TALK;
      b.state = NPC_STATE.TALK;
      charged.add(a);
      charged.add(b);
      pairs.push({ a: a.id, b: b.id });
      break;
    }
  }
  return pairs;
}

export function wrapHour(hour) {
  const value = Number(hour);
  if (!Number.isFinite(value)) return 0;
  return ((value % 24) + 24) % 24;
}

export function hashSeed(value) {
  const text = String(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Small deterministic RNG so two runs of the same city behave identically. */
export function createRng(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

/**
 * Which schedule window covers this hour. Windows may wrap midnight
 * (20 → 2 means “from 20:00 until 02:00”).
 */
export function activityAt(schedule = [], hour) {
  const h = wrapHour(hour);
  for (const entry of schedule) {
    const from = wrapHour(entry.from);
    const to = wrapHour(entry.to);
    const inside = from <= to ? h >= from && h < to : h >= from || h < to;
    if (inside) return entry;
  }
  return schedule[0] || { state: NPC_STATE.WALK, label: 'Out walking' };
}

/** Lateral separation force from nearby citizens (no division by zero). */
export function separationFor(position, others = [], radius = 1.15) {
  let x = 0;
  let z = 0;
  for (const other of others) {
    if (!other || other.position === position) continue;
    const dx = position.x - other.position.x;
    const dz = position.z - other.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance === 0 || distance >= radius) continue;
    const push = (radius - distance) / radius;
    x += (dx / distance) * push;
    z += (dz / distance) * push;
  }
  return { x, z };
}

/** Closest point on a closed route, with the distance along it. */
export function projectOnRoute(points = [], point = { x: 0, z: 0 }) {
  if (!points.length) return { x: point.x, z: point.z, along: 0 };
  let best = { x: points[0].x, z: points[0].z, along: 0, gap: Infinity };
  let travelled = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (length * length)));
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    const gap = Math.hypot(point.x - x, point.z - z);
    if (gap < best.gap) best = { x, z, along: travelled + length * t, gap };
    travelled += length;
  }
  return best;
}

/** Soft circular avoidance so nobody stands in the moving van. */
function avoidVan(position, van, radius = 2.4) {
  if (!van) return position;
  const dx = position.x - van.x;
  const dz = position.z - van.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= radius || distance < 0.001) return position;
  const push = (radius - distance) / distance;
  return { x: position.x + dx * push, z: position.z + dz * push };
}

function settle(position, van, obstacles, radius = 0.38) {
  const clear = avoidVan(position, van);
  return resolveObstacles({ x: clear.x, z: clear.z, speed: 0 }, obstacles, radius);
}

function moveToward(citizen, target, speed, delta, obstacles, others, radius = 0.4) {
  const dx = target.x - citizen.position.x;
  const dz = target.z - citizen.position.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.2) return false;
  const step = Math.min(speed * delta, distance);
  const base = {
    x: citizen.position.x + (dx / distance) * step,
    z: citizen.position.z + (dz / distance) * step,
  };
  const push = separationFor(base, others);
  const resolved = resolveObstacles(
    { x: base.x + push.x * 0.6, z: base.z + push.z * 0.6, speed: 0 },
    obstacles,
    radius,
  );
  citizen.position.x = resolved.x;
  citizen.position.z = resolved.z;
  citizen.yaw = Math.atan2(dx, dz);
  return true;
}

/**
 * One behaviour tick for a citizen.
 *
 * @returns {{state: string, greeting: {speaker: string, line: string} | null}}
 */
export function stepCitizen(
  citizen,
  { delta = 0, hour = 12, player = null, van = null, others = [], obstacles = [], talkRadius = 2.4, now = 0, speedScale = 1 } = {},
) {
  const dt = Math.min(Math.max(Number(delta) || 0, 0), 0.1);
  // People walk a little faster when it rains; the traffic layer derives this
  // from the weather, so the crowd and the sky agree.
  const pace = Math.min(2, Math.max(0.5, Number(speedScale) || 1));
  const activity = activityAt(citizen.schedule, hour);
  const nearby = others.filter((other) => other !== citizen);
  let greeting = null;

  // Player proximity wins over the schedule: people look up when you get close.
  const toPlayer = player ? Math.hypot(player.x - citizen.position.x, player.z - citizen.position.z) : Infinity;
  if (player && toPlayer <= talkRadius) {
    if (citizen.conversation) {
      // Walking up to two people ends their chat; the partner releases on its
      // next tick because the shared deadline has passed.
      citizen.conversation.until = Math.min(citizen.conversation.until, now);
      citizen.conversation = null;
    }
    citizen.state = NPC_STATE.TALK;
    citizen.yaw = Math.atan2(player.x - citizen.position.x, player.z - citizen.position.z);
    citizen.stateTime += dt;
    if (now - citizen.talkedAt > 14 && citizen.barks?.length) {
      const line = citizen.barks[citizen.barksSaid % citizen.barks.length];
      citizen.barksSaid += 1;
      citizen.talkedAt = now;
      greeting = { speaker: citizen.name, line };
    }
    return { state: citizen.state, greeting };
  }

  // Two pedestrians talking to each other: hold position, face the partner
  // and emit one subtitle line per scheduled turn.
  if (citizen.conversation) {
    const chat = citizen.conversation;
    const partnerId = chat.members?.[citizen.id];
    const partner = nearby.find((other) => other.id === partnerId);
    if (!partner || now >= chat.until) {
      citizen.conversation = null;
    } else {
      citizen.state = NPC_STATE.TALK;
      citizen.stateTime += dt;
      const dx = partner.position.x - citizen.position.x;
      const dz = partner.position.z - citizen.position.z;
      if (Math.hypot(dx, dz) > 0.001) citizen.yaw = Math.atan2(dx, dz);
      citizen.position = settle(citizen.position, van, obstacles);
      const turn = chat.turns[chat.turnIndex];
      if (turn && turn.speakerId === citizen.id && now >= turn.at) {
        chat.turnIndex += 1;
        citizen.barksSaid += 1;
        citizen.talkedAt = now;
        greeting = { speaker: citizen.name, line: turn.line, listener: partner.name };
      }
      return { state: citizen.state, greeting };
    }
  }

  if (activity.state === NPC_STATE.WORK || activity.state === NPC_STATE.IDLE) {
    const base = activity.at || citizen.anchor || citizen.position;
    // Each worker stands a little off the exact door point so a shift crowd
    // forms a group of people rather than one overlapping body.
    const anchor = citizen.standOffset
      ? { x: base.x + citizen.standOffset.x, z: base.z + citizen.standOffset.z }
      : base;
    citizen.state = activity.state;
    citizen.stateTime += dt;
    citizen.anchorPoint = anchor;
    const toAnchor = Math.hypot(anchor.x - citizen.position.x, anchor.z - citizen.position.z);
    if (toAnchor > 0.35) {
      // Use the sidewalk route as a network: walk it to the door's approach,
      // then step the last few metres, instead of cutting through the building.
      const approach = citizen.route?.length ? projectOnRoute(citizen.route, anchor) : null;
      const toApproach = approach ? Math.hypot(citizen.position.x - approach.x, citizen.position.z - approach.z) : 0;
      if (approach && toApproach > 1.5 && toAnchor > 3) {
        const length = citizen.routeLength || 1;
        let deltaAlong = (((approach.along - citizen.distance) % length) + length) % length;
        if (deltaAlong > length / 2) deltaAlong -= length;
        const step = Math.sign(deltaAlong) * Math.min(Math.abs(deltaAlong), citizen.speed * pace * dt);
        citizen.distance = (((citizen.distance + step) % length) + length) % length;
        const point = sampleRoute(citizen.route, citizen.distance);
        const resolved = settle({ x: point.x, z: point.z }, van, obstacles);
        citizen.position.x = resolved.x;
        citizen.position.z = resolved.z;
        citizen.yaw = point.heading + (step < 0 ? Math.PI : 0);
      } else {
        moveToward(citizen, anchor, citizen.speed * 0.85 * pace, dt, obstacles, nearby);
      }
    } else if (!van) {
      // Small idle sway so a standing crowd is not a wax museum.
      citizen.yaw = (citizen.baseYaw || 0) + Math.sin((now + citizen.seed) * 0.25) * 0.35;
    }
    citizen.position = settle(citizen.position, van, obstacles);
    return { state: citizen.state, greeting };
  }

  citizen.state = NPC_STATE.WALK;
  citizen.stateTime += dt;
  if (!citizen.route?.length) return { state: citizen.state, greeting };

  const length = citizen.routeLength || 1;
  citizen.distance = (citizen.distance + citizen.speed * pace * dt) % length;
  const point = sampleRoute(citizen.route, citizen.distance);
  const candidate = { x: point.x, z: point.z };
  const push = separationFor(candidate, nearby);
  const resolved = settle({ x: candidate.x + push.x * 0.5, z: candidate.z + push.z * 0.5 }, van, obstacles);
  citizen.position.x = resolved.x;
  citizen.position.z = resolved.z;
  citizen.yaw = point.heading;
  citizen.baseYaw = point.heading;
  return { state: citizen.state, greeting };
}

export function routeLength(points = []) {
  let total = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

export function sampleRoute(points = [], distance = 0) {
  if (!points.length) return { x: 0, z: 0, heading: 0 };
  const total = routeLength(points);
  if (total === 0) return { x: points[0].x, z: points[0].z, heading: 0 };
  let remaining = ((distance % total) + total) % total;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const segment = Math.hypot(b.x - a.x, b.z - a.z);
    if (remaining <= segment || i === points.length - 1) {
      const t = segment === 0 ? 0 : remaining / segment;
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        heading: Math.atan2(b.x - a.x, b.z - a.z) % TAU,
      };
    }
    remaining -= segment;
  }
  return { x: points[0].x, z: points[0].z, heading: 0 };
}

/** Build a citizen from a pedestrian route plus a persistent identity. */
export function createCitizen({
  id,
  name,
  role = 'Local',
  route = [],
  speed = 1.2,
  distance = 0,
  schedule = [],
  barks = [],
  anchor = null,
  seed = 1,
}) {
  const start = route.length ? sampleRoute(route, distance) : { x: anchor?.x ?? 0, z: anchor?.z ?? 0, heading: 0 };
  const citizen = {
    id,
    name,
    role,
    route,
    routeLength: routeLength(route),
    speed,
    distance,
    schedule,
    barks,
    seed: hashSeed(`${id}:${seed}`),
    rng: createRng(`${id}:${seed}`),
    state: NPC_STATE.WALK,
    stateTime: 0,
    position: { x: start.x, z: start.z },
    anchor: anchor || (route[0] ? { x: route[0].x, z: route[0].z } : { x: 0, z: 0 }),
    yaw: start.heading,
    baseYaw: start.heading,
    standOffset: {
      x: Math.cos((hashSeed(`${id}:stand`) % 360) * (Math.PI / 180)) * 0.55,
      z: Math.sin((hashSeed(`${id}:stand`) % 360) * (Math.PI / 180)) * 0.55,
    },
    talkedAt: -Infinity,
    chattedAt: -Infinity,
    conversation: null,
    barksSaid: 0,
  };
  return citizen;
}

/** Read-only snapshot for HUD, tests and the debug hook. */
export function citizenSnapshot(citizen) {
  return {
    id: citizen.id,
    name: citizen.name,
    role: citizen.role,
    state: citizen.state,
    position: { x: Number(citizen.position.x.toFixed(2)), z: Number(citizen.position.z.toFixed(2)) },
    yaw: Number(citizen.yaw.toFixed(2)),
    conversation: citizen.conversation
      ? {
          partnerId: citizen.conversation.members?.[citizen.id] || null,
          until: Number(citizen.conversation.until.toFixed(2)),
        }
      : null,
  };
}
