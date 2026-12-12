/**
 * TGG Motion Engine — reusable animation infrastructure.
 *
 * Plain numbers in, plain numbers out. No three.js, no DOM, no timers, no
 * randomness: every function is deterministic and runs headless, so the same
 * code drives the game runtime, Character Studio and Creative Universe.
 *
 * What it provides
 * ----------------
 * - Motion states (idle, walk, run, turn, stop, sit, stand, enter, exit) and a
 *   validated transition table. `validateTransition()` answers allowed/rejected
 *   with a reason string, and `canTransition()` is the pair-wise check used by
 *   tests and by the runtime before it starts a clip.
 * - Two-bone analytic IK (arms and legs) with a pole vector, an unreachable
 *   clamp and a `reached` flag. Arm/leg lengths come from the skeleton, the
 *   target from gameplay (grip, toe contact, ground).
 * - Clip blending with normalised weights; positions lerp, rotations nlerp,
 *   weights always sum to 1.
 * - Foot placement over uneven ground: sample the ground under the foot, then
 *   solve the leg to the ankle above it, so the sole follows a kerb line.
 * - Collision-aware transitions: a target state declares the clearance it
 *   needs, and a blocker closer than that rejects the transition with a reason.
 * - Retargeting between skeletons of different proportions: bone directions are
 *   preserved and lengths follow the destination skeleton.
 * - A mobile detail tier (joint budget, update stride) so the same engine runs
 *   on a low-end phone without a second code path.
 *
 * Conventions
 * -----------
 * A vector is `{ x, y, z }`. A pose is `{ bones: { name: { position, rotation } } }`
 * where `rotation` is a quaternion `{ x, y, z, w }` and both are optional.
 * Ground is either a number, a sampler `(x, z) => number`, or a height grid
 * `{ heights, width, cell, originX, originZ }`.
 */

export const MOTION_STATES = Object.freeze({
  IDLE: 'idle',
  WALK: 'walk',
  RUN: 'run',
  TURN: 'turn',
  STOP: 'stop',
  SIT: 'sit',
  STAND: 'stand',
  ENTER: 'enter',
  EXIT: 'exit',
});

export const STATE_LIST = Object.freeze(Object.values(MOTION_STATES));

/**
 * Transition table.
 *
 * `clearance` is the free space the target state needs in metres; `speed` is
 * the speed band (m/s) the source state must be inside; `blend` is the default
 * cross-fade seconds; `instant` states cut instead of blending (a seat entry
 * must not slide through the door).
 */
export const TRANSITIONS = Object.freeze({
  idle: {
    walk: { clearance: 0.35, speed: [0, 0.6], blend: 0.18 },
    run: { clearance: 1.2, speed: [0, 0.6], blend: 0.14 },
    turn: { clearance: 0.3, speed: [0, 0.4], blend: 0.12 },
    sit: { clearance: 0.45, speed: [0, 0.2], blend: 0.3 },
    enter: { clearance: 0.9, speed: [0, 0.2], blend: 0, instant: true },
  },
  walk: {
    idle: { clearance: 0.2, speed: [0, 2.4], blend: 0.18 },
    run: { clearance: 1.2, speed: [0.8, 2.6], blend: 0.14 },
    turn: { clearance: 0.3, speed: [0, 2.0], blend: 0.1 },
    stop: { clearance: 0.2, speed: [0, 2.4], blend: 0.16 },
    sit: { clearance: 0.45, speed: [0, 0.4], blend: 0.3 },
    enter: { clearance: 0.9, speed: [0, 0.4], blend: 0, instant: true },
  },
  run: {
    walk: { clearance: 0.35, speed: [0, 6], blend: 0.14 },
    stop: { clearance: 0.3, speed: [0, 6], blend: 0.2 },
    turn: { clearance: 0.45, speed: [0, 6], blend: 0.12 },
    idle: { clearance: 0.2, speed: [0, 0.4], blend: 0.2 },
  },
  turn: {
    idle: { clearance: 0.2, speed: [0, 1], blend: 0.12 },
    walk: { clearance: 0.35, speed: [0, 2.4], blend: 0.12 },
    run: { clearance: 1.2, speed: [0, 2.4], blend: 0.14 },
    stop: { clearance: 0.2, speed: [0, 2.4], blend: 0.12 },
  },
  stop: {
    idle: { clearance: 0.2, speed: [0, 0.4], blend: 0.2 },
    walk: { clearance: 0.35, speed: [0, 0.4], blend: 0.18 },
    turn: { clearance: 0.3, speed: [0, 0.4], blend: 0.12 },
    sit: { clearance: 0.45, speed: [0, 0.2], blend: 0.3 },
    enter: { clearance: 0.9, speed: [0, 0.2], blend: 0, instant: true },
  },
  sit: {
    stand: { clearance: 0.6, speed: [0, 0.2], blend: 0.35 },
    exit: { clearance: 0.9, speed: [0, 0.2], blend: 0, instant: true },
  },
  stand: {
    idle: { clearance: 0.2, speed: [0, 0.2], blend: 0.25 },
    walk: { clearance: 0.35, speed: [0, 0.6], blend: 0.2 },
  },
  enter: {
    sit: { clearance: 0.45, speed: [0, 0.2], blend: 0.2 },
  },
  exit: {
    stand: { clearance: 0.5, speed: [0, 0.2], blend: 0.2 },
    idle: { clearance: 0.2, speed: [0, 0.2], blend: 0.2 },
  },
});

/** Detail tiers. `jointBudget` is how many bones are posed per update. */
export const DETAIL_TIERS = Object.freeze({
  high: { jointBudget: 64, updateStride: 1, blendSamples: 4 },
  balanced: { jointBudget: 32, updateStride: 2, blendSamples: 3 },
  low: { jointBudget: 16, updateStride: 3, blendSamples: 2 },
});

export function detailTier(id = 'high') {
  return DETAIL_TIERS[id] || DETAIL_TIERS.high;
}

/** Should this tier run an update on frame `frame`? */
export function shouldUpdate(tier, frame) {
  const stride = Math.max(1, tier?.updateStride || 1);
  return frame % stride === 0;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function vec(x = 0, y = 0, z = 0) {
  return { x, y, z };
}

function add(a, b) {
  return vec(a.x + b.x, a.y + b.y, a.z + b.z);
}

function sub(a, b) {
  return vec(a.x - b.x, a.y - b.y, a.z - b.z);
}

function scale(a, s) {
  return vec(a.x * s, a.y * s, a.z * s);
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a, b) {
  return vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
}

function length(a) {
  return Math.sqrt(dot(a, a));
}

function normalize(a) {
  const len = length(a);
  if (len < 1e-12) return vec(0, 0, 0);
  return scale(a, 1 / len);
}

/* ------------------------------------------------------------ transitions */

/**
 * Can we go from `from` to `to` right now?
 *
 * Returns `{ allowed, reason, blend, instant, clearance, speed }`. A rejected
 * transition always carries a reason, so the runtime can log it instead of
 * silently dropping input.
 */
export function validateTransition(from, to, { speed = 0, blockerDistance = Infinity } = {}) {
  if (!STATE_LIST.includes(from)) {
    return { allowed: false, reason: `unknown source state: ${from}` };
  }
  if (!STATE_LIST.includes(to)) {
    return { allowed: false, reason: `unknown target state: ${to}` };
  }
  if (from === to) {
    return { allowed: false, reason: `already in ${to}` };
  }
  const rule = TRANSITIONS[from]?.[to];
  if (!rule) {
    return { allowed: false, reason: `no transition ${from} -> ${to}` };
  }
  const [minSpeed, maxSpeed] = rule.speed;
  if (speed < minSpeed - 1e-9) {
    return { allowed: false, reason: `speed ${speed} below ${to} band ${minSpeed}-${maxSpeed}` };
  }
  if (speed > maxSpeed + 1e-9) {
    return { allowed: false, reason: `speed ${speed} above ${to} band ${minSpeed}-${maxSpeed}` };
  }
  if (blockerDistance < rule.clearance) {
    return {
      allowed: false,
      reason: `blocked: ${to} needs ${rule.clearance} m, blocker at ${Number(blockerDistance).toFixed(2)} m`,
    };
  }
  return {
    allowed: true,
    reason: 'ok',
    blend: rule.blend,
    instant: Boolean(rule.instant),
    clearance: rule.clearance,
    speed: rule.speed,
  };
}

/** Pair-wise check used by the acceptance tests over the whole table. */
export function canTransition(from, to) {
  const rule = TRANSITIONS[from]?.[to];
  if (!rule) return { allowed: false, reason: `no transition ${from} -> ${to}` };
  return { allowed: true, reason: 'ok', blend: rule.blend, instant: Boolean(rule.instant) };
}

/**
 * A small runtime state machine around the table. Deterministic: it advances
 * only on `step()` with an explicit dt.
 */
export function createMotionMachine({ state = MOTION_STATES.IDLE } = {}) {
  return {
    state,
    timeInState: 0,
    blend: 0,
    history: [state],
  };
}

export function stepMachine(machine, { desired, speed = 0, blockerDistance = Infinity, dt = 0 } = {}) {
  const decision = validateTransition(machine.state, desired, { speed, blockerDistance });
  if (decision.allowed) {
    machine.state = desired;
    machine.timeInState = 0;
    machine.blend = decision.blend;
    machine.history.push(desired);
  } else {
    machine.timeInState += Math.max(0, dt);
    machine.blend = Math.max(0, machine.blend - Math.max(0, dt));
  }
  return decision;
}

/* ------------------------------------------------------------------- IK */

/**
 * Analytic two-bone IK.
 *
 * `root` is the hip/shoulder, `target` the ankle/hand, `pole` the direction the
 * joint should bend towards. Lengths are the two bone lengths. When the target
 * is out of reach the chain straightens towards it and `clamped` is true; when
 * it is reachable the end lands on the target to floating-point precision.
 */
export function solveTwoBoneIK({ root, target, pole = vec(0, 0, 1), lengthA, lengthB }) {
  if (!(lengthA > 0) || !(lengthB > 0)) {
    throw new Error('solveTwoBoneIK needs two positive bone lengths');
  }
  const toTarget = sub(target, root);
  const rawDistance = length(toTarget);
  const minReach = Math.abs(lengthA - lengthB);
  const maxReach = lengthA + lengthB;
  const distance = clamp(rawDistance, minReach + 1e-9, maxReach - 1e-9);
  const direction = rawDistance > 1e-9 ? scale(toTarget, 1 / rawDistance) : vec(0, -1, 0);

  // Distance along the root->target axis to the joint, from the cosine rule.
  const along = (lengthA * lengthA - lengthB * lengthB + distance * distance) / (2 * distance);
  const height = Math.sqrt(Math.max(0, lengthA * lengthA - along * along));

  // Bend plane: the pole projected perpendicular to the axis.
  let bend = sub(pole, scale(direction, dot(pole, direction)));
  if (length(bend) < 1e-9) {
    const fallback = Math.abs(direction.y) > 0.9 ? vec(0, 0, 1) : vec(0, 1, 0);
    bend = sub(fallback, scale(direction, dot(fallback, direction)));
  }
  bend = normalize(bend);

  const mid = add(add(root, scale(direction, along)), scale(bend, height));
  const end = add(root, scale(direction, distance));
  return {
    root,
    mid,
    end,
    reached: Math.abs(rawDistance - distance) < 1e-9,
    clamped: rawDistance > maxReach + 1e-9 || rawDistance < minReach - 1e-9,
    distance: rawDistance,
  };
}

/* -------------------------------------------------------------- blending */

function quat(x = 0, y = 0, z = 0, w = 1) {
  return { x, y, z, w };
}

function nlerpQuat(a, b, t) {
  // Shortest path, then normalise: cheaper than slerp and stable for the small
  // angles a cross-fade covers.
  let sign = 1;
  const d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  if (d < 0) sign = -1;
  const x = a.x + (b.x * sign - a.x) * t;
  const y = a.y + (b.y * sign - a.y) * t;
  const z = a.z + (b.z * sign - a.z) * t;
  const w = a.w + (b.w * sign - a.w) * t;
  const len = Math.hypot(x, y, z, w) || 1;
  return quat(x / len, y / len, z / len, w / len);
}

/** Normalise blend weights so they sum to 1; zero input becomes a single pose. */
export function normalizeWeights(clips) {
  const total = clips.reduce((sum, clip) => sum + Math.max(0, Number(clip.weight) || 0), 0);
  if (!(total > 0)) {
    return clips.map((clip, index) => ({ ...clip, weight: index === 0 ? 1 : 0 }));
  }
  return clips.map((clip) => ({ ...clip, weight: Math.max(0, Number(clip.weight) || 0) / total }));
}

/**
 * Blend named poses.
 *
 * Each clip is `{ name, weight, pose }`. Positions average linearly, rotations
 * nlerp from the highest-weight clip, and missing bones fall back to the first
 * clip that has them.
 */
export function blendPoses(clips) {
  const weighted = normalizeWeights(clips).filter((clip) => clip.weight > 0);
  if (weighted.length === 0) return { bones: {} };
  const reference = weighted.reduce((best, clip) => (clip.weight > best.weight ? clip : best), weighted[0]);
  const names = new Set();
  weighted.forEach((clip) => Object.keys(clip.pose?.bones || {}).forEach((name) => names.add(name)));

  const bones = {};
  names.forEach((name) => {
    let position = null;
    let rotation = null;
    let weightUsed = 0;
    weighted.forEach((clip) => {
      const bone = clip.pose?.bones?.[name];
      if (!bone) return;
      const w = clip.weight;
      if (bone.position) {
        if (!position) position = vec(0, 0, 0);
        position = add(position, scale(bone.position, w));
      }
      if (bone.rotation) {
        const start = rotation || quat();
        rotation = nlerpQuat(start, bone.rotation, w / (weightUsed + w));
      }
      weightUsed += w;
    });
    bones[name] = {
      ...(position ? { position } : {}),
      ...(rotation ? { rotation } : {}),
    };
  });
  return { bones };
}

/* -------------------------------------------------------- foot placement */

/** Resolve the ground argument into a height sampler. */
export function groundSampler(ground = 0) {
  if (typeof ground === 'function') return ground;
  if (typeof ground === 'number') return () => ground;
  if (ground && Array.isArray(ground.heights)) {
    const { heights, cell = 1, originX = 0, originZ = 0 } = ground;
    // Rows of equal length: index by rounded cell, clamp at the edges.
    const rows = heights.length;
    const cols = heights[0]?.length || 0;
    return (x, z) => {
      const col = clamp(Math.round((x - originX) / cell), 0, Math.max(0, cols - 1));
      const row = clamp(Math.round((z - originZ) / cell), 0, Math.max(0, rows - 1));
      return heights[row]?.[col] ?? 0;
    };
  }
  return () => 0;
}

/**
 * Place one foot on the ground.
 *
 * Samples the ground under `foot`, then solves the leg so the ankle sits
 * `ankleHeight` above it (sole thickness). Returns the ankle target, the IK
 * result and whether the leg had to over-extend (`clamped`).
 */
export function placeFoot({
  hip,
  foot,
  ground = 0,
  ankleHeight = 0.09,
  thighLength = 0.45,
  shinLength = 0.44,
  pole = vec(0, 0, 1),
} = {}) {
  if (!hip || !foot) throw new Error('placeFoot needs a hip and a foot position');
  const sampler = groundSampler(ground);
  const groundY = sampler(foot.x, foot.z);
  const ankle = vec(foot.x, groundY + ankleHeight, foot.z);
  const solution = solveTwoBoneIK({ root: hip, target: ankle, pole, lengthA: thighLength, lengthB: shinLength });
  return { groundY, ankle, solution, soleY: solution.end.y - ankleHeight };
}

/* ------------------------------------------------------------ retargeting */

function boneLength(pose, a, b) {
  const A = pose?.bones?.[a]?.position;
  const B = pose?.bones?.[b]?.position;
  if (!A || !B) return 0;
  return length(sub(B, A));
}

/**
 * Retarget a pose between skeletons of different proportions.
 *
 * Directions are preserved exactly (that is what keeps a walk looking like a
 * walk) and each bone's position is placed at the destination parent plus the
 * source direction scaled by the destination bone length. Bones the target
 * lacks are dropped; bones only the target has are left alone.
 */
export function retargetPose(pose, { sourceBones = [], targetBones = [], targetLengths = {}, parentOf = {} } = {}) {
  const out = { bones: {} };
  targetBones.forEach((name) => {
    const bone = pose?.bones?.[name];
    const parent = parentOf[name];
    const sourceLength = parent ? boneLength(pose, parent, name) : 0;
    const targetLength = targetLengths[name] ?? sourceLength;
    if (!bone) {
      out.bones[name] = { ...(sourceBones.includes(name) ? {} : {}) };
      return;
    }
    let position = bone.position;
    if (parent && pose.bones[parent]?.position && sourceLength > 1e-9) {
      const direction = normalize(sub(bone.position, pose.bones[parent].position));
      position = add(out.bones[parent].position, scale(direction, targetLength));
    }
    out.bones[name] = {
      ...(position ? { position } : {}),
      ...(bone.rotation ? { rotation: { ...bone.rotation } } : {}),
    };
  });
  return out;
}

/* ------------------------------------------------------------- detail tier */

/**
 * Apply a detail tier to a pose: keep the highest-priority joints within the
 * tier's budget, and drop the rest. Parents are kept before children.
 */
export function poseForTier(pose, tier, { priority = [] } = {}) {
  const budget = Math.max(1, tier?.jointBudget || 64);
  const names = Object.keys(pose?.bones || {});
  const ordered = [
    ...priority.filter((name) => names.includes(name)),
    ...names.filter((name) => !priority.includes(name)),
  ];
  const kept = ordered.slice(0, budget);
  const bones = {};
  kept.forEach((name) => {
    bones[name] = pose.bones[name];
  });
  return { bones, dropped: names.length - kept.length, budget };
}

/** Seconds of blend to sample per tier: lower tiers take fewer samples. */
export function blendSampleCount(tier) {
  return Math.max(1, tier?.blendSamples || 4);
}
