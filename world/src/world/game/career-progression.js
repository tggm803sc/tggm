/**
 * TGG Story Reality — career progression.
 *
 * Tracks the player's career: missions completed, reputation with contacts,
 * money earned, vehicles owned, locations unlocked. Every mission result feeds
 * into this, and the HUD / save system read it to show progress and gate later
 * missions.
 *
 * Pure state machine: no renderer, no DOM. Save/load serialise the whole object.
 */
export const CAREER_FLAGS = Object.freeze({
  FIRST_MISSION: 'first-mission',
  FIRST_DELIVERY: 'first-delivery',
  FIRST_RECORDING: 'first-recording',
  FIRST_FIGHT: 'first-fight',
  MOVING_DAY_DONE: 'moving-day-done',
  APARTMENT_UNLOCKED: 'apartment-unlocked',
  STUDIO_ACCESS: 'studio-access',
  LABEL_CONTRACT: 'label-contract',
});

export function buildCareer({ flags = [], money = 0, reputation = {}, missionsCompleted = [], vehiclesOwned = [], locationsUnlocked = [] } = {}) {
  const flagSet = new Set(flags);
  // reputation may be an object {id: score} or a snapshot array of [id, score] pairs.
  const repEntries = Array.isArray(reputation) ? reputation : Object.entries(reputation);
  const rep = new Map(repEntries);
  const completed = new Set(missionsCompleted);
  const vehicles = new Set(vehiclesOwned);
  const locations = new Set(locationsUnlocked);

  function hasFlag(flag) {
    return flagSet.has(flag);
  }

  function setFlag(flag) {
    flagSet.add(flag);
  }

  function clearFlag(flag) {
    flagSet.delete(flag);
  }

  function repFor(contactId) {
    return rep.get(contactId) || 0;
  }

  function changeRep(contactId, delta) {
    const next = Math.max(-100, Math.min(100, (rep.get(contactId) || 0) + delta));
    rep.set(contactId, next);
    return next;
  }

  function isMissionCompleted(missionId) {
    return completed.has(missionId);
  }

  function completeMission(missionId, reward = 0) {
    completed.add(missionId);
    money += reward;
    return { missionId, reward, totalMoney: money };
  }

  function addVehicle(vehicleId) {
    vehicles.add(vehicleId);
  }

  function hasVehicle(vehicleId) {
    return vehicles.has(vehicleId);
  }

  function unlockLocation(locationId) {
    locations.add(locationId);
  }

  function isLocationUnlocked(locationId) {
    return locations.has(locationId);
  }

  function addMoney(amount) {
    money += amount;
    return money;
  }

  function snapshot() {
    return {
      flags: [...flagSet],
      money,
      reputation: [...rep.entries()],
      missionsCompleted: [...completed],
      vehiclesOwned: [...vehicles],
      locationsUnlocked: [...locations],
    };
  }

  return {
    hasFlag, setFlag, clearFlag,
    repFor, changeRep,
    isMissionCompleted, completeMission,
    addVehicle, hasVehicle,
    unlockLocation, isLocationUnlocked,
    addMoney,
    snapshot,
    get money() { return money; },
    get flagCount() { return flagSet.size; },
    get completedCount() { return completed.size; },
  };
}

/** Default career state for a new save. */
export function newCareer() {
  return buildCareer({
    flags: [CAREER_FLAGS.APARTMENT_UNLOCKED],
    money: 500,
    reputation: { 'tariq-vaughn': 10, 'maya': 0 },
    missionsCompleted: [],
    vehiclesOwned: ['cargo-van'],
    locationsUnlocked: ['chester', 'midtown'],
  });
}
