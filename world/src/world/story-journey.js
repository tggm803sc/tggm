// One forward-only story route; the mission availability rules remain authoritative.
import { MISSIONS } from './data/story.js';
import { missionAvailable, orderedMissions } from './progression.js';
import { readEntry, movingDayState } from './entry.js';
import { readApartment } from './life/apartments.js';

export function nextStoryMission(save, missions = MISSIONS) {
  const completed = new Set(save?.progress?.missionsCompleted || []);
  const ordered = orderedMissions(missions);
  let frontier = -1;
  ordered.forEach((mission, i) => { if (completed.has(mission.id)) frontier = i; });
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
