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
 */

export const POPULATION_PROFILES = {
  ultra: { cap: 32, spawnRadius: 110, despawnRadius: 140, nearRadius: 30, midRadius: 70, updateHz: 60 },
  pc: { cap: 24, spawnRadius: 90, despawnRadius: 115, nearRadius: 22, midRadius: 55, updateHz: 60 },
  medium: { cap: 16, spawnRadius: 70, despawnRadius: 92, nearRadius: 18, midRadius: 44, updateHz: 45 },
  low: { cap: 10, spawnRadius: 55, despawnRadius: 72, nearRadius: 14, midRadius: 34, updateHz: 30 },
  mobile: { cap: 8, spawnRadius: 45, despawnRadius: 60, nearRadius: 12, midRadius: 28, updateHz: 30 },
};

export function populationProfile(name = 'pc') {
  return POPULATION_PROFILES[name] || POPULATION_PROFILES.pc;
}

/** Cheap deterministic hash so a given spawn point always yields one identity. */
export function identityFor(x, z, salt = 0) {
  const value = Math.sin((x + 1) * 12.9898 + (z + 1) * 78.233 + salt * 37.719) * 43758.5453;
  return value - Math.floor(value);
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
      tier: 2,
      active: false,
    };
    residents.set(id, entry);
    return entry;
  }

  function release(id) {
    return residents.delete(id);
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
        next = { state: 'despawned', tier: 2, active: false };
      } else if (admitted >= settings.cap) {
        // Over the cap: keep the nearest faces, park the rest cheaply.
        next = { state: 'capped', tier: 2, active: false };
      } else if (distance > settings.midRadius) {
        next = { state: 'resident', tier: 2, active: true };
      } else if (distance > settings.nearRadius) {
        next = { state: 'resident', tier: 1, active: true };
      } else {
        next = { state: 'resident', tier: 0, active: true };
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
      near: all.filter((entry) => entry.tier === 0).length,
      mid: all.filter((entry) => entry.tier === 1).length,
      hidden: all.filter((entry) => entry.tier === 2 && entry.active).length,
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
