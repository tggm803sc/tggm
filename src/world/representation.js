/**
 * TGG World — talent representation and agency network.
 *
 * This is the player-facing entertainment business layer, separate from the
 * TGG AI Production Agency used to build the game. Existing career XP,
 * reputation, relationships and wallet remain the progression authorities.
 * Representation adds contacts, written terms, commission and booking access;
 * it never invents a payout or silently changes a master-rights deal.
 */
import { readCareer, readFlags } from './careers.js';
import { relationshipFor } from './relationships.js';

export const REPRESENTATION_VERSION = 1;
export const REPRESENTATION_HISTORY_LIMIT = 24;
export const REPRESENTATION_BOARD_SIZE = 4;

export const INDUSTRY_AGENCIES = [
  {
    id: 'northside-management',
    name: 'Northside Label & Management',
    type: 'independent-label',
    focus: ['artist', 'producer', 'dj'],
    pitch: 'Artist development, independent releases and long-term catalog strategy.',
    style: 'artist-first',
    commissionRange: [10, 15],
  },
  {
    id: 'crown-records',
    name: 'Crown Records',
    type: 'major-label',
    focus: ['artist', 'producer', 'dj', 'creator'],
    pitch: 'National campaigns, label budgets, major distribution and high-pressure delivery.',
    style: 'high-reach',
    commissionRange: [18, 25],
  },
  {
    id: 'vega-talent',
    name: 'Vega Talent & Casting',
    type: 'talent-agency',
    focus: ['actor', 'creator'],
    pitch: 'Auditions, commercial representation, screen roles and filmmaker introductions.',
    style: 'career-builder',
    commissionRange: [10, 15],
  },
  {
    id: 'harborline-live',
    name: 'Harborline Live Group',
    type: 'live-events',
    focus: ['promoter', 'dj', 'artist', 'entrepreneur'],
    pitch: 'Venue residencies, festival slots, touring and sponsorship introductions.',
    style: 'deal-maker',
    commissionRange: [12, 18],
  },
  {
    id: 'current-media',
    name: 'The Current Media House',
    type: 'media-management',
    focus: ['creator', 'dj', 'artist'],
    pitch: 'Radio, creator partnerships, interviews, distribution and brand campaigns.',
    style: 'audience-growth',
    commissionRange: [12, 20],
  },
  {
    id: 'studio-808-collective',
    name: 'Studio 808 Creative Collective',
    type: 'creative-management',
    focus: ['producer', 'artist', 'creator', 'actor'],
    pitch: 'Recording, visuals, collaborative projects and independent creative ownership.',
    style: 'creator-owned',
    commissionRange: [8, 12],
  },

  {
    id: 'meridian-publishing',
    name: 'Meridian Music Publishing',
    type: 'publishing-administration',
    focus: ['artist', 'producer'],
    pitch: 'Publishing administration, sync licensing, splits and catalog protection.',
    style: 'rights-first',
    commissionRange: [8, 12],
  },
  {
    id: 'silverline-screen',
    name: 'Silverline Screen & Film',
    type: 'film-and-television',
    focus: ['actor', 'creator'],
    pitch: 'Film auditions, director introductions, production roles and screen opportunities.',
    style: 'screen-career',
    commissionRange: [10, 15],
  },
  {
    id: 'atlas-touring',
    name: 'Atlas Touring & Live',
    type: 'tour-management',
    focus: ['artist', 'dj', 'promoter', 'entrepreneur'],
    pitch: 'Regional routing, tour support, venue residencies and festival negotiations.',
    style: 'road-ready',
    commissionRange: [12, 18],
  },
  {
    id: 'signal-creators',
    name: 'Signal Creator Network',
    type: 'creator-management',
    focus: ['creator', 'artist', 'dj'],
    pitch: 'Brand campaigns, audience development, platform partnerships and distribution.',
    style: 'audience-first',
    commissionRange: [12, 18],
  },
];

export const INDUSTRY_AGENTS = [
  {
    id: 'imani-rowe',
    name: 'Imani Rowe',
    title: 'Artist Manager',
    agencyId: 'northside-management',
    contactNpcId: 'imani-rowe',
    careers: ['artist', 'producer', 'dj'],
    minimumReputation: 0,
    minimumTrust: 0,
    commissionPct: 12,
    termDays: 14,
    advance: 350,
    signingBonus: 2,
    unlocks: ['independent-release', 'studio-introductions'],
    voice: 'Direct, protective and honest about the fine print.',
  },
  {
    id: 'harlan-voss',
    name: 'Harlan Voss',
    title: 'President & A&R',
    agencyId: 'crown-records',
    contactNpcId: 'ivy-sloane',
    careers: ['artist', 'producer', 'dj', 'creator'],
    minimumReputation: 12,
    minimumTrust: 1,
    commissionPct: 22,
    termDays: 28,
    advance: 2400,
    signingBonus: 5,
    unlocks: ['major-campaign', 'label-showcase', 'brand-introductions'],
    voice: 'Polished, patient and exacting about ownership.',
  },
  {
    id: 'marisol-vega',
    name: 'Marisol Vega',
    title: 'Talent Agent',
    agencyId: 'vega-talent',
    contactNpcId: 'marisol-vega',
    careers: ['actor', 'creator'],
    minimumReputation: 2,
    minimumTrust: 0,
    commissionPct: 10,
    termDays: 21,
    advance: 250,
    signingBonus: 3,
    unlocks: ['audition-priority', 'commercial-callbacks', 'screen-tests'],
    voice: 'Practical, fair and fiercely protective of the work.',
  },
  {
    id: 'rome-castellanos',
    name: 'Rome Castellanos',
    title: 'Live Booking Manager',
    agencyId: 'harborline-live',
    contactNpcId: 'rome-castellanos',
    careers: ['promoter', 'dj', 'artist', 'entrepreneur'],
    minimumReputation: 4,
    minimumTrust: 1,
    commissionPct: 15,
    termDays: 14,
    advance: 600,
    signingBonus: 3,
    unlocks: ['venue-residency', 'festival-bids', 'tour-support'],
    voice: 'Big promises, hard numbers, and a deal for every room.',
  },
  {
    id: 'skye-adeyemi',
    name: 'Skye Adeyemi',
    title: 'Media & Creator Manager',
    agencyId: 'current-media',
    contactNpcId: 'skye-adeyemi',
    careers: ['creator', 'dj', 'artist'],
    minimumReputation: 1,
    minimumTrust: 1,
    commissionPct: 14,
    termDays: 14,
    advance: 200,
    signingBonus: 2,
    unlocks: ['radio-rotation', 'creator-campaigns', 'interview-bookings'],
    voice: 'Quiet, observant and focused on audience that actually stays.',
  },
  {
    id: 'lena-park',
    name: 'Lena Park',
    title: 'Creative Representation',
    agencyId: 'studio-808-collective',
    contactNpcId: 'maya-osei',
    careers: ['producer', 'artist', 'creator', 'actor'],
    minimumReputation: 0,
    minimumTrust: 0,
    commissionPct: 9,
    termDays: 10,
    advance: 150,
    signingBonus: 1,
    unlocks: ['music-video-crew', 'creative-collaborations', 'independent-projects'],
    voice: 'Fast, visual and collaborative; she wants the work to speak.',
  },

  {
    id: 'nadine-rowe',
    name: 'Nadine Rowe',
    title: 'Music Publishing Manager',
    agencyId: 'meridian-publishing',
    contactNpcId: 'maya-osei',
    careers: ['artist', 'producer'],
    minimumReputation: 4,
    minimumTrust: 1,
    commissionPct: 10,
    termDays: 21,
    advance: 400,
    signingBonus: 3,
    unlocks: ['publishing-admin', 'sync-licensing'],
    voice: 'Careful with the paperwork and relentless about your splits.',
  },
  {
    id: 'juno-reyes',
    name: 'Juno Reyes',
    title: 'Film & Television Agent',
    agencyId: 'silverline-screen',
    contactNpcId: 'marisol-vega',
    careers: ['actor', 'creator'],
    minimumReputation: 3,
    minimumTrust: 1,
    commissionPct: 12,
    termDays: 21,
    advance: 500,
    signingBonus: 3,
    unlocks: ['film-auditions', 'director-introductions'],
    voice: 'Knows every casting room and never wastes a callback.',
  },
  {
    id: 'ade-okonkwo',
    name: 'Ade Okonkwo',
    title: 'Tour & Festival Agent',
    agencyId: 'atlas-touring',
    contactNpcId: 'rome-castellanos',
    careers: ['artist', 'dj', 'promoter', 'entrepreneur'],
    minimumReputation: 5,
    minimumTrust: 1,
    commissionPct: 16,
    termDays: 28,
    advance: 900,
    signingBonus: 4,
    unlocks: ['tour-routing', 'regional-residencies'],
    voice: 'Thinks in routes, guarantees, load-ins and sell-through.',
  },
  {
    id: 'zara-kade',
    name: 'Zara Kade',
    title: 'Brand & Creator Agent',
    agencyId: 'signal-creators',
    contactNpcId: 'skye-adeyemi',
    careers: ['creator', 'artist', 'dj'],
    minimumReputation: 4,
    minimumTrust: 1,
    commissionPct: 15,
    termDays: 14,
    advance: 350,
    signingBonus: 3,
    unlocks: ['brand-campaigns', 'distribution-deals'],
    voice: 'Turns a real audience into partnerships without selling the voice.',
  },
];

const AGENT_BY_ID = new Map(INDUSTRY_AGENTS.map((agent) => [agent.id, agent]));
const AGENCY_BY_ID = new Map(INDUSTRY_AGENCIES.map((agency) => [agency.id, agency]));

function cleanNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function historyEntry(kind, fields, at) {
  const key = fields.agentId || fields.contractId || fields.agencyId || 'event';
  return { id: `rep-${kind}-${key}-${at}`, kind, ...fields, at };
}

export function readRepresentation(save) {
  const raw = save?.world?.representation || {};
  const contract = raw.contract && AGENT_BY_ID.has(raw.contract.agentId)
    ? { ...raw.contract }
    : null;
  return {
    version: REPRESENTATION_VERSION,
    boardDay: Math.max(0, cleanNumber(raw.boardDay)),
    offers: Array.isArray(raw.offers)
      ? raw.offers.filter((offer) => AGENT_BY_ID.has(offer?.agentId)).map((offer) => ({ ...offer }))
      : [],
    contract,
    agentTrust: raw.agentTrust && typeof raw.agentTrust === 'object' ? { ...raw.agentTrust } : {},
    history: Array.isArray(raw.history) ? raw.history.slice(-REPRESENTATION_HISTORY_LIMIT) : [],
    cooldownUntil: Math.max(0, cleanNumber(raw.cooldownUntil)),
    settledPayouts: Array.isArray(raw.settledPayouts) ? raw.settledPayouts.slice(-48) : [],
  };
}

function writeRepresentation(save, state, at = Date.now()) {
  return {
    ...save,
    world: {
      ...(save.world || {}),
      representation: {
        ...state,
        version: REPRESENTATION_VERSION,
        history: (state.history || []).slice(-REPRESENTATION_HISTORY_LIMIT),
      },
    },
    modified: at,
  };
}

function playerReputation(save) {
  return Math.max(0, cleanNumber(save?.profile?.reputation));
}

function eligibleAgent(save, agent) {
  const career = readCareer(save);
  if (!career.careerId || !agent.careers.includes(career.careerId)) return false;
  if (playerReputation(save) < agent.minimumReputation) return false;
  const storedTrust = cleanNumber(save?.world?.representation?.agentTrust?.[agent.id]);
  const hostTrust = relationshipFor(save, agent.contactNpcId).trust;
  if (agent.minimumTrust > 0 && Math.max(storedTrust, hostTrust) < agent.minimumTrust) return false;
  const flags = readFlags(save);
  if (agent.id === 'harlan-voss' && flags['crown-blacklist']) return false;
  return true;
}

function offerFor(agent, day) {
  const agency = AGENCY_BY_ID.get(agent.agencyId);
  return {
    id: `${agent.id}-day-${day}`,
    agentId: agent.id,
    agencyId: agent.agencyId,
    day,
    status: 'offered',
    commissionPct: agent.commissionPct,
    termDays: agent.termDays,
    advance: agent.advance,
    signingBonus: agent.signingBonus,
    unlocks: [...agent.unlocks],
    agencyName: agency?.name || 'Independent representation',
  };
}

/** Refresh the board once per in-game day. Reloading cannot reroll the offers. */
export function ensureRepresentationOffers(save, { day = save?.world?.day ?? 1, at = Date.now() } = {}) {
  let state = readRepresentation(save);
  const today = Math.max(1, Math.floor(cleanNumber(day, 1)));
  if (state.contract && state.contract.status === 'active' && state.contract.endsDay >= today) {
    const next = { ...state, boardDay: today, offers: [] };
    return { save: writeRepresentation(save, next, at), state: next };
  }
  if (state.contract && state.contract.status === 'active' && state.contract.endsDay < today) {
    state = {
      ...state,
      contract: { ...state.contract, status: 'expired' },
      offers: [],
      cooldownUntil: today + 1,
      history: [...state.history, historyEntry('expired', { agentId: state.contract.agentId, contractId: state.contract.id }, at)],
    };
    save = writeRepresentation(save, state, at);
  }
  if (state.boardDay === today) return { save, state };
  if (today < state.cooldownUntil) {
    const next = { ...state, boardDay: today, offers: [] };
    return { save: writeRepresentation(save, next, at), state: next };
  }
  const career = readCareer(save);
  const eligible = INDUSTRY_AGENTS.filter((agent) => eligibleAgent(save, agent));
  const seed = today * 31 + (career.careerId || '').split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const ranked = eligible
    .map((agent) => ({ agent, score: (seed * (agent.id.length + 7)) % 997 }))
    .sort((a, b) => a.score - b.score)
    .slice(0, REPRESENTATION_BOARD_SIZE)
    .map(({ agent }) => offerFor(agent, today));
  const next = { ...state, boardDay: today, offers: ranked };
  return { save: writeRepresentation(save, next, at), state: next };
}

/** Accept one written offer. A player can have one exclusive representative at a time. */
export function acceptRepresentationOffer(save, offerId, { day = save?.world?.day ?? 1, at = Date.now() } = {}) {
  const state = readRepresentation(save);
  const today = Math.max(1, Math.floor(cleanNumber(day, 1)));
  if (state.contract?.status === 'active' && state.contract.endsDay >= today) {
    return { ok: false, reason: 'You already have an active representative. Finish or end that agreement first.', save };
  }
  const offer = state.offers.find((entry) => entry.id === offerId && entry.status === 'offered');
  if (!offer) return { ok: false, reason: 'That offer is no longer on the table.', save };
  const agent = AGENT_BY_ID.get(offer.agentId);
  if (!agent || !eligibleAgent(save, agent)) return { ok: false, reason: 'The agent no longer represents your current career path.', save };
  const contract = {
    id: `contract-${agent.id}-${today}`,
    agentId: agent.id,
    agencyId: agent.agencyId,
    status: 'active',
    signedDay: today,
    endsDay: today + offer.termDays,
    commissionPct: offer.commissionPct,
    advance: offer.advance,
    signingBonus: offer.signingBonus,
    unlocks: [...offer.unlocks],
    exclusivity: 'career-bookings',
    rights: 'No master, publishing, likeness or ownership rights are transferred by this representation agreement.',
  };
  const history = [...state.history, historyEntry('signed', { agentId: agent.id, agencyId: agent.agencyId, contractId: contract.id }, at)];
  const nextState = { ...state, contract, offers: [], history };
  const wallet = Math.max(0, cleanNumber(save?.profile?.cash)) + offer.advance;
  const profile = {
    ...(save.profile || {}),
    cash: wallet,
    reputation: Math.max(0, cleanNumber(save?.profile?.reputation)) + offer.signingBonus,
  };
  return { ok: true, contract, save: writeRepresentation({ ...save, profile }, nextState, at) };
}

/** Declining is recorded but never costs reputation or cash. */
export function declineRepresentationOffer(save, offerId, { at = Date.now() } = {}) {
  const state = readRepresentation(save);
  const offer = state.offers.find((entry) => entry.id === offerId && entry.status === 'offered');
  if (!offer) return { ok: false, reason: 'That offer is no longer on the table.', save };
  const history = [...state.history, historyEntry('declined', { agentId: offer.agentId, agencyId: offer.agencyId }, at)];
  const next = { ...state, offers: state.offers.filter((entry) => entry.id !== offerId), history };
  return { ok: true, save: writeRepresentation(save, next, at) };
}

/** The agreement expires cleanly; it never silently renews. */
export function expireRepresentation(save, { day = save?.world?.day ?? 1, at = Date.now() } = {}) {
  const state = readRepresentation(save);
  const today = Math.max(1, Math.floor(cleanNumber(day, 1)));
  if (!state.contract || state.contract.status !== 'active' || state.contract.endsDay > today) {
    return { expired: false, save };
  }
  const history = [...state.history, historyEntry('expired', { agentId: state.contract.agentId, contractId: state.contract.id }, at)];
  const next = {
    ...state,
    contract: { ...state.contract, status: 'expired' },
    offers: [],
    cooldownUntil: today + 1,
  };
  return { expired: true, save: writeRepresentation(save, next, at), contract: next.contract };
}

/** Player may leave an agreement early; there is no hidden exit fee. */
export function endRepresentation(save, { day = save?.world?.day ?? 1, at = Date.now() } = {}) {
  const state = readRepresentation(save);
  if (!state.contract || state.contract.status !== 'active') return { ok: false, reason: 'No active representation agreement.', save };
  const history = [...state.history, historyEntry('ended', { agentId: state.contract.agentId, contractId: state.contract.id }, at)];
  const next = {
    ...state,
    contract: { ...state.contract, status: 'ended', endedDay: Math.max(1, Math.floor(cleanNumber(day, 1))) },
    offers: [],
    cooldownUntil: Math.max(1, Math.floor(cleanNumber(day, 1))) + 2,
  };
  return { ok: true, save: writeRepresentation(save, next, at), contract: next.contract };
}

/** Calculate a commission only when the caller settles a real paid booking. */
export function representationCommission(save, grossAmount) {
  const state = readRepresentation(save);
  const contract = state.contract;
  const gross = Math.max(0, cleanNumber(grossAmount));
  const today = Math.max(1, cleanNumber(save?.world?.day, 1));
  if (!contract || contract.status !== 'active' || contract.endsDay < today) return { gross, commission: 0, net: gross, agentId: null };
  const pct = Math.max(0, Math.min(30, cleanNumber(contract.commissionPct)));
  const commission = Math.min(gross, Math.round((gross * pct) / 100));
  return { gross, commission, net: gross - commission, agentId: contract.agentId, agencyId: contract.agencyId, commissionPct: pct };
}

/**
 * Apply the agreed cut to one real paid career booking or district opportunity.
 * Story rewards, advances, grants and independent master royalties are excluded.
 * sourceId makes settlement idempotent if a UI remount retries the callback.
 */
export function settleRepresentationCommission(save, grossAmount, { sourceId, at = Date.now() } = {}) {
  const state = readRepresentation(save);
  const gross = Math.max(0, cleanNumber(grossAmount));
  if (!sourceId || gross <= 0) return { save, gross, commission: 0, netCash: gross, agentId: null, skipped: true };
  if (state.settledPayouts.includes(sourceId)) {
    return { save, gross, commission: 0, netCash: gross, agentId: state.contract?.agentId || null, alreadySettled: true };
  }
  const split = representationCommission(save, gross);
  if (!split.commission) return { save, gross, commission: 0, netCash: gross, agentId: null };
  const wallet = Math.max(0, cleanNumber(save?.profile?.cash));
  const commission = Math.min(wallet, split.commission);
  const nextState = {
    ...state,
    settledPayouts: [...state.settledPayouts, sourceId].slice(-48),
    history: [...state.history, historyEntry('commission', {
      sourceId,
      agentId: split.agentId,
      agencyId: split.agencyId,
      gross,
      commission,
      net: gross - commission,
    }, at)],
  };
  const nextSave = {
    ...save,
    profile: { ...(save.profile || {}), cash: wallet - commission },
  };
  return {
    save: writeRepresentation(nextSave, nextState, at),
    gross,
    commission,
    netCash: gross - commission,
    agentId: split.agentId,
    agencyId: split.agencyId,
    commissionPct: split.commissionPct,
  };
}

/** Track real completed work; this is used to unlock the next meeting, not pay. */
export function recordAgentMeeting(save, agentId, { at = Date.now() } = {}) {
  const agent = AGENT_BY_ID.get(agentId);
  if (!agent) return { ok: false, save };
  const state = readRepresentation(save);
  const agentTrust = { ...state.agentTrust, [agentId]: Math.max(0, cleanNumber(state.agentTrust[agentId])) + 1 };
  const history = [...state.history, historyEntry('meeting', { agentId, agencyId: agent.agencyId }, at)];
  return { ok: true, save: writeRepresentation(save, { ...state, agentTrust, history }, at) };
}

export function representationSummary(save, { day = save?.world?.day ?? 1 } = {}) {
  const state = readRepresentation(save);
  const today = Math.max(1, Math.floor(cleanNumber(day, 1)));
  const contract = state.contract;
  const agent = contract ? AGENT_BY_ID.get(contract.agentId) : null;
  const agency = contract ? AGENCY_BY_ID.get(contract.agencyId) : null;
  return {
    contract,
    agent,
    agency,
    daysRemaining: contract?.status === 'active' ? Math.max(0, contract.endsDay - today) : 0,
    offers: state.offers.map((offer) => ({
      ...offer,
      agent: AGENT_BY_ID.get(offer.agentId),
      agency: AGENCY_BY_ID.get(offer.agencyId),
    })),
    agencies: INDUSTRY_AGENCIES,
  };
}

export { AGENT_BY_ID, AGENCY_BY_ID };
