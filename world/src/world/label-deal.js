/**
 * TGG World — the Northside Label follow-on.
 *
 * A clean take is not the end of the night: it is a phone call. This module is
 * the label's half of it — the door on Studio Row, the offer a clean session
 * opens, and the two ways a player can answer it. Accepting signs one deal and
 * pays an advance against the existing career ladders; passing keeps the
 * masters and takes the smaller, slower reputation.
 *
 * There is no label roster, contract engine or second career here. The whole
 * state is `world.label`, and the only things it touches are cash, XP,
 * reputation, career XP and the studio's following.
 */
import { readCareer, applyCareerRewards, awardCareerXp } from './careers.js';
import { readVenueState } from './venues.js';
import { qualifiesForLabel, takeSummary } from './studio-recording.js';

export const NORTHSIDE_LABEL = {
  id: 'northside-label',
  name: 'Northside Label & Management',
  contactId: 'imani-rowe',
  // The buzzer beside the office door on Studio Row, drawn by studio-row.js.
  point: { x: -97.5, z: -110.6, radius: 2.4, label: 'Northside Label & Management · buzzer' },
};

/**
 * What a Northside deal actually promises, in writing. The royalty is a term of
 * a *release agreement*, not a field that pays by itself: `releaseTrack` copies
 * this rate onto the track the player releases, and only a released track earns.
 */
export const NORTHSIDE_TERMS = {
  royaltyPct: 45,
  covers: 'next-session',
  coveredSessions: 1,
  label: 'Northside keeps the master and pays 45% of the record’s revenue.',
};

export const LABEL_ADVANCE = 750;
export const LABEL_XP = 180;
export const LABEL_CAREER_XP = 120;
export const LABEL_REPUTATION = 6;
export const LABEL_FOLLOWING = 80;
export const PASS_REPUTATION = 2;

const STATUSES = new Set(['none', 'offer', 'signed', 'passed']);

/**
 * A signed deal always has written terms. A deal signed before the terms block
 * existed is read with Northside's standard terms — and still pays nothing until
 * a track is released. The legacy top-level `deal.royalty` is deliberately not
 * read anywhere: it is data, not an entitlement.
 */
function dealTerms(deal) {
  const terms = deal?.terms && typeof deal.terms === 'object' ? deal.terms : null;
  const rate = Number(terms?.royaltyPct);
  return {
    royaltyPct: Number.isFinite(rate) && rate > 0 && rate < 100 ? rate : NORTHSIDE_TERMS.royaltyPct,
    covers: terms?.covers || NORTHSIDE_TERMS.covers,
    label: terms?.label || NORTHSIDE_TERMS.label,
  };
}

/** Read `world.label` without mutating the save. */
export function readLabelDeal(save) {
  const raw = save?.world?.label || {};
  const status = STATUSES.has(raw.status) ? raw.status : 'none';
  const deal = raw.deal && typeof raw.deal === 'object' ? { ...raw.deal, terms: dealTerms(raw.deal) } : null;
  const covered = deal
    ? Number.isInteger(deal.coveredSessions)
      ? Math.max(0, deal.coveredSessions)
      : deal.signedAt
        ? NORTHSIDE_TERMS.coveredSessions
        : 0
    : 0;
  const followUp = raw.followUp && typeof raw.followUp === 'object'
    ? { ...raw.followUp, coveredSessions: Math.max(0, Number(raw.followUp.coveredSessions) || 0) }
    : null;
  return {
    status,
    offer: raw.offer || null,
    deal,
    terms: dealTerms(deal),
    coveredSessions: covered,
    followUp,
    history: Array.isArray(raw.history) ? raw.history.slice(-6) : [],
  };
}

/** The one covered Studio 808 session a signed deal buys. */
export function northsideSession(save) {
  const label = readLabelDeal(save);
  if (label.status !== 'signed') {
    return { available: false, left: 0, source: null, reason: 'Northside is paying for rooms they signed, not before.' };
  }
  if (label.coveredSessions > 0) {
    return { available: true, left: label.coveredSessions, source: 'deal' };
  }
  const followUp = label.followUp?.status === 'offer' ? label.followUp : null;
  if (followUp?.coveredSessions > 0) {
    return { available: true, left: followUp.coveredSessions, source: 'follow-up' };
  }
  return {
    available: false,
    left: 0,
    source: null,
    used: true,
    reason: followUp
      ? 'The follow-up room is used. The desk rate is the only room left.'
      : 'The covered session is used. The desk rate is the only room left.',
  };
}

/** Spend one covered session: the deal's first, or the follow-up's later. */
export function consumeNorthsideSession(save, { at = Date.now() } = {}) {
  const label = readLabelDeal(save);
  if (label.status !== 'signed') return { ok: false, save };
  if (label.coveredSessions > 0) {
    const deal = { ...label.deal, coveredSessions: label.coveredSessions - 1 };
    return {
      ok: true,
      source: 'deal',
      left: deal.coveredSessions,
      save: withLabel(
        save,
        { deal, history: [...label.history, { kind: 'covered-session', at }] },
        at,
      ),
    };
  }
  const followUp = label.followUp;
  if (followUp?.status === 'offer' && followUp.coveredSessions > 0) {
    const next = { ...followUp, coveredSessions: followUp.coveredSessions - 1 };
    return {
      ok: true,
      source: 'follow-up',
      left: next.coveredSessions,
      save: withLabel(
        save,
        { followUp: next, history: [...label.history, { kind: 'follow-up-session', at }] },
        at,
      ),
    };
  }
  return { ok: false, save };
}

/**
 * The second chance Northside writes when the first record moves: a better
 * rate on the next master and one more room the label pays for. It is stored
 * on the same label block, so it cannot outlive the deal that offered it.
 */
export function offerLabelFollowUp(save, { rate = 55, day = 1, trackId = null, basedOn = null, line = '', at = Date.now() } = {}) {
  const label = readLabelDeal(save);
  if (label.status !== 'signed') return { ok: false, reason: 'No Northside deal.', save };
  if (label.followUp) return { ok: false, already: true, save, followUp: label.followUp };
  const followUp = {
    status: 'offer',
    rate: Math.max(1, Math.min(90, Number(rate) || 55)),
    coveredSessions: 1,
    day,
    trackId,
    basedOn,
    line,
    at,
  };
  return {
    ok: true,
    followUp,
    save: withLabel(
      save,
      {
        followUp,
        history: [...label.history, { kind: 'follow-up', day, rate: followUp.rate, at }],
      },
      at,
    ),
  };
}

/** The follow-up rate was used on a real Northside release; it pays once. */
export function useFollowUpRelease(save, { trackId = null, day = 1, at = Date.now() } = {}) {
  const label = readLabelDeal(save);
  if (!label.followUp || label.followUp.status !== 'offer') return save;
  return withLabel(
    save,
    {
      followUp: { ...label.followUp, status: 'used' },
      history: [...label.history, { kind: 'follow-up-used', day, trackId, at }],
    },
    at,
  );
}

function withLabel(save, label, at = Date.now()) {
  return {
    ...save,
    world: { ...(save.world || {}), label: { ...(save.world?.label || {}), ...label } },
    modified: at,
  };
}

/**
 * Open the label's offer when the take qualifies. Called once, at settlement,
 * with the scored take — not from the log or the phone.
 */
export function unlockLabelOffer(save, { take, day = 1, hour = 22, at = Date.now() } = {}) {
  if (!qualifiesForLabel(take)) return { ok: false, reason: 'not-clean', save };
  const current = readLabelDeal(save);
  if (current.status === 'signed') return { ok: false, reason: 'signed', save };
  if (current.status === 'offer') return { ok: true, already: true, save, offer: current.offer };

  const offer = {
    take: {
      grade: take.grade,
      gradeLabel: take.gradeLabel,
      percent: take.percent,
      beatLabel: take.beatLabel,
      mixLabel: take.mixLabel,
    },
    label: takeSummary(take),
    day,
    hour,
    advance: LABEL_ADVANCE,
  };
  return {
    ok: true,
    save: withLabel(save, { status: 'offer', offer, offeredAt: at }, at),
    offer,
  };
}

/**
 * What the buzzer says. One prompt for every state the label can be in; the
 * release desk is the same door once there is a master to talk about.
 */
export function labelPrompt(save, { masters = 0 } = {}) {
  const label = readLabelDeal(save);
  const count = Math.max(0, Number(masters) || 0);
  if (label.status === 'offer') {
    return {
      action: 'offer',
      label: `Press E for the Northside meeting · they heard the take`,
      labelState: label,
    };
  }
  if (label.status === 'signed') {
    if (count > 0) {
      const followUp = label.followUp?.status === 'offer' ? label.followUp : null;
      return {
        action: 'release',
        label: `Press E · Northside release desk · ${count} master${count === 1 ? '' : 's'} · ${
          followUp ? `${followUp.rate}% follow-up` : `${label.terms.royaltyPct}% royalty`
        }`,
        labelState: label,
      };
    }
    return {
      action: 'signed',
      label: `Press E to check in at Northside · signed · advance $${label.deal?.advance ?? LABEL_ADVANCE}`,
      labelState: label,
    };
  }
  if (label.status === 'passed') {
    if (count > 0) {
      return {
        action: 'release',
        label: `Press E · release desk · your own masters · ${count} master${count === 1 ? '' : 's'}`,
        labelState: label,
      };
    }
    return { action: 'passed', label: 'Northside Label · passed · the masters stayed yours', labelState: label };
  }
  if (count > 0) {
    return { action: 'release', label: `Press E · release desk · your own masters · ${count} master${count === 1 ? '' : 's'}`, labelState: label };
  }
  return { action: 'none', label: 'Northside Label & Management · second floor · no appointment', labelState: label };
}

/**
 * Sign: an advance against the existing wallet, career XP on the existing
 * ladder, reputation and the studio's following. The deal is the record.
 */
export function signLabelDeal(save, { at = Date.now() } = {}) {
  const label = readLabelDeal(save);
  if (label.status !== 'offer') return { ok: false, reason: 'No offer is on the table.', save };
  if (!readCareer(save).careerId) return { ok: false, reason: 'No career to sign with.', save };

  const deal = {
    advance: LABEL_ADVANCE,
    signedDay: label.offer?.day ?? null,
    signedAt: at,
    take: label.offer?.take || null,
    // The terms are the deal: a royalty only exists for a track released under
    // them, and one covered session is what turns the deal into a second master.
    terms: { ...NORTHSIDE_TERMS },
    coveredSessions: NORTHSIDE_TERMS.coveredSessions,
  };
  const state = readVenueState(save, 'studio-808');
  let next = withLabel(
    save,
    {
      status: 'signed',
      deal,
      history: [...label.history, { kind: 'signed', advance: LABEL_ADVANCE, day: deal.signedDay, at }],
    },
    at,
  );
  next = {
    ...next,
    world: {
      ...next.world,
      venues: {
        ...(next.world?.venues || {}),
        'studio-808': { ...state, following: (state.following || 0) + LABEL_FOLLOWING, label: 'Northside' },
      },
    },
  };
  next = applyCareerRewards(next, { cash: LABEL_ADVANCE, reputation: LABEL_REPUTATION, xp: LABEL_XP, at });
  next = awardCareerXp(next, LABEL_CAREER_XP, { at });

  return {
    ok: true,
    save: next,
    deal,
    cash: LABEL_ADVANCE,
    xp: LABEL_XP,
    careerXp: LABEL_CAREER_XP,
    reputation: LABEL_REPUTATION,
    following: LABEL_FOLLOWING,
    line: `Signed to Northside. $${LABEL_ADVANCE} against the next record, and the studio keeps your name on the wall.`,
  };
}

/** Pass: keep the masters, take the slower road, and the label remembers it. */
export function passLabelDeal(save, { at = Date.now() } = {}) {
  const label = readLabelDeal(save);
  if (label.status !== 'offer') return { ok: false, reason: 'No offer is on the table.', save };
  let next = withLabel(
    save,
    {
      status: 'passed',
      history: [...label.history, { kind: 'passed', day: label.offer?.day ?? null, at }],
    },
    at,
  );
  next = applyCareerRewards(next, { reputation: PASS_REPUTATION, xp: 40, at });
  return {
    ok: true,
    save: next,
    reputation: PASS_REPUTATION,
    line: 'You keep the masters. Northside keeps the number, and says the door stays open.',
  };
}
