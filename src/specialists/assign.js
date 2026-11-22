/**
 * Deterministic task-to-specialist assignment.
 *
 * The engine is intentionally inspectable: every score comes from a declared
 * task keyword or skill phrase, tie-breaks are alphabetical, and the reviewer is
 * always selected from outside the build group. It does not call an LLM.
 */
import { SPECIALISTS, specialistById } from './definitions.js';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'onto', 'your', 'our',
  'you', 'are', 'was', 'were', 'will', 'would', 'should', 'could', 'can', 'may',
  'have', 'has', 'had', 'not', 'but', 'its', 'it', 'a', 'an', 'to', 'of', 'in',
  'on', 'at', 'by', 'as', 'is', 'be', 'or', 'if', 'we', 'they', 'them', 'their',
  'then', 'than', 'so', 'do', 'does', 'did', 'all', 'any', 'each', 'one', 'two',
]);

const KEYWORD_WEIGHT = 5;
const SKILL_WEIGHT = 1.5;

export function normalizeTask(task) {
  return String(task || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[-_/]+/g, ' ')
    .replace(/[^a-z0-9+#. ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function taskTerms(task) {
  return normalizeTask(task)
    .split(' ')
    .filter((term) => term.length > 2 && !STOP_WORDS.has(term));
}

function containsPhrase(normalizedText, phrase) {
  const normalizedPhrase = normalizeTask(phrase);
  if (!normalizedPhrase) return false;
  const textTerms = normalizedText.split(' ');
  const phraseTerms = normalizedPhrase.split(' ');
  if (phraseTerms.length === 1) return textTerms.includes(phraseTerms[0]);
  for (let index = 0; index <= textTerms.length - phraseTerms.length; index += 1) {
    if (phraseTerms.every((term, offset) => textTerms[index + offset] === term)) return true;
  }
  return false;
}

function addMatch(target, phrase, weight) {
  if (!phrase || target.some((entry) => entry.phrase === phrase)) return;
  target.push({ phrase, weight });
}

export function scoreSpecialist(task, specialist) {
  const normalized = normalizeTask(task);
  const target = specialistById(specialist.id) || specialist;
  const matches = [];
  for (const keyword of target.taskKeywords || []) {
    if (containsPhrase(normalized, keyword)) addMatch(matches, keyword, KEYWORD_WEIGHT);
  }
  for (const skill of target.skills || []) {
    if (containsPhrase(normalized, skill)) addMatch(matches, skill, SKILL_WEIGHT);
  }
  const score = matches.reduce((total, entry) => total + entry.weight, 0);
  return {
    specialist: target,
    score,
    matches,
    reasons: matches.map((entry) => `${entry.phrase} (+${entry.weight})`),
  };
}

export function rankSpecialists(task, { specialists = SPECIALISTS } = {}) {
  return specialists
    .map((specialist) => scoreSpecialist(task, specialist))
    .sort((a, b) => b.score - a.score || a.specialist.id.localeCompare(b.specialist.id));
}

function asTeamMember(entry, role) {
  return {
    ...entry.specialist,
    role,
    score: entry.score,
    matches: entry.matches,
    reasons: entry.reasons,
    reason:
      entry.matches.length > 0
        ? `Selected on ${entry.matches.map((match) => match.phrase).join(', ')}.`
        : role === 'reviewer'
          ? 'Added as independent review capacity outside the build group.'
          : 'Added to complete the team because no stronger specialist matched.',
  };
}

function fallbackEntries(excludeIds) {
  return ['qa-engineer', 'systems-architect', 'delivery-lead']
    .map((id) => specialistById(id))
    .filter((entry) => entry && !excludeIds.has(entry.id))
    .map((entry) => ({ specialist: entry, score: 0, matches: [], reasons: [] }));
}

/**
 * Assign a lead, builders and an independent reviewer.
 *
 * The reviewer is never the lead and never one of the builders. If the best
 * reviewer already appears in the build group, the next review-capable
 * specialist is selected instead.
 */
export function assignTeam(task, { maxTeam = 5 } = {}) {
  const cleanTask = String(task || '').trim();
  const limit = Math.max(3, Math.min(5, Number(maxTeam) || 5));
  const ranked = rankSpecialists(cleanTask);
  const positive = ranked.filter((entry) => entry.score > 0);
  const selectedIds = new Set();

  const leadEntry = positive[0] || ranked.find((entry) => entry.specialist.id === 'delivery-lead') || ranked[0];
  selectedIds.add(leadEntry.specialist.id);
  const lead = asTeamMember(leadEntry, 'lead');

  const builders = [];
  const builderLimit = Math.max(1, limit - 2);
  for (const entry of ranked) {
    if (builders.length >= builderLimit) break;
    if (selectedIds.has(entry.specialist.id)) continue;
    if (entry.score <= 0) continue;
    builders.push(asTeamMember(entry, 'builder'));
    selectedIds.add(entry.specialist.id);
  }

  // A team needs at least two builders even when the brief maps to only one
  // specialist. Fill from the core delivery bench rather than making the
  // reviewer double as the only verifier.
  if (builders.length < Math.min(2, builderLimit)) {
    for (const entry of fallbackEntries(selectedIds)) {
      if (builders.length >= Math.min(2, builderLimit)) break;
      builders.push(asTeamMember(entry, 'builder'));
      selectedIds.add(entry.specialist.id);
    }
  }

  const reviewerEntry =
    ranked.find((entry) => entry.specialist.id === 'independent-reviewer' && !selectedIds.has(entry.specialist.id)) ||
    ranked.find((entry) => entry.specialist.canReview && !selectedIds.has(entry.specialist.id)) ||
    ranked.find((entry) => entry.specialist.canReview && entry.specialist.id !== leadEntry.specialist.id);
  const reviewer = reviewerEntry ? asTeamMember(reviewerEntry, 'reviewer') : null;
  if (reviewer) selectedIds.add(reviewer.id);

  const team = [lead, ...builders, ...(reviewer ? [reviewer] : [])].slice(0, limit);
  const matchedSkills = [...new Set(team.flatMap((member) => member.matches.map((match) => match.phrase)))];
  const topScore = leadEntry.score;

  const assignment = {
    task: cleanTask,
    team,
    lead,
    builders,
    reviewer,
    matchedSkills,
    terms: taskTerms(cleanTask),
    confidence: topScore > 0 ? Math.min(0.98, 0.45 + topScore / 40) : 0.25,
    reviewIndependent: Boolean(reviewer && reviewer.id !== lead.id && !builders.some((builder) => builder.id === reviewer.id)),
    ready: Boolean(lead && builders.length > 0 && reviewer),
  };
  assignment.workOrder = buildWorkOrder(cleanTask, assignment);
  assignment.ready = assignment.ready && assignment.workOrder.ready;
  return assignment;
}

/**
 * Build the coordinated work order. Every phase names one or more team owners,
 * a concrete output and the check that closes it. This is a plan, not a claim
 * that an autonomous agent performed the work.
 */
export function buildWorkOrder(task, assignment) {
  const { lead, builders, reviewer, team } = assignment;
  const verifier =
    team.find((member) => member.id === 'test-automation-engineer') ||
    team.find((member) => member.id === 'qa-engineer') ||
    reviewer;
  const integrator =
    team.find((member) => member.id === 'delivery-lead') ||
    lead;

  const phases = [
    {
      id: 'frame',
      label: 'Frame the change',
      ownerIds: [lead.id],
      output: `${lead.title}: scope, acceptance criteria and non-goals`,
      exitCheck: 'A reviewer can tell what is in scope and what is deliberately excluded.',
    },
    {
      id: 'build',
      label: 'Build the change',
      ownerIds: builders.length ? builders.map((builder) => builder.id) : [lead.id],
      output: builders.length
        ? builders.map((builder) => `${builder.title}: ${builder.outputs[0] || builder.skills[0]}`).join(' · ')
        : `${lead.title}: implementation`,
      exitCheck: 'The requested behaviour exists and the focused check passes.',
    },
    {
      id: 'verify',
      label: 'Verify the behaviour',
      ownerIds: verifier ? [verifier.id] : [],
      output: verifier ? `${verifier.title}: regression evidence and edge cases` : 'No verifier assigned',
      exitCheck: 'The regression check fails without the fix and passes with it.',
    },
    {
      id: 'review',
      label: 'Independent review',
      ownerIds: reviewer ? [reviewer.id] : [],
      output: reviewer ? `${reviewer.title}: verdict, risks and missing evidence` : 'No independent reviewer assigned',
      exitCheck: 'The reviewer did not implement the change and cites concrete evidence.',
    },
    {
      id: 'integrate',
      label: 'Integrate and report',
      ownerIds: integrator ? [integrator.id] : [lead.id],
      output: `${integrator?.title || lead.title}: verified batch and handoff note`,
      exitCheck: 'Tests and build exit status are recorded; remaining gaps are explicit.',
    },
  ];

  const checks = [
    {
      id: 'lead-scored',
      label: 'Lead selected from task evidence',
      pass: Boolean(lead && lead.score > 0),
    },
    {
      id: 'independent-reviewer',
      label: 'Reviewer is outside the build group',
      pass: Boolean(
        reviewer &&
          reviewer.id !== lead.id &&
          !builders.some((builder) => builder.id === reviewer.id),
      ),
    },
    {
      id: 'verification-owner',
      label: 'A verifier owns regression evidence',
      pass: Boolean(verifier),
    },
    {
      id: 'phase-owners',
      label: 'Every phase has an owner and exit check',
      pass: phases.every((phase) => phase.ownerIds.length > 0 && Boolean(phase.exitCheck)),
    },
  ];

  return {
    task,
    phases,
    checks,
    ready: checks.every((check) => check.pass),
  };
}

/** Convenience for the dashboard and CLI-style demos. */
export function assignDemoTask(task) {
  return assignTeam(task);
}
