// Read-only journal from the local engine's canonical authored sources.
// It adds no missions, unlock flags, save keys, or NPC completion receipts.
import { CHAPTERS, MISSIONS } from '../data/story.js';
import { CHARACTERS } from '../data/cast.js';
import { VENUES } from '../venues.js';
import { completedMissions, missionAvailable, orderedMissions } from '../progression.js';
import { storyOffer } from '../story-journey.js';
import { day4Mission } from '../day4-missions.js';
import { FLATS_INVITE_ID } from './flats-invite-route.js';

// The authored catalogue still lists Juno for Flats Invite, but the Bible
// and the actual radio conversation use Nia. Report the live game's contact
// in the tracker without rewriting the legacy Local Engine catalogue.
const journalGiver = row => row.id === FLATS_INVITE_ID ? day4Mission(row.id)?.giverId : row.giverId;

const ordered = orderedMissions();
const authoredRooms = new Map();
for (const venue of VENUES) {
  if (!venue.entrance) continue;
  const ids = new Set([venue.npc, ...(venue.extraNpcs || [])].filter(Boolean).map(actor => actor.id));
  for (const id of ids) {
    const rooms = authoredRooms.get(id) || [];
    rooms.push({ id: venue.id, title: venue.name });
    authoredRooms.set(id, rooms);
  }
}

export function legacyCampaignView(save, { activeMissionId = null } = {}) {
  const done = new Set(completedMissions(save));
  const nextMissionId = storyOffer(save)?.id || null;
  const cards = new Map(ordered.map(row => {
    const playable = row.status === 'implemented' && Boolean(row.playableSceneId);
    const access = missionAvailable(save, row, MISSIONS);
    const state = !playable ? 'not-playable' : !save ? 'locked' : done.has(row.id) ? 'complete' :
      row.id === activeMissionId ? 'active' : row.id === nextMissionId ? 'next' :
      access.available ? 'available' : 'locked';
    return [row.id, {
      id: row.id, title: row.title, giverId: journalGiver(row), locationId: row.locationId,
      sceneId: row.playableSceneId || null, logline: row.logline, state,
      reason: state === 'locked' ? (save ? access.reason : 'Start a career first.') : '',
    }];
  }));
  const chapter = row => ({
    id: row.id, number: row.number, title: row.title, theme: row.theme, arc: row.arc, logline: row.logline,
    // In the branched chapters, do not imply every alternative must clear.
    missions: ordered.filter(mission => mission.chapterId === row.id).map(mission => cards.get(mission.id)),
  });
  return {
    legacyChapters: CHAPTERS.filter(row => Number.isInteger(row.number)).map(chapter),
    act4Installments: CHAPTERS.filter(row => /^4\.\d+$/.test(String(row.number))).map(chapter),
    nextMissionId,
    characterArcs: CHARACTERS.map(row => ({
      id: row.id, name: row.name, role: row.role, district: row.district, arc: row.arc,
      // Being credited as a mission giver never proves an entire character arc
      // is complete, and passive venue visits infer no progression.
      missionGiverCredits: ordered.filter(m => journalGiver(m) === row.id && m.status === 'implemented' && m.playableSceneId)
        .map(m => cards.get(m.id)),
      authoredRooms: (authoredRooms.get(row.id) || []).map(room => ({ ...room })),
    })),
  };
}
