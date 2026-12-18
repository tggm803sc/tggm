/**
 * TGG World — one prerequisite rule for mission access.
 *
 * Every surface that offers or starts a mission asks this module first: the
 * story menu, the phone catalogue, the Auto-Route director and the session's
 * mission-start path. Availability is derived from the save's completed list and
 * the chapter/order chain, never from the write-only `missionsUnlocked` array.
 *
 * The Gate 9 handoff (D3) lives beside it in `gate9-call.js`: answering Tariq's
 * call records `gate9-called` or `gate9-deferred`, and both persist in the
 * existing flag store. No save-format field was added.
 */
import { CHAPTERS, MISSIONS } from './data/story.js';
import { FREIGHT_MISSION_ID } from './cargo-freight.js';
import { mayaUnlocked, requiresMayaFreight } from './maya-story.js';

export const GATE9_MISSION_ID = 'm1-01-deadline-gate-9';
export const GATE9_CALLED = 'gate9-called';
export const GATE9_DEFERRED = 'gate9-deferred';

const CHAPTER_ORDER = new Map(CHAPTERS.map((chapter, index) => [chapter.id, index]));

/** A save's completed missions, without assuming the progress block exists. */
export function completedMissions(save) {
  const list = save?.progress?.missionsCompleted;
  return Array.isArray(list) ? list : [];
}

/** Missions sorted by chapter position, then chapter order. */
export function orderedMissions(missions = MISSIONS) {
  return [...missions].sort((a, b) => {
    const chapterA = CHAPTER_ORDER.get(a.chapterId);
    const chapterB = CHAPTER_ORDER.get(b.chapterId);
    if (chapterA !== undefined && chapterB !== undefined) {
      if (chapterA !== chapterB) return chapterA - chapterB;
    } else if (chapterA === undefined && chapterB === undefined) {
      // Chapter ids that are not in the authored chapter list still keep a
      // stable order, so a partial or test mission list sorts predictably.
      const byId = String(a.chapterId).localeCompare(String(b.chapterId), undefined, { numeric: true });
      if (byId) return byId;
    } else {
      // Authored chapters come first.
      return chapterA === undefined ? 1 : -1;
    }
    return (a.order || 0) - (b.order || 0);
  });
}

/**
 * The mission immediately before this one in the chain, or an empty list for
 * the entry point. Deliberately derived rather than read from `unlocks`, so a
 * missing or wrong unlock string cannot open a chapter early (CG-03).
 */
export function missionPrerequisites(mission, missions = MISSIONS) {
  if (!mission) return [];
  // Career chapters are alternatives inside one chapter, so they name the
  // shared entry mission instead of inheriting the previous career's row.
  if (Array.isArray(mission.prerequisites)) return [...mission.prerequisites];
  const ordered = orderedMissions(missions);
  const index = ordered.findIndex((entry) => entry.id === mission.id);
  if (index <= 0) return [];
  return [ordered[index - 1].id];
}

/**
 * Whether a mission may be started right now.
 * Returns the blocking prerequisite and a player-facing reason when it may not.
 */
export function missionAvailable(save, mission, missions = MISSIONS) {
  if (!mission) return { available: false, reason: 'Unknown mission.', prerequisites: [], blockedBy: null };
  const completed = new Set(completedMissions(save));
  // Even a legacy replay must not start an introduction that precedes the
  // saved physical return. Leave the old completion, unlocks and save intact.
  if (requiresMayaFreight(mission.id) && !mayaUnlocked(save)) {
    const prerequisites = [...new Set([...missionPrerequisites(mission, missions), FREIGHT_MISSION_ID])];
    return { available: false, reason: 'Finish The Freight Run and return the cargo van before meeting Maya.',
      prerequisites, blockedBy: FREIGHT_MISSION_ID };
  }
  if (completed.has(mission.id)) return { available: true, reason: '', prerequisites: [], blockedBy: null, replay: true };
  const prerequisites = missionPrerequisites(mission, missions);
  const blockedBy = prerequisites.find((id) => !completed.has(id)) || null;
  const requiredFlags = mission.requires?.flags || [];
  const requiredMissions = mission.requires?.missions || [];
  const anyMissions = mission.requires?.anyMissions || [];
  if (!blockedBy) {
    const missingMission = requiredMissions.find((id) => !completed.has(id));
    if (missingMission) {
      const blocker = missions.find((entry) => entry.id === missingMission);
      return {
        available: false,
        reason: blocker ? `Finish ${blocker.title} first.` : 'Finish the previous mission first.',
        prerequisites,
        blockedBy: missingMission,
      };
    }
    if (anyMissions.length && !anyMissions.some((id) => completed.has(id))) {
      return {
        available: false,
        reason: mission.requires.hint || 'Finish one of the open career chapters first.',
        prerequisites,
        blockedBy: null,
        requiresAny: anyMissions,
      };
    }
    if (mission.requires?.careerId) {
      const careerId = save?.world?.career?.careerId || save?.profile?.careerId || null;
      if (careerId !== mission.requires.careerId) {
        return {
          available: false,
          reason: mission.requires.hint || 'This chapter belongs to another career.',
          prerequisites,
          blockedBy: null,
          requiresCareer: mission.requires.careerId,
        };
      }
      // A career room is earned by working the career, not merely by picking it
      // at creation. This is the same career XP block the venue gigs award; no
      // second ladder or hidden currency is involved.
      const requiredCareerXp = Math.max(0, Number(mission.requires.careerXp) || 0);
      const earnedCareerXp = Math.max(0, Number(save?.world?.career?.xp) || 0);
      if (earnedCareerXp < requiredCareerXp) {
        return {
          available: false,
          reason: mission.requires.careerHint || `Earn ${requiredCareerXp} career XP first.`,
          prerequisites,
          blockedBy: null,
          requiresCareer: mission.requires.careerId,
          requiresCareerXp: requiredCareerXp,
          careerXp: earnedCareerXp,
        };
      }
    }
    // A chapter can additionally require a story position (Act 4 needs the
    // signature from Act 3). Any one of the listed flags satisfies it.
    const flags = save?.world?.story?.flags || {};
    if (requiredFlags.length && !requiredFlags.some((flag) => !!flags[flag])) {
      return {
        available: false,
        reason: mission.requires.hint || 'This chapter is not open yet.',
        prerequisites,
        blockedBy: null,
        requiresFlags: requiredFlags,
      };
    }
    return { available: true, reason: '', prerequisites, blockedBy: null };
  }
  const blocker = missions.find((entry) => entry.id === blockedBy);
  return {
    available: false,
    reason: blocker ? `Finish ${blocker.title} first.` : 'Finish the previous mission first.',
    prerequisites,
    blockedBy,
  };
}

/** Ids of every mission that may be started right now. */
export function availableMissionIds(save, missions = MISSIONS) {
  return missions.filter((mission) => missionAvailable(save, mission, missions).available).map((mission) => mission.id);
}

/** 'unset' | 'called' | 'deferred' for Tariq's Gate 9 call. */
export function gate9State(save) {
  const flags = save?.world?.story?.flags || {};
  if (flags[GATE9_DEFERRED]) return 'deferred';
  if (flags[GATE9_CALLED]) return 'called';
  return 'unset';
}

/**
 * Record that the player took Tariq's call. `deferred` also records the
 * deferral, so Act 1 dialogue can distinguish "answered now" from "answered
 * after sleeping on it" without a new save field.
 */
export function recordGate9Call(save, { deferred = false, at = Date.now() } = {}) {  if (!save) return save;
  const story = save.world?.story || {};
  const flags = { ...(story.flags || {}), [GATE9_CALLED]: true };
  if (deferred) flags[GATE9_DEFERRED] = true;
  return {
    ...save,
    world: { ...(save.world || {}), story: { ...story, flags } },
    modified: at,
  };
}

/**
 * The single entry point every mission start goes through for **availability**.
 * It never writes the Gate 9 handoff: that is the Act 1.5.3 call's decision
 * (`gate9-call.js`), so pressing Play cannot accept the job for the player.
 * Returns the mission and the unchanged save, and never mutates its input.
 */
export function startMission(save, missionId, missions = MISSIONS) {
  const mission = missions.find((entry) => entry.id === missionId) || null;
  const check = missionAvailable(save, mission, missions);
  if (!check.available) {
    return { ok: false, reason: check.reason, mission, save, blockedBy: check.blockedBy };
  }
  return {
    ok: true,
    reason: '',
    mission,
    save,
    replay: !!check.replay,
  };
}
