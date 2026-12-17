import { ACT4_CAREER_CHAPTERS } from './act4-festival.js';
import { careerRoster } from './careers.js';
import { missionById } from './data/story.js';
import { missionAvailable } from './progression.js';
import { venueById } from './venues.js';

const SHARED_FINALE = 'm4-28-last-twenty';

function chapterStatus(save, mission) {
  const gate = missionAvailable(save, mission);
  return {
    status: gate.replay ? 'complete' : gate.available ? 'ready' : 'locked',
    reason: gate.reason,
    needsCareer: gate.requiresCareer || null,
  };
}

/** Project existing saved careers and the real Festival entry gates; never switch or start one. */
export function careerCrossoverBoard(save, roster = careerRoster(save)) {
  const careers = new Map(roster.map((career) => [career.id, career]));
  const rows = ACT4_CAREER_CHAPTERS.map((chapter) => {
    const mission = missionById(chapter.missionId);
    const venue = venueById(chapter.venueId);
    const career = careers.get(chapter.careerId);
    if (!mission || !venue || !career) return null;
    const gate = chapterStatus(save, mission);
    return {
      id: mission.id,
      title: mission.title,
      venue: venue.name,
      career: career.label,
      active: career.active,
      started: career.started,
      xp: career.xp,
      requiredXp: mission.requires?.careerXp ?? null,
      status: gate.status,
      reason: !career.active && gate.needsCareer ? `Switch to ${career.label} in Change career to check this room.` : gate.reason,
    };
  }).filter(Boolean);
  const mission = missionById(SHARED_FINALE);
  return {
    rows,
    finale: mission ? { title: mission.title, ...chapterStatus(save, mission) } : null,
    completed: rows.filter((row) => row.status === 'complete').length,
  };
}
