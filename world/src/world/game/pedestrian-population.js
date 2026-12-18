/**
 * Pedestrian population manager.
 *
 * Pure, renderer-free bookkeeping so it can be tested without a browser: who is
 * allowed to exist, at what distance they stop being drawn, and which of the
 * three representations they use. The cast layer owns the meshes; this module
 * owns the decisions.
 *
 * Tiers follow the authored-figure LOD chain:
 *   0 — authored skinned character (full clips)
 *   1 — instanced crowd proxy (cheap, always animated)
 *   2 — nothing drawn (still resident, cheap)
 *
 * The distance→tier mapping lives here once. The authored-figure catalogue and
 * the per-profile crowd radii both read it, so a LOD hand-off cannot drift
 * between the two.
 */

export const POPULATION_PROFILES = {
  ultra: { cap: 32, spawnRadius: 110, despawnRadius: 140, nearRadius: 30, midRadius: 70, updateHz: 60 },
  pc: { cap: 24, spawnRadius: 90, despawnRadius: 115, nearRadius: 22, midRadius: 55, updateHz: 60 },
  medium: { cap: 16, spawnRadius: 70, despawnRadius: 92, nearRadius: 18, midRadius: 44, updateHz: 45 },
  low: { cap: 10, spawnRadius: 55, despawnRadius: 72, nearRadius: 14, midRadius: 34, updateHz: 30 },
  mobile: { cap: 8, spawnRadius: 45, despawnRadius: 60, nearRadius: 12, midRadius: 28, updateHz: 30 },
};

/** Map the renderer's effective quality, not the requested display preference. */
export function crowdProfileForQuality(quality = '') {
  if (/^(?:mobile|android|phone)(?:-|$)/i.test(quality)) return 'mobile';
  if (quality === 'ultra' || quality === 'pc-ultra') return 'ultra';
  if (quality === 'pc-low' || quality === 'low') return 'low';
  if (quality === 'pc-medium' || quality === 'medium') return 'medium';
  return 'pc';
}

/** The three representation tiers; the index is also the THREE.LOD level. */
export const TIER = { AUTHORED: 0, PROXY: 1, HIDDEN: 2 };
const TIER_LEVELS = ['authored', 'proxy', 'hidden'];

export function populationProfile(name = 'pc') {
  return POPULATION_PROFILES[name] || POPULATION_PROFILES.pc;
}

/** Deterministic 0..1 from one seed: the same pedestrian behaves the same each load. */
export function hash01(seed = 0) {
  const value = Math.sin((seed + 1) * 127.1) * 43758.5453;
  return value - Math.floor(value);
}

/** Cheap deterministic identity for a spawn point, built on the same hash. */
export function identityFor(x, z, salt = 0) {
  return hash01(x * 12.9898 + z * 78.233 + salt * 37.719);
}

/**
 * Which representation a pedestrian at this distance uses. A threshold is
 * inclusive: at exactly `midRadius` the figure is already hidden, which is the
 * convention `CHARACTER_LOD` documents. Callers pass their own radii, so no
 * second copy of the pc profile's numbers lives here.
 */
export function tierForDistance(distance, { nearRadius, midRadius }) {
  const travelled = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  if (travelled >= midRadius) return TIER.HIDDEN;
  return travelled >= nearRadius ? TIER.PROXY : TIER.AUTHORED;
}

export function tierName(tier) {
  if (tier == null) return 'none';
  return TIER_LEVELS[tier] ?? 'unknown';
}

/**
 * Which level is actually on screen for a LOD chain.
 *
 * `lod.getCurrentLevel()` only means something while `autoUpdate` is running;
 * the cast pins a level by visibility, so the visible child is the truth. A
 * hidden LOD draws nothing at all, even though its levels keep their flags.
 */
export function drawnTier({ visible = true, levels = [] } = {}) {
  if (!visible) return null;
  const index = levels.findIndex((level) => level?.object?.visible);
  return index >= 0 ? index : null;
}

/**
 * @param {{profile?: string, focus?: {x:number, z:number}}} options
 */
export function createPopulationManager({ profile = 'pc', focus = { x: 0, z: 0 } } = {}) {
  let settings = populationProfile(profile);
  let focusPoint = { x: focus.x, z: focus.z };
  const residents = new Map();

  function distanceTo(x, z) {
    return Math.hypot(x - focusPoint.x, z - focusPoint.z);
  }

  /** Register a candidate; identity is stable so a respawn reuses its slot. */
  function admit(id, x, z, { seed = 0 } = {}) {
    if (residents.has(id)) return residents.get(id);
    const entry = {
      id,
      x,
      z,
      seed,
      identity: identityFor(x, z, seed),
      state: 'resident',
      tier: TIER.HIDDEN,
      active: false,
    };
    residents.set(id, entry);
    return entry;
  }

  function release(id) {
    return residents.delete(id);
  }

  /**
   * Track a moving body. A pedestrian that has walked 20 m down the frontage is
   * not still standing at the point it was admitted at, and its tier has to be
   * decided from where it is now.
   */
  function move(id, x, z) {
    const entry = residents.get(id);
    if (!entry) return false;
    entry.x = x;
    entry.z = z;
    return true;
  }

  /** The tier currently decided for one resident, or null if it is not resident. */
  function tierOf(id) {
    return residents.get(id)?.tier ?? null;
  }

  /**
   * Recompute tiers for everyone. Returns the entries that changed so the
   * renderer only touches meshes whose representation actually moved.
   */
  function update({ x = focusPoint.x, z = focusPoint.z, force = false } = {}) {
    focusPoint = { x, z };
    const ranked = [...residents.values()]
      .map((entry) => ({ entry, distance: distanceTo(entry.x, entry.z) }))
      .sort((a, b) => a.distance - b.distance);

    const changes = [];
    let admitted = 0;
    ranked.forEach(({ entry, distance }) => {
      const previous = { state: entry.state, tier: entry.tier };
      let next;
      if (distance > settings.despawnRadius) {
        next = { state: 'despawned', tier: TIER.HIDDEN, active: false };
      } else if (admitted >= settings.cap) {
        // Over the cap: keep the nearest faces, park the rest cheaply.
        next = { state: 'capped', tier: TIER.HIDDEN, active: false };
      } else {
        next = { state: 'resident', tier: tierForDistance(distance, settings), active: true };
      }
      if (next.active) admitted += 1;
      entry.state = next.state;
      entry.tier = next.tier;
      entry.active = next.active;
      entry.distance = Number(distance.toFixed(2));
      if (force || previous.state !== entry.state || previous.tier !== entry.tier) {
        changes.push({ ...entry });
      }
    });
    return changes;
  }

  function stats() {
    const all = [...residents.values()];
    return {
      profile,
      cap: settings.cap,
      resident: all.length,
      active: all.filter((entry) => entry.active).length,
      near: all.filter((entry) => entry.tier === TIER.AUTHORED).length,
      mid: all.filter((entry) => entry.tier === TIER.PROXY).length,
      hidden: all.filter((entry) => entry.tier === TIER.HIDDEN && entry.active).length,
      despawned: all.filter((entry) => entry.state === 'despawned').length,
      capped: all.filter((entry) => entry.state === 'capped').length,
    };
  }

  function setProfile(next) {
    settings = populationProfile(next);
    profile = next;
    return settings;
  }

  return {
    admit,
    release,
    move,
    tierOf,
    update,
    stats,
    setProfile,
    get profile() {
      return profile;
    },
    get settings() {
      return { ...settings };
    },
    get focus() {
      return { ...focusPoint };
    },
    get residents() {
      return [...residents.values()].map((entry) => ({ ...entry }));
    },
  };
}
