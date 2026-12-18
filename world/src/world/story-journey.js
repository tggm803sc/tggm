// One forward-only story route; the mission availability rules remain authoritative.
import { MISSIONS } from './data/story.js';
import { GATE9_MISSION_ID, missionAvailable, orderedMissions } from './progression.js';
import { FREIGHT_MISSION_ID } from './cargo-freight.js';
import { MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID } from './maya-story.js';
import { readEntry, movingDayState } from './entry.js';
import { readApartment } from './life/apartments.js';

// Late original chapter numbers are not chronology. These pre-existing
// receipts are tracked, not rewritten; completing an early freight/studio
// detour does not skip the rest of the legacy career chapters.
export function isFreightLane(id) {
  return [FREIGHT_MISSION_ID, MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID].includes(id);
}
export function pendingStoryFreight(save, missions = MISSIONS) {
  const done = new Set(save?.progress?.missionsCompleted || []);
  if (!done.has(GATE9_MISSION_ID) || done.has(FREIGHT_MISSION_ID)) return null;
  const freight = missions.find(mission => mission.id === FREIGHT_MISSION_ID);
  return freight?.status === 'implemented' && missionAvailable(save, freight, missions).available ? freight : null;
}

export function nextStoryMission(save, missions = MISSIONS) {
  const freight = pendingStoryFreight(save, missions);
  if (freight) return freight;
  const completed = new Set(save?.progress?.missionsCompleted || []);
  const ordered = orderedMissions(missions);
  let frontier = -1;
  ordered.forEach((mission, i) => { if (!isFreightLane(mission.id) && completed.has(mission.id)) frontier = i; });
  return ordered.slice(frontier + 1).find(mission =>
    mission.status === 'implemented' && !completed.has(mission.id) &&
    missionAvailable(save, mission, missions).available
  ) || null;
}

export function storyOffer(save, missions = MISSIONS) {
  if (!save) return null;
  const entry = readEntry(save);
  // A fresh life is never forced into the airport job. The invitation follows
  // the playable Chester / Charlotte prologue, or an explicitly chosen campaign.
  if (entry.mode === 'new-life' &&
      (!movingDayState(save).complete || !readApartment(save).studio)) return null;
  return nextStoryMission(save, missions);
}

export function recordStoryStart(save, missionId, missions = MISSIONS, at = Date.now()) {
  const mission = missions.find(row => row.id === missionId);
  if (!save || mission?.status !== 'implemented' || !missionAvailable(save, mission, missions).available) return save;
  const entry = readEntry(save);
  return { ...save, world: { ...save.world, entry: { ...entry, mode: 'mission', missionId, suspendedMission: null } }, modified: at };
}

export function recordStoryCompletion(save, missionId, missions = MISSIONS, at = Date.now()) {
  if (!save?.progress?.missionsCompleted?.includes(missionId)) return save;
  const next = nextStoryMission(save, missions);
  const entry = readEntry(save);
  return { ...save, world: { ...save.world, entry: {
    ...entry, mode: next ? 'campaign' : 'free-roam', missionId: next?.id || null,
    stage: 'city', suspendedMission: null,
  } }, modified: at };
}

export function storyFreeRoam(save, at = Date.now()) {
  const entry = readEntry(save);
  return { ...save, world: { ...save.world, entry: {
    ...entry, mode: 'free-roam', missionId: null,
    suspendedMission: entry.missionId || entry.suspendedMission || null,
  } }, modified: at };
}
