// Pure career progression rules for TGG World. This module is deliberately
// storage-agnostic: callers must persist its result through the campaign's
// verified save writer rather than introducing a parallel browser save key.

import { CAREER_OPTIONS } from './player-profile.js';

export const CAREER_LEVEL_THRESHOLDS = Object.freeze([0, 100, 250, 500, 850, 1300, 1900, 2700, 3700, 5000]);
export const CAREER_MILESTONE_LIMIT = 256;
export const CAREER_XP_LIMIT = 1_000_000;
export const CAREER_REPUTATION_LIMIT = 100_000;

const CAREER_IDS = new Set(CAREER_OPTIONS.map((career) => career.id));
const boundedInteger = (value, max) => (
  Number.isFinite(value) && value >= 0 ? Math.min(max, Math.floor(value)) : 0
);

function normalizeMilestones(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 96)
    .map((id) => id.trim()))].slice(-CAREER_MILESTONE_LIMIT);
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

export function normalizeCareerProgression(value) {
  const normalized = emptyCareerProgression();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return normalized;
  for (const id of CAREER_IDS) {
    const entry = value[id];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const xp = boundedInteger(entry.xp, CAREER_XP_LIMIT);
    normalized[id] = {
      xp,
      reputation: boundedInteger(entry.reputation, CAREER_REPUTATION_LIMIT),
      level: careerLevelForXp(xp),
      completedMilestones: normalizeMilestones(entry.completedMilestones),
    };
  }
  return normalized;
}

/**
 * Award one career milestone exactly once. The caller supplies the selected
 * career and a stable milestone ID; repeating a completed ID is a no-op.
 */
export function awardCareerProgress(value, careerId, award = {}) {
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
