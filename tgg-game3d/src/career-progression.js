// Pure career progression rules for TGG World. This module is deliberately
// storage-agnostic: callers must persist its result through the campaign's
// verified save writer rather than introducing a parallel browser save key.

import { CAREER_OPTIONS } from './player-profile.js';

export const CAREER_LEVEL_THRESHOLDS = Object.freeze([0, 100, 250, 500, 850, 1300, 1900, 2700, 3700, 5000]);
export const CAREER_MILESTONE_LIMIT = 256;
export const CAREER_XP_LIMIT = 1_000_000;
export const CAREER_REPUTATION_LIMIT = 100_000;

const CAREER_IDS = new Set(CAREER_OPTIONS.map((career) => career.id));
const CAREER_ALIASES = Object.freeze({
  filmmaker: 'actor-filmmaker',
  creator: 'content-creator',
  entrepreneur: 'entertainment-entrepreneur',
  promoter: 'event-promoter',
});
const canonicalCareerId = (id) => CAREER_ALIASES[id] ?? id;
export const CAREER_LEVEL_MAX = CAREER_LEVEL_THRESHOLDS.length;
export const CAREER_NOT_SELECTED = 'No career selected · choose your path on the start card';

/**
 * The campaign beats that already exist in the shared save-v3 journal. Every ID
 * is written by cargo-mission-progress.js, maya-story-progress.js or the Act I
 * run record — this table adds rewards, never scenes or characters.
 */
export const CAREER_EVENT_LABELS = Object.freeze({
  'airport-cargo:van-collected': 'Collected the TGG cargo van',
  'airport-cargo:cargo-loaded': 'Loaded the Salt Flats cargo',
  'airport-cargo:cargo-delivered': 'Delivered the cargo to the airfield',
  'airport-cargo:van-returned': 'Returned the cargo van to TGG HQ',
  'maya:met': 'Met Maya at Studio 808',
  'maya:assignments-complete': 'Cleared the Studio 808 assignment',
  'maya:dante-met': 'Met Dante in the Studio 808 live room',
  'maya:recording-complete': 'Recorded a take at Studio 808',
  'maya:review-approved': 'Passed a Studio 808 mix review',
  'maya:release-complete': 'Released a Studio 808 record',
  'act1:run-complete': 'Completed an Act I courier run',
});

/**
 * Which existing beats advance each career, and by how much. A career only
 * earns from its own lane, so the same Studio 808 release is worth more
 * reputation to a DJ than XP to a producer. No beat is moved or reordered.
 */
export const CAREER_MILESTONES = Object.freeze({
  artist: Object.freeze({
    'maya:recording-complete': Object.freeze({ xp: 140, reputation: 10 }),
    'maya:review-approved': Object.freeze({ xp: 90, reputation: 8 }),
    'maya:release-complete': Object.freeze({ xp: 260, reputation: 30 }),
    'act1:run-complete': Object.freeze({ xp: 60, reputation: 4 }),
  }),
  producer: Object.freeze({
    'maya:assignments-complete': Object.freeze({ xp: 120, reputation: 6 }),
    'maya:recording-complete': Object.freeze({ xp: 160, reputation: 10 }),
    'maya:review-approved': Object.freeze({ xp: 120, reputation: 12 }),
    'maya:release-complete': Object.freeze({ xp: 300, reputation: 24 }),
  }),
  dj: Object.freeze({
    'maya:met': Object.freeze({ xp: 60, reputation: 12 }),
    'maya:dante-met': Object.freeze({ xp: 60, reputation: 10 }),
    'maya:review-approved': Object.freeze({ xp: 100, reputation: 18 }),
    'maya:release-complete': Object.freeze({ xp: 180, reputation: 40 }),
    'act1:run-complete': Object.freeze({ xp: 40, reputation: 3 }),
  }),
  'actor-filmmaker': Object.freeze({
    'maya:assignments-complete': Object.freeze({ xp: 110, reputation: 8 }),
    'maya:review-approved': Object.freeze({ xp: 140, reputation: 12 }),
    'maya:release-complete': Object.freeze({ xp: 220, reputation: 26 }),
  }),
  'content-creator': Object.freeze({
    'maya:met': Object.freeze({ xp: 70, reputation: 14 }),
    'maya:assignments-complete': Object.freeze({ xp: 90, reputation: 14 }),
    'maya:release-complete': Object.freeze({ xp: 200, reputation: 44 }),
  }),
  'entertainment-entrepreneur': Object.freeze({
    'airport-cargo:cargo-delivered': Object.freeze({ xp: 120, reputation: 10 }),
    'airport-cargo:van-returned': Object.freeze({ xp: 160, reputation: 14 }),
    'maya:release-complete': Object.freeze({ xp: 240, reputation: 26 }),
  }),
  'event-promoter': Object.freeze({
    'airport-cargo:cargo-loaded': Object.freeze({ xp: 110, reputation: 8 }),
    'airport-cargo:van-returned': Object.freeze({ xp: 180, reputation: 18 }),
    'maya:met': Object.freeze({ xp: 50, reputation: 8 }),
    'maya:release-complete': Object.freeze({ xp: 160, reputation: 22 }),
  }),
});
const boundedInteger = (value, max) => (
  Number.isFinite(value) && value >= 0 ? Math.min(max, Math.floor(value)) : 0
);

function normalizeMilestones(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 96)
    .map((id) => {
      const clean = id.trim();
      const separator = clean.indexOf(':');
      if (separator < 0) return clean;
      const prefix = clean.slice(0, separator);
      const canonical = canonicalCareerId(prefix);
      return canonical === prefix ? clean : `${canonical}${clean.slice(separator)}`;
    }))].slice(-CAREER_MILESTONE_LIMIT);
}

export function careerLevelForXp(xp) {
  const total = boundedInteger(xp, CAREER_XP_LIMIT);
  let level = 1;
  for (let index = 1; index < CAREER_LEVEL_THRESHOLDS.length; index += 1) {
    if (total < CAREER_LEVEL_THRESHOLDS[index]) break;
    level = index + 1;
  }
  return level;
}

export function emptyCareerProgression() {
  return Object.fromEntries(CAREER_OPTIONS.map(({ id }) => [id, {
    xp: 0,
    reputation: 0,
    level: 1,
    completedMilestones: [],
  }]));
}

/** True when any career carries earned progression worth writing to a save. */
export function hasCareerProgress(value) {
  // Normalization returns the seven empty lanes for junk input, so only real
  // awards may add a `career` field to a save document.
  return Object.values(normalizeCareerProgression(value)).some(
    (entry) => entry.xp > 0 || entry.reputation > 0 || entry.completedMilestones.length > 0,
  );
}

export function normalizeCareerProgression(value) {
  const normalized = emptyCareerProgression();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return normalized;
  // Read both canonical and pre-canonical save keys. If both exist, preserve the
  // stronger record and union milestone IDs instead of dropping older progress.
  for (const [storedId, entry] of Object.entries(value)) {
    const id = canonicalCareerId(storedId);
    if (!CAREER_IDS.has(id) || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const previous = normalized[id];
    const xp = Math.max(previous.xp, boundedInteger(entry.xp, CAREER_XP_LIMIT));
    const reputation = Math.max(previous.reputation, boundedInteger(entry.reputation, CAREER_REPUTATION_LIMIT));
    normalized[id] = {
      xp,
      reputation,
      level: careerLevelForXp(xp),
      completedMilestones: [...new Set([
        ...previous.completedMilestones,
        ...normalizeMilestones(entry.completedMilestones),
      ])].slice(-CAREER_MILESTONE_LIMIT),
    };
  }
  return normalized;
}

/**
 * Award one career milestone exactly once. The caller supplies the selected
 * career and a stable milestone ID; repeating a completed ID is a no-op.
 */
export function awardCareerProgress(value, careerId, award = {}) {
  careerId = canonicalCareerId(careerId);
  const current = normalizeCareerProgression(value);
  if (!CAREER_IDS.has(careerId)) {
    return { changed: false, reason: 'unknown-career', progression: current };
  }
  const milestoneId = typeof award.milestoneId === 'string' ? award.milestoneId.trim() : '';
  if (!milestoneId || milestoneId.length > 96) {
    return { changed: false, reason: 'invalid-milestone', progression: current };
  }
  const career = current[careerId];
  if (career.completedMilestones.includes(milestoneId)) {
    return { changed: false, reason: 'already-awarded', progression: current };
  }
  const xp = boundedInteger(career.xp + boundedInteger(award.xp, 10000), CAREER_XP_LIMIT);
  const reputation = boundedInteger(
    career.reputation + boundedInteger(award.reputation, 1000),
    CAREER_REPUTATION_LIMIT,
  );
  const next = {
    ...current,
    [careerId]: {
      xp,
      reputation,
      level: careerLevelForXp(xp),
      completedMilestones: [...career.completedMilestones, milestoneId].slice(-CAREER_MILESTONE_LIMIT),
    },
  };
  return {
    changed: true,
    reason: 'awarded',
    progression: next,
    reward: {
      careerId,
      milestoneId,
      xpAwarded: boundedInteger(award.xp, 10000),
      reputationAwarded: boundedInteger(award.reputation, 1000),
      levelBefore: career.level,
      levelAfter: careerLevelForXp(xp),
      leveledUp: careerLevelForXp(xp) > career.level,
    },
  };
}

/** The reward a career earns for one existing campaign beat, or null. */
export function careerMilestoneFor(careerId, eventId) {
  careerId = canonicalCareerId(careerId);
  if (!CAREER_IDS.has(careerId) || typeof eventId !== 'string') return null;
  const reward = CAREER_MILESTONES[careerId]?.[eventId];
  if (!reward) return null;
  return Object.freeze({
    careerId,
    eventId,
    // Stable across devices and replays: the same beat can only pay once.
    milestoneId: `${careerId}:${eventId}`,
    label: CAREER_EVENT_LABELS[eventId] ?? eventId,
    xp: reward.xp,
    reputation: reward.reputation,
  });
}

/**
 * Award the career reward for one campaign beat. Unknown careers and beats are
 * no-ops, and a beat that career already banked returns reason 'already-awarded'.
 */
export function awardCareerEvent(value, careerId, eventId) {
  const milestone = careerMilestoneFor(careerId, eventId);
  if (!milestone) {
    return {
      changed: false,
      reason: 'no-milestone',
      progression: normalizeCareerProgression(value),
    };
  }
  const result = awardCareerProgress(value, careerId, milestone);
  return result.changed ? { ...result, milestone } : result;
}

/**
 * The persisted shape: earned XP, reputation and milestone IDs only. Level is
 * derived from XP on read, so it is never written to a save — a stale or
 * hand-edited level can then never disagree with the XP it belongs to.
 */
export function careerProgressionSnapshot(value) {
  const normalized = normalizeCareerProgression(value);
  const snapshot = {};
  for (const [id, entry] of Object.entries(normalized)) {
    snapshot[id] = {
      xp: entry.xp,
      reputation: entry.reputation,
      completedMilestones: [...entry.completedMilestones],
    };
  }
  return snapshot;
}

/** Every career's own milestones, in the order they can be earned. */
export function careerMilestones(careerId) {
  careerId = canonicalCareerId(careerId);
  return Object.freeze(
    Object.keys(CAREER_MILESTONES[careerId] ?? {})
      .map((eventId) => careerMilestoneFor(careerId, eventId))
      .filter(Boolean),
  );
}

/** The first milestone this career has not banked yet, or null when all are in. */
export function nextCareerMilestone(value, careerId) {
  careerId = canonicalCareerId(careerId);
  const entry = normalizeCareerProgression(value)[careerId];
  if (!entry) return null;
  return careerMilestones(careerId)
    .find((milestone) => !entry.completedMilestones.includes(milestone.milestoneId)) ?? null;
}

/** Level, XP, reputation and milestone counts for one career lane. */
export function careerProgressSummary(value, careerId) {
  careerId = canonicalCareerId(careerId);
  const entry = normalizeCareerProgression(value)[careerId];
  if (!entry) return null;
  const milestones = careerMilestones(careerId);
  const level = careerLevelForXp(entry.xp);
  return Object.freeze({
    careerId,
    xp: entry.xp,
    reputation: entry.reputation,
    level,
    levelFloorXp: CAREER_LEVEL_THRESHOLDS[level - 1],
    nextLevelXp: level < CAREER_LEVEL_MAX ? CAREER_LEVEL_THRESHOLDS[level] : null,
    xpToNextLevel: level < CAREER_LEVEL_MAX ? CAREER_LEVEL_THRESHOLDS[level] - entry.xp : 0,
    milestoneCount: milestones.filter((milestone) => entry.completedMilestones.includes(milestone.milestoneId)).length,
    milestoneTotal: milestones.length,
    completedMilestones: entry.completedMilestones,
  });
}

/** One compact HUD line. Careers with long labels are bounded by CAREER_OPTIONS. */
export function careerStatusLabel(value, careerId) {
  careerId = canonicalCareerId(careerId);
  const summary = careerProgressSummary(value, careerId);
  if (!summary) return CAREER_NOT_SELECTED;
  const label = CAREER_OPTIONS.find((career) => career.id === careerId)?.label ?? careerId;
  return `${label.toUpperCase()} · LVL ${summary.level} · ${summary.xp} XP · ${summary.reputation} REP`;
}

/**
 * Fold two career maps together without ever lowering a record: XP and
 * reputation keep the higher value, milestones keep the union.
 */
export function mergeCareerProgression(mine, theirs) {
  const current = normalizeCareerProgression(mine);
  const incoming = normalizeCareerProgression(theirs);
  const merged = emptyCareerProgression();
  for (const id of CAREER_IDS) {
    const a = current[id];
    const b = incoming[id];
    const xp = Math.max(a.xp, b.xp);
    merged[id] = {
      xp,
      reputation: Math.max(a.reputation, b.reputation),
      level: careerLevelForXp(xp),
      completedMilestones: [...new Set([...a.completedMilestones, ...b.completedMilestones])]
        .slice(-CAREER_MILESTONE_LIMIT),
    };
  }
  return merged;
}
