/**
 * TGG World — support slots.
 *
 * A scene that knows your name starts putting you on other people's bills. This
 * module is the catalog of fictional headliners, the deterministic nightly
 * offers they make, and the lifecycle of one accepted slot. It never pays a
 * show: `live-circuit.js` settles a support night through the same scoring,
 * career rewards and promoter memory as any other room, and closes the offer
 * exactly once.
 *
 * Offers are derived from progress, never rolled at random: the room's scene
 * reputation and recognition, the promoter's confidence and the best night that
 * room has actually seen decide who asks.
 */
import { bookingNight } from './bookings.js';
import { promoterTerms } from './promoters.js';
import { readScene } from './scenes.js';
import { venueById } from './venues.js';

/** A small, grounded roster: one headliner per circuit room, plus a Vault double bill. */
export const SUPPORT_ARTISTS = [
  {
    id: 'kite-season',
    name: 'Kite Season',
    genre: 'Indie four-piece',
    level: 'Neon Room headliner',
    venueId: 'neon-room',
    audience: 420,
    following: 95,
    guarantee: 240,
    minSongs: 2,
    maxSongs: 3,
    requirement: { reputation: 14, recognition: 1, trust: 1, best: 42 },
    line: 'Kite Season sold the Neon Room out twice on the same tape. You open, then they close.',
    stageLine: 'Kite Season are already in the back, counting the door. Do not lose their crowd.',
  },
  {
    id: 'mara-voss',
    name: 'Mara Voss',
    genre: 'Dark synth-pop',
    level: 'Touring artist',
    venueId: 'the-vault',
    audience: 620,
    following: 140,
    guarantee: 380,
    minSongs: 3,
    maxSongs: 3,
    requirement: { reputation: 24, recognition: 2, trust: 2, best: 50 },
    line: 'Mara Voss is touring the record and Rome wants a local opener he can trust.',
    stageLine: 'Mara Voss watches from the booth. The members room will compare you to her.',
  },
  {
    id: 'harrow-line',
    name: 'Harrow Line',
    genre: 'Noise-rock',
    level: 'Vault headliner',
    venueId: 'the-vault',
    audience: 700,
    following: 170,
    guarantee: 460,
    minSongs: 3,
    maxSongs: 3,
    requirement: { reputation: 38, recognition: 3, trust: 3, best: 56 },
    line: 'Harrow Line only take locals who have already held the Vault on their own.',
    stageLine: 'Harrow Line’s amps are already stacked. Their crowd did not come for you.',
  },
  {
    id: 'solene',
    name: 'SOLENE',
    genre: 'Afro-fusion',
    level: 'Festival headliner',
    venueId: 'meridian-festival',
    audience: 3400,
    following: 320,
    guarantee: 760,
    minSongs: 2,
    maxSongs: 3,
    requirement: { reputation: 40, recognition: 3, trust: 3, best: 58 },
    line: 'SOLENE is closing the second stage. Keon has one support slot and a field that arrived early.',
    stageLine: 'SOLENE’s band is soundchecking behind you. The field is already full.',
  },
];

const ARTIST_BY_ID = new Map(SUPPORT_ARTISTS.map((artist) => [artist.id, artist]));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const amount = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

export function supportArtistById(id) {
  return ARTIST_BY_ID.get(id) || null;
}

export function readSupportSlots(save) {
  const raw = save?.world?.supportSlots;
  return {
    day: Number(raw?.day) || 0,
    offers: Array.isArray(raw?.offers) ? raw.offers : [],
    history: Array.isArray(raw?.history) ? raw.history.slice(-16) : [],
  };
}

function withSupportSlots(save, state, at) {
  return {
    ...save,
    world: {
      ...(save.world || {}),
      supportSlots: {
        day: state.day,
        offers: state.offers,
        history: state.history,
        updatedAt: at,
      },
    },
    modified: at,
  };
}

export function supportOfferById(save, id) {
  return readSupportSlots(save).offers.find((offer) => offer.id === id) || null;
}

/** Tonight's accepted support slot at this room, if the bill is yours. */
export function acceptedSupportFor(save, { venueId, day, hour } = {}) {
  const night = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  if (!night) return null;
  const state = readSupportSlots(save);
  if (state.day !== night) return null;
  return (
    state.offers.find(
      (offer) => offer.status === 'accepted' && offer.night === night && offer.venueId === venueId,
    ) || null
  );
}

function trustOf(standing, venueId) {
  return clamp(Math.round(amount(standing?.[venueId]?.trust)), 0, 5);
}

function offerFor(save, artist, { night, shared, standing }) {
  const scene = readScene(save, artist.venueId);
  const terms = promoterTerms(artist.venueId, 0);
  const trust = trustOf(standing, artist.venueId);
  const guarantee = Math.round(artist.guarantee * (shared ? 1.3 : 1)) + trust * 15;
  const threshold = (terms?.threshold || 45) + 5;
  const requirement = artist.requirement;
  const meets =
    scene.reputation >= requirement.reputation &&
    scene.recognition >= requirement.recognition &&
    trust >= requirement.trust &&
    scene.best >= requirement.best;
  const requirementsLine = `Needs ${requirement.reputation} scene reputation, recognition ${requirement.recognition}/5, ${terms?.promoter?.name || 'the promoter'} confidence ${requirement.trust}/5 and a ${requirement.best}+ night here.`;
  return {
    id: `support-${night}-${artist.id}`,
    kind: 'support',
    artistId: artist.id,
    artistName: artist.name,
    genre: artist.genre,
    level: artist.level,
    headlinerLine: artist.stageLine,
    venueId: artist.venueId,
    venueName: venueById(artist.venueId)?.name || artist.venueId,
    promoterId: terms?.promoter?.id || artist.venueId,
    promoterName: terms?.promoter?.name || 'Promoter',
    night,
    title: `${shared ? 'Shared bill' : 'Opening slot'} · ${artist.name}`,
    slot: shared ? 'shared bill' : 'opening slot',
    guarantee,
    following: Math.round(artist.following * (shared ? 1.2 : 1)),
    audience: artist.audience + (shared ? 80 : 0),
    threshold,
    minSongs: artist.minSongs,
    maxSongs: artist.maxSongs,
    newestRequired: true,
    requirement,
    requirementsLine,
    conditions: `${artist.minSongs}${artist.minSongs === artist.maxSongs ? '' : `–${artist.maxSongs}`} released songs including your newest release. The room came for ${artist.name}; hold it before they arrive.`,
    line: artist.line,
    status: meets ? 'received' : 'locked',
    createdAt: night,
  };
}

/**
 * Who can ask tonight. One artist per room — the biggest name whose gate the
 * player has actually cleared — so the board never turns into a list of names.
 */
export function supportCandidates(save, { night, standing } = {}) {
  const best = new Map();
  SUPPORT_ARTISTS.forEach((artist) => {
    // A room that already knows your name offers a shared bill, not the same
    // opening slot again: better guarantee, a bigger crowd, the same set gate.
    const scene = readScene(save, artist.venueId);
    const shared = scene.recognition >= artist.requirement.recognition + 2;
    const offer = offerFor(save, artist, { night, shared, standing });
    const previous = best.get(artist.venueId);
    if (!previous || (offer.status === 'received' && previous.status !== 'received')) {
      best.set(artist.venueId, offer);
    } else if (offer.status === 'received' && previous.status === 'received') {
      const higher = offer.requirement.reputation > previous.requirement.reputation ? offer : previous;
      best.set(artist.venueId, higher);
    }
  });
  return [...best.values()].filter((offer) => offer.status === 'received');
}

/** Locked hints for the phone: who is close, and what they still need. */
export function lockedSupportHints(save, { standing } = {}) {
  return SUPPORT_ARTISTS.map((artist) => {
    const scene = readScene(save, artist.venueId);
    const trust = trustOf(standing, artist.venueId);
    const requirement = artist.requirement;
    const gaps = [];
    if (scene.reputation < requirement.reputation) gaps.push(`${requirement.reputation} scene reputation (${scene.reputation})`);
    if (scene.recognition < requirement.recognition) gaps.push(`recognition ${requirement.recognition}/5 (${scene.recognition})`);
    if (trust < requirement.trust) gaps.push(`confidence ${requirement.trust}/5 (${trust})`);
    if (scene.best < requirement.best) gaps.push(`a ${requirement.best}+ night here (${scene.best || 0})`);
    return {
      artistId: artist.id,
      artistName: artist.name,
      genre: artist.genre,
      venueId: artist.venueId,
      venueName: venueById(artist.venueId)?.name || artist.venueId,
      eligible: gaps.length === 0,
      line: gaps.length ? `Needs ${gaps.join(' · ')}.` : 'Ready for the bill.',
    };
  });
}

/**
 * Roll the support bill for a new night. Idempotent. Unplayed offers expire;
 * an accepted slot that never got played is recorded as missed with no cash and
 * no scene penalty, so the next night can still open the door.
 */
export function ensureSupportOffers(save, { day, hour, standing = {}, at = Date.now() } = {}) {
  const night = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  if (!night) return { save, changed: false, offers: [] };
  const state = readSupportSlots(save);
  if (state.day === night) return { save, changed: false, offers: state.offers };

  const history = [...state.history];
  state.offers.forEach((offer) => {
    if (offer.status === 'accepted') {
      history.push({ ...offer, status: 'missed', closedAt: at });
    } else if (offer.status === 'received') {
      history.push({ ...offer, status: 'expired', closedAt: at + 1 });
    }
  });
  const offers = supportCandidates(save, { night, standing }).map((offer, index) => ({
    ...offer,
    createdAt: at + index,
  }));
  const next = withSupportSlots(save, { day: night, offers, history: history.slice(-16) }, at);
  return { save: next, changed: true, offers };
}

export function acceptSupportOffer(save, { id, day, hour, standing = {}, at = Date.now() } = {}) {
  const night = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  const state = readSupportSlots(save);
  if (!night || state.day !== night) return { ok: false, reason: 'The bill has not refreshed for tonight.' };
  const offer = state.offers.find((entry) => entry.id === id);
  if (!offer) return { ok: false, reason: 'That slot is no longer on the bill.' };
  if (offer.status === 'accepted') return { ok: true, save, offer };
  if (offer.status !== 'received') return { ok: false, reason: `That slot is already ${offer.status}.` };
  if (state.offers.some((entry) => entry.status === 'accepted')) {
    return { ok: false, reason: 'One bill a night. You already took a support slot.' };
  }
  const board = save?.world?.bookings;
  if (board?.day === night && Array.isArray(board.offers)) {
    if (board.offers.some((entry) => entry.status === 'accepted')) {
      return { ok: false, reason: 'You already have a room tonight. One bill a night.' };
    }
  }
  const accepted = { ...offer, status: 'accepted', acceptedAt: at };
  const next = withSupportSlots(
    save,
    { ...state, offers: state.offers.map((entry) => (entry.id === id ? accepted : entry)) },
    at,
  );
  return { ok: true, save: next, offer: accepted };
}

export function declineSupportOffer(save, { id, day, hour, at = Date.now() } = {}) {
  const night = bookingNight(day ?? save?.world?.day, hour ?? save?.world?.hour);
  const state = readSupportSlots(save);
  const offer = state.offers.find((entry) => entry.id === id);
  if (!night || state.day !== night || !offer) return { ok: false, reason: 'That slot is no longer on the bill.' };
  if (offer.status !== 'received') return { ok: false, reason: `That slot is already ${offer.status}.` };
  const declined = { ...offer, status: 'declined', declinedAt: at, closedAt: at };
  const next = withSupportSlots(
    save,
    {
      ...state,
      offers: state.offers.map((entry) => (entry.id === id ? declined : entry)),
      history: [...state.history, declined].slice(-16),
    },
    at,
  );
  return { ok: true, save: next, offer: declined };
}

/**
 * Close the accepted slot after it has been played. Called from Live Circuit
 * settlement with the night the slot was scheduled for; exactly once.
 */
export function closeSupportOffer(save, { id, success, quality = 0, cash = 0, following = 0, at = Date.now() } = {}) {
  const state = readSupportSlots(save);
  const offer = state.offers.find((entry) => entry.id === id);
  if (!offer || offer.status !== 'accepted') return null;
  const status = success ? 'completed' : 'failed';
  const closed = {
    ...offer,
    status,
    closedAt: at,
    completedAt: success ? at : undefined,
    result: { success: !!success, quality: Math.round(amount(quality)), cash: amount(cash), following: amount(following) },
  };
  const next = withSupportSlots(
    save,
    {
      ...state,
      offers: state.offers.map((entry) => (entry.id === id ? closed : entry)),
      history: [...state.history, closed].slice(-16),
    },
    at,
  );
  return { save: next, offer: closed };
}

/** Phone summary: tonight's bill, the roster and the locked gates. */
export function supportSummary(save, { standing = {} } = {}) {
  const night = bookingNight(save?.world?.day, save?.world?.hour);
  const state = readSupportSlots(save);
  const offers = state.day === night ? state.offers : [];
  const current = offers.filter((offer) => offer.status === 'received' || offer.status === 'accepted');
  return {
    night,
    offers: current,
    accepted: current.find((offer) => offer.status === 'accepted') || null,
    artists: SUPPORT_ARTISTS.map((artist) => ({
      id: artist.id,
      name: artist.name,
      genre: artist.genre,
      level: artist.level,
      venueId: artist.venueId,
      venueName: venueById(artist.venueId)?.name || artist.venueId,
      line: artist.line,
    })),
    gates: lockedSupportHints(save, { standing }).filter((hint) => !hint.eligible).slice(0, 3),
    history: state.history
      .filter((offer) => offer.status === 'completed' || offer.status === 'failed' || offer.status === 'missed')
      .slice(-4)
      .reverse(),
  };
}
