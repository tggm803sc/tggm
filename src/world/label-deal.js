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

export const LABEL_ADVANCE = 750;
export const LABEL_XP = 180;
export const LABEL_CAREER_XP = 120;
export const LABEL_REPUTATION = 6;
export const LABEL_FOLLOWING = 80;
export const PASS_REPUTATION = 2;

const STATUSES = new Set(['none', 'offer', 'signed', 'passed']);

/** Read `world.label` without mutating the save. */
export function readLabelDeal(save) {
  const raw = save?.world?.label || {};
  const status = STATUSES.has(raw.status) ? raw.status : 'none';
  return {
    status,
    offer: status === 'offer' ? raw.offer || null : raw.offer && status === 'signed' ? raw.offer : null,
    deal: raw.deal || null,
    history: Array.isArray(raw.history) ? raw.history.slice(-6) : [],
  };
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

/** What the buzzer says. One prompt for every state the label can be in. */
export function labelPrompt(save) {
  const label = readLabelDeal(save);
  if (label.status === 'offer') {
    return {
      action: 'offer',
      label: `Press E for the Northside meeting · they heard the take`,
      labelState: label,
    };
  }
  if (label.status === 'signed') {
    return {
      action: 'signed',
      label: `Press E to check in at Northside · signed · advance $${label.deal?.advance ?? LABEL_ADVANCE}`,
      labelState: label,
    };
  }
  if (label.status === 'passed') {
    return { action: 'passed', label: 'Northside Label · passed · the masters stayed yours', labelState: label };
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
    royalty: 45,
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
