/**
 * NPC look + motion bridge.
 *
 * Human Reality (`buildNpcLook`, PR #303) and the motion engine (PR #302) were
 * both fully tested and neither was reachable from the running game: crowd
 * figures picked colours from short palette arrays by index, and the district
 * cast flipped its own role strings. This module is the seam between them.
 *
 * Everything is keyed by a stable NPC id ("cast:walker:studio-808"), so:
 *
 *   - the same person looks the same on every reload
 *   - two different ids get different looks, derived from the same option lists
 *     the character creator uses (no second appearance system)
 *   - motion states come from the engine's validated transition table instead of
 *     ad-hoc strings, and a rejected transition is reported rather than ignored
 *
 * The cache is process-local and bounded by the number of distinct ids, which
 * is the number of people in the world.
 */
import { resolveAvatarPalette } from '../avatar-config.js';
import {
  MOTION_STATES,
  createMotionMachine,
  detailTier,
  placeFoot,
  shouldUpdate,
  stepMachine,
} from '../../character/motion-engine.js';

const lookCache = new Map();
const motionCache = new Map();
let lookBuilds = 0;
let motionSteps = 0;

/**
 * The Human Reality look builder, injected rather than imported.
 *
 * A static import here would close a module cycle: `avatar-config` imports
 * `player-identity`, which imports `crowd-figures`, which imports this bridge —
 * and `character-2026` reads `STUDIO_APPEARANCE` from `avatar-config` at module
 * scope. Importing it directly threw "cannot access before initialization" as
 * soon as `avatar-config` was the entry point. `district-cast.js` registers the
 * real builder at load time, which is safely outside that cycle.
 */
let lookBuilder = null;

export function registerNpcLookBuilder(builder) {
  lookBuilder = typeof builder === 'function' ? builder : null;
  lookCache.clear();
  return lookBuilder !== null;
}

export function hasNpcLookBuilder() {
  return lookBuilder !== null;
}

/** Hair shapes the crowd rig can actually build. */
const HAIR_SHAPES = ['cap', 'long', 'tied'];

/**
 * Derive an appearance from an id. Cached, because crowd construction asks for
 * the same person repeatedly (near LOD, far LOD, seat fit, debug).
 */
export function npcLook(id, { role = 'city-resident' } = {}) {
  const key = String(id ?? 'resident');
  const cacheKey = `${key}|${role}`;
  const cached = lookCache.get(cacheKey);
  if (cached) return cached;
  if (!lookBuilder) throw new Error('npc-look-bridge: no look builder registered (import district-cast or call registerNpcLookBuilder)');
  const look = lookBuilder(key, { role });
  const palette = resolveAvatarPalette(look.avatar);
  lookBuilds += 1;
  const resolved = Object.freeze({
    id: key,
    role,
    seed: look.seed,
    avatar: look.avatar,
    palette: {
      skin: palette.skin?.color ?? '#c99572',
      hair: palette.hairColor?.color ?? '#1b1512',
      hairShape: palette.hair?.shape ?? 'cap',
      coat: palette.outfit?.top ?? '#2c3b4a',
      trousers: palette.outfit?.bottom ?? '#1a1d24',
      shoes: palette.outfit?.shoes ?? '#15171b',
      accent: palette.outfit?.accent ?? '#7cf6c9',
      height: Number(palette.height) || 1.78,
      build: Number(palette.build) || 1,
    },
    motionState: role === 'idle' ? MOTION_STATES.IDLE : MOTION_STATES.WALK,
  });
  lookCache.set(cacheKey, resolved);
  return resolved;
}

/** The index of the hair mesh this look wears. */
export function hairShapeIndex(shape) {
  const index = HAIR_SHAPES.indexOf(String(shape ?? 'cap'));
  return index < 0 ? 0 : index;
}

/** A crowd-rig scale for this look: height around 1.78 m maps to 1.0. */
export function npcScaleFor(look) {
  const height = Number(look?.palette?.height) || 1.78;
  const build = Number(look?.palette?.build) || 1;
  return {
    height: Math.min(1.09, Math.max(0.92, height / 1.78)),
    girth: Math.min(1.1, Math.max(0.92, build)),
  };
}

/** One motion machine per NPC, seeded in the state its role starts in. */
export function npcMotionFor(id, { state } = {}) {
  const key = String(id ?? 'resident');
  const cached = motionCache.get(key);
  if (cached) return cached;
  const machine = createMotionMachine({ state: state ?? MOTION_STATES.IDLE });
  motionCache.set(key, machine);
  return machine;
}

/**
 * Advance one NPC's motion state through the engine.
 *
 * Returns the engine's decision so a caller can tell a veto from a success: a
 * walker that wants to start walking from standstill is allowed, one that wants
 * to sit while running is not, and the caller keeps whatever role it had.
 */
export function stepNpcMotion(id, { desired, speed = 0, blockerDistance = Infinity, dt = 0 } = {}) {
  const machine = npcMotionFor(id);
  const decision = stepMachine(machine, { desired, speed, blockerDistance, dt });
  motionSteps += 1;
  return { state: machine.state, decision };
}

/** Ground-solve one foot for this NPC, using the engine's IK. */
export function npcFootPlacement(id, { hip, foot, ground = 0, ankleHeight, thighLength, shinLength } = {}) {
  void id;
  return placeFoot({
    hip,
    foot,
    ground,
    ...(ankleHeight == null ? {} : { ankleHeight }),
    ...(thighLength == null ? {} : { thighLength }),
    ...(shinLength == null ? {} : { shinLength }),
  });
}

/** Map a world quality profile onto a motion detail tier. */
export function npcDetailFor(profile = 'pc') {
  const name = { pc: 'high', ultra: 'high', medium: 'balanced', low: 'low', mobile: 'low' }[profile] || 'high';
  return { id: name, tier: detailTier(name) };
}

/** Should this NPC's animation update on this frame at this profile? */
export function npcShouldAnimate(profile, frame) {
  return shouldUpdate(npcDetailFor(profile).tier, frame);
}

/** Test/debug counters: proof the wiring is called rather than merely imported. */
export function npcBridgeStats() {
  return { looks: lookBuilds, cachedLooks: lookCache.size, motionSteps, machines: motionCache.size };
}

/** Drop every cached look and machine (tests, respawns, profile changes). */
export function resetNpcBridge() {
  lookCache.clear();
  motionCache.clear();
  lookBuilds = 0;
  motionSteps = 0;
}
