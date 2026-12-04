/**
 * TGG World — the district opportunity board.
 *
 * Bookings are the rooms inviting you. Opportunities are the work you go and
 * find: a host with a gap in the night, a beat someone needs delivered, a
 * segment that has to be recorded before the show. They are a separate queue on
 * purpose — accepting one never touches the booking board's state, and the
 * nightly booking sweep never clears an opportunity.
 *
 * Everything here is a pure function over a save. It reuses the booking night
 * clock, the relationship record and the career XP ladder so there is one
 * definition apiece, and it writes only `world.opportunities`, the fields of
 * `profile` a payout is allowed to move, `world.career`, `world.venues` and
 * `world.relationships`.
 */
import { bookingNight } from './bookings.js';
import { readCareer, rankFor, readFlags } from './careers.js';
import { recordBookingMissed, recordBookingPlayed, relationshipFor } from './relationships.js';
import { venueById } from './venues.js';
import { levelForXp } from './avatar-config.js';

const HISTORY_LIMIT = 12;
const BOARD_SIZE = 4;

/** The six kinds of work the district posts. */
export const OPPORTUNITY_KINDS = {
  performance: { label: 'Performance', skill: 'performance' },
  dj: { label: 'DJ booking', skill: 'performance' },
  production: { label: 'Production', skill: 'production' },
  recording: { label: 'Recording', skill: 'writing' },
  promotion: { label: 'Promotion', skill: 'business' },
  media: { label: 'Media', skill: 'business' },
};

/**
 * The authored board. `careers` limits who gets the call at all; the rest of
 * the requirements are reputation, the night the offer opens and the room's
 * own hours.
 */
export const OPPORTUNITY_TEMPLATES = [
  {
    id: 'neon-late-set',
    venueId: 'neon-room',
    kind: 'performance',
    title: 'Late set at the Neon Room',
    host: { id: 'nia-bellamy', name: 'Nia Bellamy' },
    brief: 'Nia has a gap between the DJ and the last train. Forty minutes, house PA, no rehearsal.',
    pay: 260,
    xp: 140,
    reputation: 4,
    followers: 40,
    careerXp: 60,
    requires: { reputation: 0, day: 1 },
    window: { open: 21, close: 5 },
  },
  {
    id: 'neon-booth-close',
    venueId: 'neon-room',
    kind: 'dj',
    title: 'Close the booth',
    host: { id: 'nia-bellamy', name: 'Nia Bellamy' },
    brief: 'The resident wants an early night. Nia needs somebody who can hold a room until five.',
    pay: 180,
    xp: 110,
    reputation: 3,
    followers: 25,
    careerXp: 45,
    requires: { reputation: 2, careers: ['dj', 'producer'], trust: 1, day: 1 },
    window: { open: 22, close: 5 },
  },
  {
    id: 'vault-back-to-back',
    venueId: 'the-vault',
    kind: 'dj',
    title: 'Back-to-back in the members room',
    host: { id: 'rome-castellanos', name: 'Rome Castellanos' },
    brief: 'Rome does not hand the second set to strangers. He has heard your name twice.',
    pay: 320,
    xp: 160,
    reputation: 5,
    followers: 55,
    careerXp: 70,
    requires: { reputation: 6, careers: ['dj'], trust: 2, day: 2 },
    window: { open: 21, close: 4 },
  },
  {
    id: 'crown-support-slot',
    venueId: 'the-crown',
    kind: 'performance',
    title: 'Crown support slot',
    host: { id: 'ivy-sloane', name: 'Ivy Sloane' },
    brief: 'Ivy has a headliner and thirty minutes before them. She is short one act.',
    pay: 420,
    xp: 220,
    reputation: 6,
    followers: 80,
    careerXp: 90,
    requires: { reputation: 10, day: 3 },
    window: { open: 20, close: 3 },
  },
  {
    id: 'studio-hook-session',
    venueId: 'studio-808',
    kind: 'recording',
    title: 'Cut the hook at Studio 808',
    host: { id: 'maya-osei', name: 'Maya Osei' },
    brief: 'The session singer cannot hit the top line. Maya wants a voice in the booth tonight.',
    pay: 240,
    xp: 120,
    reputation: 3,
    followers: 20,
    careerXp: 80,
    requires: { reputation: 0, careers: ['artist', 'producer', 'dj', 'creator'], day: 1 },
    window: { open: 12, close: 22 },
  },
  {
    id: 'studio-beat-pack',
    venueId: 'studio-808',
    kind: 'production',
    title: 'Deliver the beat pack',
    host: { id: 'maya-osei', name: 'Maya Osei' },
    brief: 'Six loops, labelled, before the artist lands. Maya pays on delivery, not on vibes.',
    pay: 200,
    xp: 110,
    reputation: 3,
    followers: 15,
    careerXp: 90,
    requires: { reputation: 0, careers: ['producer', 'dj'], day: 1 },
    window: { open: 9, close: 20 },
  },
  {
    id: 'current-live-segment',
    venueId: 'the-current',
    kind: 'media',
    title: 'Live segment on 91.7',
    host: { id: 'skye-adeyemi', name: 'Skye Adeyemi' },
    brief: 'A nine-minute slot between the news and the midnight rotation. Skye books the ones who talk like people.',
    pay: 150,
    xp: 90,
    reputation: 4,
    followers: 60,
    careerXp: 40,
    requires: { reputation: 0, day: 1 },
    window: { open: 18, close: 2 },
  },
  {
    id: 'vega-call-back',
    venueId: 'vega-casting',
    kind: 'media',
    title: 'Commercial call-back',
    host: { id: 'marisol-vega', name: 'Marisol Vega' },
    brief: 'They cut the shortlist to four. Marisol can put you in the room on a second camera.',
    pay: 220,
    xp: 100,
    reputation: 3,
    followers: 35,
    careerXp: 50,
    requires: { reputation: 2, careers: ['actor', 'creator'], day: 1 },
    window: { open: 9, close: 18 },
  },
  {
    id: 'festival-gate-crew',
    venueId: 'meridian-festival',
    kind: 'promotion',
    title: 'Work the festival gate',
    host: { id: 'ivy-sloane', name: 'Ivy Sloane' },
    brief: 'Two hundred people an hour and one clipboard between them. Promotion starts outside the fence.',
    pay: 190,
    xp: 95,
    reputation: 2,
    followers: 30,
    careerXp: 40,
    requires: { reputation: 4, careers: ['promoter', 'entrepreneur', 'creator'], day: 2 },
    window: { open: 12, close: 23 },
  },
  {
    id: 'vault-members-close',
    venueId: 'the-vault',
    kind: 'dj',
    title: 'Close the members room',
    host: { id: 'rome-castellanos', name: 'Rome Castellanos' },
    brief: 'Rome only hands the close to somebody the booths already know by name. The room stays after the bar.',
    pay: 460,
    xp: 210,
    reputation: 7,
    followers: 75,
    careerXp: 95,
    requires: { reputation: 10, careers: ['dj'], trust: 4, day: 3 },
    window: { open: 22, close: 5 },
  },
  {
    id: 'northside-studio-introduction',
    venueId: 'studio-808',
    kind: 'production',
    title: 'Northside artist development session',
    host: { id: 'maya-osei', name: 'Maya Osei' },
    brief: 'Northside has put an emerging artist in the room. Build a session plan and deliver a clean first pass.',
    pay: 420,
    xp: 190,
    reputation: 5,
    followers: 45,
    careerXp: 110,
    requires: { careers: ['artist', 'producer', 'dj'], agencyUnlock: 'studio-introductions', day: 1 },
    window: { open: 10, close: 22 },
  },
  {
    id: 'crown-label-showcase',
    venueId: 'the-crown',
    kind: 'performance',
    title: 'Crown label showcase',
    host: { id: 'ivy-sloane', name: 'Ivy Sloane' },
    brief: 'A label showcase needs a reliable support act. The room is full of decision-makers, not just fans.',
    pay: 850,
    xp: 320,
    reputation: 10,
    followers: 180,
    careerXp: 160,
    requires: { careers: ['artist', 'producer', 'dj', 'creator'], agencyUnlock: 'label-showcase', day: 2 },
    window: { open: 19, close: 2 },
  },
  {
    id: 'vega-priority-callback',
    venueId: 'vega-casting',
    kind: 'media',
    title: 'Vega priority screen test',
    host: { id: 'marisol-vega', name: 'Marisol Vega' },
    brief: 'Your agent moved your tape to the front of the callback list. Deliver a focused screen test.',
    pay: 520,
    xp: 230,
    reputation: 6,
    followers: 65,
    careerXp: 130,
    requires: { careers: ['actor', 'creator'], agencyUnlock: 'audition-priority', day: 1 },
    window: { open: 9, close: 18 },
  },
  {
    id: 'harborline-festival-bid',
    venueId: 'harborline',
    kind: 'promotion',
    title: 'Harborline festival placement',
    host: { id: 'ade-okonkwo', name: 'Ade Okonkwo' },
    brief: 'Harborline is building the festival bill. Pitch a lineup, prove the draw and lock a placement.',
    pay: 760,
    xp: 280,
    reputation: 9,
    followers: 150,
    careerXp: 150,
    requires: { careers: ['promoter', 'dj', 'artist', 'entrepreneur'], agencyUnlock: 'festival-bids', day: 2 },
    window: { open: 12, close: 23 },
  },
  {
    id: 'current-radio-rotation',
    venueId: 'the-current',
    kind: 'media',
    title: 'The Current radio rotation campaign',
    host: { id: 'skye-adeyemi', name: 'Skye Adeyemi' },
    brief: 'Your representative secured a rotation test. Bring a clean master and a short on-air introduction.',
    pay: 390,
    xp: 180,
    reputation: 5,
    followers: 220,
    careerXp: 100,
    requires: { careers: ['creator', 'dj', 'artist'], agencyUnlock: 'radio-rotation', day: 1 },
    window: { open: 18, close: 2 },
  },
  {
    id: 'studio-808-creative-visual',
    venueId: 'studio-808',
    kind: 'media',
    title: 'Studio 808 creative visual package',
    host: { id: 'maya-osei', name: 'Maya Osei' },
    brief: 'The collective has paired a visual director with your next record. Deliver the treatment and production brief.',
    pay: 680,
    xp: 260,
    reputation: 8,
    followers: 120,
    careerXp: 140,
    requires: { careers: ['producer', 'artist', 'creator', 'actor'], agencyUnlock: 'music-video-crew', day: 1 },
    window: { open: 10, close: 22 },
  },
  {
    id: 'meridian-publishing-admin',
    venueId: 'studio-808',
    kind: 'production',
    title: 'Meridian publishing administration review',
    host: { id: 'maya-osei', name: 'Maya Osei' },
    brief: 'Audit the split sheet, register the new work and prepare a clean sync-licensing pack.',
    pay: 560,
    xp: 240,
    reputation: 7,
    followers: 40,
    careerXp: 150,
    requires: { careers: ['artist', 'producer'], agencyUnlock: 'publishing-admin', day: 2 },
    window: { open: 10, close: 21 },
  },
  {
    id: 'silverline-film-audition',
    venueId: 'vega-casting',
    kind: 'media',
    title: 'Silverline film audition',
    host: { id: 'marisol-vega', name: 'Marisol Vega' },
    brief: 'Your agent has secured a first-round feature audition. Prepare the scene and deliver the screen test.',
    pay: 720,
    xp: 290,
    reputation: 8,
    followers: 90,
    careerXp: 170,
    requires: { careers: ['actor', 'creator'], agencyUnlock: 'film-auditions', day: 2 },
    window: { open: 9, close: 18 },
  },
  {
    id: 'atlas-regional-tour-routing',
    venueId: 'harborline',
    kind: 'promotion',
    title: 'Atlas regional tour routing',
    host: { id: 'ade-okonkwo', name: 'Ade Okonkwo' },
    brief: 'Build a three-city route, confirm the venue holds and protect the guarantee against travel costs.',
    pay: 980,
    xp: 340,
    reputation: 11,
    followers: 210,
    careerXp: 180,
    requires: { careers: ['artist', 'dj', 'promoter', 'entrepreneur'], agencyUnlock: 'tour-routing', day: 2 },
    window: { open: 11, close: 22 },
  },
  {
    id: 'signal-brand-campaign',
    venueId: 'the-current',
    kind: 'media',
    title: 'Signal creator brand campaign',
    host: { id: 'skye-adeyemi', name: 'Skye Adeyemi' },
    brief: 'A brand wants a short-form series with your voice intact. Build the concept and deliver the first segment.',
    pay: 640,
    xp: 270,
    reputation: 8,
    followers: 260,
    careerXp: 150,
    requires: { careers: ['creator', 'artist', 'dj'], agencyUnlock: 'brand-campaigns', day: 2 },
    window: { open: 15, close: 2 },
  },
  {
    id: 'crown-private-room',
    venueId: 'the-crown',
    kind: 'performance',
    title: 'The Crown private room',
    host: { id: 'ivy-sloane', name: 'Ivy Sloane' },
    brief: 'Eleven minutes for the label table and nobody else on the floor. Ivy has watched you hold a room before.',
    pay: 640,
    xp: 300,
    reputation: 9,
    followers: 120,
    careerXp: 130,
    requires: { reputation: 16, trust: 4, day: 4 },
    window: { open: 20, close: 3 },
  },
];

const TEMPLATE_BY_ID = new Map(OPPORTUNITY_TEMPLATES.map((entry) => [entry.id, entry]));

function nightOf(day, hour) {
  return bookingNight(day, hour);
}

function hashSeed(value) {
  let hash = 2166136261;
  const text = String(value ?? '');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededOrder(list, seed) {
  // A deterministic shuffle: the same career on the same night always sees the
  // same board, so reloading the tab cannot reroll the offers.
  const out = [...list];
  let state = seed || 1;
  for (let index = out.length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const pick = state % (index + 1);
    [out[index], out[pick]] = [out[pick], out[index]];
  }
  return out;
}

function normalizeOffer(raw) {
  if (!raw?.id || !raw.templateId || !TEMPLATE_BY_ID.has(raw.templateId)) return null;
  return { ...raw, day: Math.max(1, Number(raw.day) || 1) };
}

/** The opportunity block, without assuming it exists. */
export function readOpportunities(save) {
  const raw = save?.world?.opportunities;
  const day = Math.max(0, Number(raw?.day) || 0);
  const offers = Array.isArray(raw?.offers) ? raw.offers.map(normalizeOffer).filter(Boolean) : [];
  const history = Array.isArray(raw?.history) ? raw.history.slice(-HISTORY_LIMIT) : [];
  return { day, offers, history };
}

function withOpportunities(save, state, at) {
  return {
    ...save,
    world: {
      ...(save.world || {}),
      opportunities: {
        day: state.day,
        offers: state.offers.slice(0, 12),
        history: (state.history || []).slice(-HISTORY_LIMIT),
      },
    },
    modified: at,
  };
}

/** Why a template is or is not on offer for this career. */
export export function opportunityRequirement(template, save, { day = 1 } = {}) {
  const requires = template.requires || {};
  const reputation = save?.profile?.reputation || 0;
  const careerId = readCareer(save).careerId;
  if ((requires.day || 1) > (Number(day) || 1)) {
    return { ok: false, reason: `Opens on day ${requires.day}.` };
  }
  if ((requires.reputation || 0) > reputation) {
    return { ok: false, reason: `Needs ${requires.reputation} reputation.` };
  }
  if (Array.isArray(requires.careers) && requires.careers.length && !requires.careers.includes(careerId)) {
    return { ok: false, reason: `Posted for ${requires.careers.join(' / ')}.` };
  }
  if (requires.agencyUnlock) {
    const representation = save?.world?.representation || {};
    const contract = representation.contract;
    const today = Math.max(1, Number(day) || 1);
    if (contract?.status !== 'active' || Number(contract.endsDay) < today || !contract.unlocks?.includes(requires.agencyUnlock)) {
      return { ok: false, reason: 'Requires an active representation agreement with the right agency.' };
    }
  }
  const trustNeeded = Number(requires.trust) || 0;
  if (trustNeeded > 0) {
    const relationship = relationshipFor(save, template.host?.id);
    if (relationship.trust < trustNeeded) {
      return {
        ok: false,
        reason: `${template.host?.name || 'The host'} needs a history with you first (${relationship.trust}/${trustNeeded} nights).`,
      };
    }
  }
  return { ok: true, reason: '' };
}

/**
 * Roll the board for a new night. Idempotent: once the block is stamped with
 * the current night, calling again changes nothing. An accepted opportunity
 * whose night has passed is settled as missed here, because this is the first
 * place the career notices the clock moved.
 */
export function ensureOpportunities(save, { day, hour, at = Date.now() } = {}) {
  if (!save?.profile) return { ok: false, changed: false, save, missed: [] };
  const night = nightOf(day ?? save.world?.day, hour ?? save.world?.hour);
  const state = readOpportunities(save);
  if (state.day === night) return { ok: true, changed: false, save, missed: [], offers: state.offers };

  const missed = [];
  let next = save;
  const stillOpen = [];
  state.offers.forEach((offer) => {
    if (offer.status === 'accepted' && (Number(offer.deadlineNight) || 0) < night) {
      const settled = applyMissed(next, offer, { at, night });
      next = settled.save;
      missed.push(settled.entry);
      stillOpen.push(settled.offer);
      return;
    }
    stillOpen.push(offer);
  });

  const eligible = OPPORTUNITY_TEMPLATES.filter(
    (template) => opportunityRequirement(template, next, { day: night }).ok,
  );
  const careerId = readCareer(next).careerId;
  const seed = hashSeed(`${next.profile?.id || next.profile?.name || 'career'}:${night}`);
  const ordered = seededOrder(eligible, seed);
  const seededRank = new Map(ordered.map((template, index) => [template.id, index]));
  ordered.sort((a, b) => {
    // A signed representative's introductions are surfaced before general
    // district posts, so the contract's access has a visible gameplay effect.
    const aAgency = a.requires?.agencyUnlock ? 0 : 1;
    const bAgency = b.requires?.agencyUnlock ? 0 : 1;
    if (aAgency !== bAgency) return aAgency - bAgency;
    // The career's own work comes first; within a rung the night's seeded order
    // decides. Sorting by the authored file order instead would pin the board to
    // the same four posts every night, and the studio's recording session
    // (authored first) would permanently hide its production beat pack.
    const aOwn = Array.isArray(a.requires?.careers) && a.requires.careers.includes(careerId) ? 0 : 1;
    const bOwn = Array.isArray(b.requires?.careers) && b.requires.careers.includes(careerId) ? 0 : 1;
    if (aOwn !== bOwn) return aOwn - bOwn;
    return (seededRank.get(a.id) ?? 99) - (seededRank.get(b.id) ?? 99);
  });

  // One post per venue: a district with two queues at the same door is a bug.
  const seenVenues = new Set();
  const fresh = [];
  ordered.forEach((template) => {
    if (fresh.length >= BOARD_SIZE || seenVenues.has(template.venueId)) return;
    seenVenues.add(template.venueId);
    // A host who keeps putting you in the room pays above the posted rate. This
    // is the same relationship record, read out loud: no second progression.
    const relationship = relationshipFor(next, template.host.id);
    const relationshipBonus = relationship.trust >= 4 ? 0.2 : relationship.trust >= 2 ? 0.1 : 0;
    fresh.push({
      id: `opp-${night}-${template.id}`,
      templateId: template.id,
      kind: template.kind,
      venueId: template.venueId,
      title: template.title,
      hostId: template.host.id,
      hostName: template.host.name,
      brief: template.brief,
      pay: Math.round(template.pay * (1 + relationshipBonus)),
      xp: template.xp,
      reputation: template.reputation,
      followers: Math.round(template.followers * (1 + relationshipBonus)),
      hostStanding: relationship.standing,
      hostTrust: relationship.trust,
      relationshipBonus,
      careerXp: template.careerXp,
      skill: OPPORTUNITY_KINDS[template.kind]?.skill || 'performance',
      day: night,
      window: { ...template.window },
      deadlineNight: night,
      deadlineHour: template.window.close,
      status: 'open',
      postedAt: at,
    });
  });

  // An unaccepted post does not follow the player into the next night: the
  // board is re-rolled, and the hosts who were ignored are simply not on it.
  const offers = [...fresh, ...stillOpen.filter((offer) => offer.status !== 'open')];
  const history = readOpportunities(next).history;
  next = withOpportunities(next, { day: night, offers, history }, at);
  return { ok: true, changed: true, save: next, missed, offers: fresh };
}

function applyMissed(save, offer, { at, night }) {
  const entry = historyEntry(offer, 'missed', { at, night });
  const reputation = Math.max(0, (save.profile?.reputation || 0) - 3);
  let next = {
    ...save,
    profile: { ...save.profile, reputation },
    world: { ...(save.world || {}) },
    modified: at,
  };
  next = recordBookingMissed(next, { npcId: offer.hostId, venueId: offer.venueId, night, at });
  const state = readOpportunities(save);
  next = withOpportunities(next, { day: state.day, offers: state.offers, history: [...state.history, entry] }, at);
  return { save: next, offer: { ...offer, status: 'missed', closedAt: at }, entry };
}

function historyEntry(offer, status, { at, night } = {}) {
  return {
    id: offer.id,
    templateId: offer.templateId,
    kind: offer.kind,
    venueId: offer.venueId,
    venueName: venueById(offer.venueId)?.name || offer.venueId,
    title: offer.title,
    hostId: offer.hostId,
    hostName: offer.hostName,
    status,
    pay: status === 'completed' ? offer.pay : 0,
    xp: status === 'completed' ? offer.xp : 0,
    reputation: status === 'completed' ? offer.reputation : 0,
    followers: status === 'completed' ? offer.followers : 0,
    careerXp: status === 'completed' ? offer.careerXp : 0,
    night: night || offer.day,
    at,
  };
}

/** The open opportunity posted at one venue, if any. */
export function availableOpportunityAt(save, venueId) {
  const state = readOpportunities(save);
  return state.offers.find((offer) => offer.venueId === venueId && offer.status === 'open') || null;
}

/** The accepted opportunity the player is currently due to work. */
export function activeOpportunityAt(save, venueId) {
  const state = readOpportunities(save);
  return (
    state.offers.find(
      (offer) => offer.status === 'accepted' && (venueId ? offer.venueId === venueId : true),
    ) || null
  );
}

export function acceptOpportunity(save, { id, day, hour, at = Date.now() } = {}) {
  const state = readOpportunities(save);
  const offer = state.offers.find((entry) => entry.id === id);
  if (!offer) return { ok: false, message: 'That opportunity is not on the board.' };
  if (offer.status !== 'open') return { ok: false, save, message: 'That opportunity is already taken.' };
  const night = nightOf(day ?? save.world?.day, hour ?? save.world?.hour);
  const template = TEMPLATE_BY_ID.get(offer.templateId);
  const check = opportunityRequirement(template, save, { day: night });
  if (!check.ok) return { ok: false, message: check.reason };
  // The booking board allows one played night; freelance work allows one live
  // job at a time, so two hosts cannot be told yes for the same hour.
  const live = state.offers.find((entry) => entry.status === 'accepted');
  if (live && live.id !== offer.id) {
    return { ok: false, message: `Finish ${live.title} first, or let the deadline pass.` };
  }
  const accepted = { ...offer, status: 'accepted', acceptedAt: at, acceptedNight: night };
  const offers = state.offers.map((entry) => (entry.id === offer.id ? accepted : entry));
  const next = withOpportunities(save, { day: state.day, offers, history: state.history }, at);
  return {
    ok: true,
    save: next,
    offer: accepted,
    line: `${offer.hostName} · ${offer.title}. ${venueById(offer.venueId)?.name || ''}`.trim(),
  };
}

export function declineOpportunity(save, { id, at = Date.now() } = {}) {
  const state = readOpportunities(save);
  const offer = state.offers.find((entry) => entry.id === id);
  if (!offer) return { ok: false, message: 'That opportunity is not on the board.' };
  if (offer.status !== 'open') return { ok: false, message: 'That opportunity is already settled.' };
  const declined = { ...offer, status: 'declined', closedAt: at };
  const offers = state.offers.map((entry) => (entry.id === offer.id ? declined : entry));
  const entry = historyEntry(offer, 'declined', { at });
  const next = withOpportunities(save, { day: state.day, offers, history: [...state.history, entry] }, at);
  return {
    ok: true,
    save: next,
    offer: declined,
    line: `${offer.hostName} · passed on ${offer.title}. The post comes down.`,
  };
}

/**
 * Settle an accepted opportunity after the player has actually worked the
 * room. One settlement per opportunity: replaying the room pays the room, not
 * the job.
 */
export function completeOpportunity(save, { id = null, venueId = null, day, hour, at = Date.now() } = {}) {
  const state = readOpportunities(save);
  const offer = state.offers.find(
    (entry) => entry.status === 'accepted' && (id ? entry.id === id : entry.venueId === venueId),
  );
  if (!offer) return { ok: false, save, message: 'No accepted opportunity is due here.' };
  const night = nightOf(day ?? save.world?.day, hour ?? save.world?.hour);
  if ((Number(offer.deadlineNight) || 0) < night) {
    const missed = applyMissed(save, offer, { at, night });
    return { ok: false, missed: true, save: missed.save, offer: missed.offer, message: 'The deadline passed.' };
  }

  const template = TEMPLATE_BY_ID.get(offer.templateId);
  const career = readCareer(save);
  const careerXp = career.xp + (offer.careerXp || 0);
  const flags = readFlags(save);
  const rank = rankFor(career.track, careerXp, flags);
  const xp = (save.profile?.xp || 0) + (offer.xp || 0);
  const skills = { ...(save.profile?.skills || {}) };
  if (offer.skill) skills[offer.skill] = Math.min(20, (Number(skills[offer.skill]) || 0) + 1);

  const venueState = save.world?.venues?.[offer.venueId] || {};

  let next = {
    ...save,
    profile: {
      ...save.profile,
      cash: Math.max(0, (save.profile?.cash || 0) + (offer.pay || 0)),
      reputation: Math.max(0, (save.profile?.reputation || 0) + (offer.reputation || 0)),
      xp,
      skills,
    },
    progress: { ...save.progress, level: levelForXp(xp).level, xp },
    world: {
      ...(save.world || {}),
      career: {
        ...(save.world?.career || {}),
        careerId: career.careerId,
        xp: careerXp,
        rankIndex: rank.index,
        gigs: (career.gigs || 0) + 1,
        history: [
          ...(career.history || []),
          {
            kind: 'opportunity',
            opportunityId: offer.id,
            title: offer.title,
            venueId: offer.venueId,
            careerXp: offer.careerXp || 0,
            rank: rank.rank?.name || '',
            at,
          },
        ].slice(-12),
      },
      venues: {
        ...(save.world?.venues || {}),
        [offer.venueId]: { ...venueState, following: (venueState.following || 0) + (offer.followers || 0) },
      },
      opportunities: save.world?.opportunities,
    },
    modified: at,
  };

  next = recordBookingPlayed(next, {
    npcId: offer.hostId,
    venueId: offer.venueId,
    night,
    at,
  });

  const completed = { ...offer, status: 'completed', completedAt: at, closedAt: at };
  const offers = state.offers.map((entry) => (entry.id === offer.id ? completed : entry));
  const entry = historyEntry(offer, 'completed', { at, night });
  next = withOpportunities(next, { day: state.day, offers, history: [...state.history, entry] }, at);

  return {
    ok: true,
    save: next,
    offer: completed,
    entry,
    reward: {
      cash: offer.pay || 0,
      xp: offer.xp || 0,
      reputation: offer.reputation || 0,
      followers: offer.followers || 0,
      careerXp: offer.careerXp || 0,
      rank: rank.rank?.name || '',
      skill: offer.skill || null,
      kind: template?.kind || offer.kind,
    },
    line: `${offer.hostName}: “${completed.title} — that is the one I will bring up.”`,
  };
}

/**
 * The settlement any completed room work triggers. An activity that passed an
 * action and the plain door/console shift both come through here, so a job
 * closes on any work at its venue rather than only on activities that happen to
 * carry an action id. One settlement per job: the second call reports nothing
 * due and pays nothing.
 */
export function settleOpportunityAfterVenueWork(save, { venueId, day, hour, at = Date.now() } = {}) {
  if (!venueId) return { ok: false, settled: false, save, message: 'No venue.' };
  if (!activeOpportunityAt(save, venueId)) {
    return { ok: false, settled: false, save, message: 'No accepted opportunity is due here.' };
  }
  const result = completeOpportunity(save, { venueId, day, hour, at });
  return { ...result, settled: !!result.ok };
}

/** Phone view: what is on the board, what is live, what just happened. */
export function opportunityBoard(save, { day, hour } = {}) {
  const night = nightOf(day ?? save.world?.day, hour ?? save.world?.hour);
  const state = readOpportunities(save);
  const onThisNight = state.day === night;
  const offers = onThisNight ? state.offers : [];
  return {
    night,
    sets: state.day,
    open: offers
      .filter((offer) => offer.status === 'open')
      .map((offer) => {
        const relationship = relationshipFor(save, offer.hostId);
        return {
          ...offer,
          venueName: venueById(offer.venueId)?.name || offer.venueId,
          hostStanding: relationship.standing,
          hoursLabel: `${String(offer.window.open).padStart(2, '0')}:00 – ${String(offer.window.close).padStart(2, '0')}:00`,
        };
      }),
    active: offers
      .filter((offer) => offer.status === 'accepted')
      .map((offer) => ({
        ...offer,
        venueName: venueById(offer.venueId)?.name || offer.venueId,
        hostStanding: relationshipFor(save, offer.hostId).standing,
      })),
    history: [...state.history]
      .reverse()
      .slice(0, 6)
      .map((entry) => ({
        ...entry,
        statusLabel:
          entry.status === 'completed' ? 'Played' : entry.status === 'missed' ? 'Missed' : 'Passed',
      })),
    summary: {
      played: state.history.filter((entry) => entry.status === 'completed').length,
      missed: state.history.filter((entry) => entry.status === 'missed').length,
      passed: state.history.filter((entry) => entry.status === 'declined').length,
    },
  };
}
