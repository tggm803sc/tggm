/**
 * Playable mission state machine.
 *
 * Pure logic: the 3D scene dispatches events, this module decides whether the
 * objective actually advanced, what dialogue fires, and what the reward is.
 * The QA Director uses the same table to prove the mission is implementable.
 */
import { missionById } from './data/story.js';
import { FLATS_INVITE_ID, flatsTermsAccepted, isFlatsTerms } from './story/flats-invite-route.js';
import { day4Beat } from './day4-missions.js';
import { isChapterFiveStreetMission } from './street-missions.js';

export const MISSION_EVENTS = {
  // Chapter 5 street missions (src/world/street-missions.js).
  'sl-reach-block': 'enter-vehicle',
  'sl-hear-block': 'arrive-pickup',
  'sl-walk-block': 'route-complete',
  'sl-setup-market': 'enter-vehicle',
  'sl-vendor-terms': 'arrive-pickup',
  'sl-close-market': 'route-complete',
  // Chapter 7, Maya's room (src/world/maya-story.js). The ids are unique to the
  // chapter; the studio handler maps them onto the room's own beats.
  'm7-enter-studio': 'enter-studio',
  'm7-meet-maya': 'dialogue-complete',
  'm7-build-loop': 'loop-built',
  'm7-play-for-maya': 'loop-played',
  'm7-save-session': 'session-saved',
  // Chapter 8, the work done under Chapter 7's agreement
  // (src/world/chapter-eight.js). The artist plays the room's stage ring; the
  // producer cuts at the same console Chapter 7 used.
  'm8-read-the-bill': 'dialogue-complete',
  'm8-hold-the-room': 'set-complete',
  'm8-answer-the-room': 'dialogue-complete',
  'm8-cut-the-side': 'loop-built',
  'm8-otis-listens': 'dialogue-complete',
  'm8-sign-the-line': 'dialogue-complete',
  // Chapter 9, the chapter after the name (src/world/chapter-nine.js). Same two
  // rooms again: the headline is a set, the house record is a console take.
  'm9-read-the-offer': 'dialogue-complete',
  'm9-hold-the-headline': 'set-complete',
  'm9-sign-the-door': 'dialogue-complete',
  'm9-cut-the-house': 'loop-built',
  'm9-hear-crown': 'dialogue-complete',
  'm9-take-the-desk': 'dialogue-complete',
  // Chapter 6 freight run (src/world/cargo-freight.js).
  'cf-collect-van': 'enter-vehicle',
  'cf-load-cargo': 'cargo-loaded',
  'cf-deliver-airport': 'arrive-delivery',
  'cf-return-van': 'route-complete',
  // The run's last leg: the master rides to the Studio 808 loading bay, where
  // the same hold-to-load input hands it over.
  'cf-master-to-studio': 'studio-handover',
  'meet-tariq': 'dialogue-complete',
  'reach-van': 'enter-vehicle',
  'drive-cargo': 'arrive-pickup',
  'load-cargo': 'cargo-loaded',
  'deliver-studio': 'arrive-delivery',
  'unload-cargo': 'cargo-unloaded',
  'enter-studio': 'enter-studio',
  'meet-maya': 'dialogue-complete',
  'build-loop': 'loop-built',
  'play-for-maya': 'loop-played',
  'save-session': 'session-saved',
  'get-in-van': 'enter-vehicle',
  'reach-neon-room': 'arrive-venue',
  'meet-zara-kade': 'dialogue-complete',
  'check-booth': 'soundcheck-done',
  'play-live-set': 'set-complete',
  'collect-pay': 'pay-collected',
  // Day 4 missions (src/world/day4-missions.js owns the beats).
  soundcheck: 'soundcheck-done',
  'play-set': 'set-complete',
  aftermath: 'dialogue-complete',
  'read-contract': 'contract-read',
  'consult-maya': 'maya-consulted',
  decide: 'dialogue-complete',
  'build-set': 'set-built',
  'hold-room': 'room-held',
  encore: 'dialogue-complete',
  'tour-pier': 'tour-complete',
  negotiate: 'negotiate-complete',
  'sign-or-walk': 'dialogue-complete',
  'reach-flats': 'enter-vehicle',
  'meet-crew': 'arrive-pickup',
  'run-route': 'route-complete',
  // Chapter 2/3 expansion missions (src/world/day4-missions.js owns the beats).
  'load-gear': 'gear-loaded',
  'hold-rehearsal': 'rehearsal-held',
  'answer-crew': 'dialogue-complete',
  'hear-nia': 'dialogue-complete',
  'studio-session': 'session-cut',
  'split-sheet': 'dialogue-complete',
  'prep-show': 'show-prepped',
  'go-live': 'broadcast-complete',
  'handle-call': 'dialogue-complete',
  'rally-hall': 'dialogue-complete',
  'run-show': 'benefit-run',
  'save-hall': 'dialogue-complete',
  'final-session': 'final-mastered',
  'choose-future': 'dialogue-complete',
  credits: 'credits-rolled',
  // Act 4 entry (src/world/act4-missions.js owns the beats).
  'a4-meet-zara': 'zara-met',
  'a4-hear-line': 'line-heard',
  'a4-give-sentence': 'sentence-given',
  'a4-take-chair': 'office-seated',
  'a4-hear-offer': 'offer-heard',
  'a4-answer-voss': 'voss-answered',
  'a4-sit-nadine': 'salon-seated',
  'a4-hear-imani': 'tuition-heard',
  'a4-answer-family': 'family-answered',
  'a4-take-booth': 'vault-arrived',
  'a4-hear-deuce': 'deuce-heard',
  'a4-answer-deuce': 'deuce-answered',
  // Act 4.2 rooms (src/world/act4-rooms.js).
  'a42-four-folders': 'room-folders-seen',
  'a42-ade-math': 'room-math-heard',
  'a42-open-folder': 'room-folder-opened',
  'a42-thursday-terms': 'thursday-terms-heard',
  'a42-rome-math': 'thursday-math-heard',
  'a42-thursday-answer': 'thursday-answered',
  'a42-studio-tour': 'studio-tour-walked',
  'a42-maya-terms': 'studio-terms-heard',
  'a42-room-offer': 'studio-offer-answered',
  'a42-hearing-seat': 'hearing-seated',
  'a42-nadine-line': 'hearing-line-heard',
  'a42-hearing-speech': 'hearing-spoken',
  'a42-block-keon': 'block-keon-heard',
  'a42-block-nia': 'block-nia-heard',
  'a42-block-answer': 'block-answered',
  // Act 4.3 festival, career rooms and finale (src/world/act4-festival.js).
  'a4-walk-site': 'site-walked',
  'a4-read-page-four': 'page-four-read',
  'a4-open-gates': 'gates-opened',
  'a4-artist-lists': 'artist-lists-read',
  'a4-artist-doorway': 'artist-doorway-heard',
  'a4-artist-headline': 'artist-headline-answered',
  'a4-producer-desk': 'producer-desk-heard',
  'a4-producer-math': 'producer-math-heard',
  'a4-producer-room': 'producer-room-answered',
  'a4-dj-contracts': 'dj-contracts-read',
  'a4-dj-masters': 'dj-masters-heard',
  'a4-dj-room': 'dj-room-answered',
  'a4-actor-table': 'actor-terms-heard',
  'a4-actor-keon': 'actor-keon-heard',
  'a4-actor-lead': 'actor-lead-answered',
  'a4-creator-clip': 'creator-clip-watched',
  'a4-creator-story': 'creator-story-read',
  'a4-creator-edit': 'creator-edit-answered',
  'a4-owner-slide': 'owner-slide-seen',
  'a4-owner-lease': 'owner-lease-heard',
  'a4-owner-block': 'owner-block-answered',
  'a4-promoter-gate': 'promoter-gate-walked',
  'a4-promoter-invoice': 'promoter-invoice-read',
  'a4-promoter-night': 'promoter-night-answered',
  'a4-finale-field': 'finale-field-read',
  'a4-finale-careers': 'finale-careers-heard',
  'a4-finale-owner': 'finale-owner-answered',
  // Act 4.4 the long straight (src/world/act4-long-straight.js).
  'a44-diner-booth': 'diner-booth-taken',
  'a44-diner-keon': 'diner-keon-heard',
  'a44-diner-answer': 'diner-answered',
  'a44-pit-arrive': 'pit-walked',
  'a44-pit-helmet': 'pit-helmet-heard',
  'a44-pit-answer': 'pit-answered',
  'a44-straight-marker': 'straight-marker-held',
  'a44-straight-keon': 'straight-keon-heard',
  'a44-straight-finish': 'straight-finished',
  'a44-dawn-tow': 'dawn-tow-met',
  'a44-dawn-cost': 'dawn-cost-heard',
  'a44-dawn-story': 'dawn-story-told',
  // Act 4.5 the offer and the Act 4 ending (src/world/act4-offer.js).
  'a45-envelope-chair': 'envelope-chair-taken',
  'a45-envelope-read': 'envelope-read',
  'a45-envelope-answer': 'envelope-answered',
  'a45-partner-offer': 'partnership-offered',
  'a45-partner-keys': 'keys-weighed',
  'a45-partner-answer': 'partnership-answered',
  'a45-maya-terms': 'maya-terms-stated',
  'a45-nia-paper': 'split-paper-read',
  'a45-split-answer': 'split-answered',
  'a45-booth-arrive': 'booth-arrived',
  'a45-deuce-ask': 'deuce-ask-heard',
  'a45-booth-answer': 'booth-answered',
  'a45-pier-arrive': 'pier-arrived',
  'a45-pier-tally': 'pier-tally-heard',
  'a45-pier-sentence': 'pier-sentence-said',
};

/** Ordered steps for the opening mission, derived from its objectives. */
export function missionSteps(missionId = 'm1-01-deadline-gate-9') {
  const mission = missionById(missionId);
  if (!mission) return [];
  return mission.objectives.map((objective, index) => ({
    index,
    objectiveId: objective.id,
    label: objective.label,
    type: objective.type,
    detail: objective.detail,
    event: MISSION_EVENTS[objective.id] || null,
    next: mission.objectives[index + 1]?.id || 'complete',
  }));
}

export function createMissionRun({ missionId = 'm1-01-deadline-gate-9', now = Date.now(), startingCash = 0 } = {}) {
  const mission = missionById(missionId);
  if (!mission) return { ok: false, message: `Unknown mission ${missionId}.` };
  const steps = missionSteps(missionId);
  return {
    ok: true,
    run: {
      missionId,
      status: 'active',
      stepIndex: 0,
      steps,
      completed: [],
      cargoLoaded: false,
      branchId: null,
      choiceId: null,
      elapsed: 0,
      startedAt: now,
      timestamp: now,
      rewardsGranted: false,
      startingCash,
      lastEvent: null,
    },
  };
}

export function currentStep(run) {
  return run?.steps?.[run.stepIndex] || null;
}

// Act 4 dialogue defines branches per objective (not just per mission):
// each of the three festival pages must use its own decision and Pier 12
// cannot carry an unrelated or absent answer into Act 5.
export function act4DecisionOptions(run) {
  const mission = run && missionById(run.missionId);
  if (!mission?.chapterId?.startsWith('ch-a4-')) return null;
  return day4Beat(run.missionId, currentStep(run)?.objectiveId)?.branch?.options || null;
}

export function objectiveProgress(run) {
  if (!run) return { done: 0, total: 0, percent: 0 };
  const total = run.steps.length;
  return { done: run.completed.length, total, percent: Math.round((run.completed.length / Math.max(total, 1)) * 100) };
}

/**
 * Apply one runtime event. Illegal events are rejected with a reason instead of
 * silently advancing the mission.
 */
export function dispatchMissionEvent(run, event) {
  if (!run || run.status !== 'active') {
    return { ok: false, reason: 'This mission is not active.', run };
  }
  if (!event || !event.type) return { ok: false, reason: 'Missing event type.', run };
  const step = currentStep(run);
  if (!step) return { ok: false, reason: 'Mission has no current step.', run };

  if (event.type === 'tick') {
    const elapsed = Math.max(0, Number(event.elapsed ?? run.elapsed + (event.delta || 0)));
    return { ok: true, changed: true, run: { ...run, elapsed }, dialogue: [] };
  }

  const act4 = missionById(run.missionId)?.chapterId?.startsWith('ch-a4-');
  const market=isChapterFiveStreetMission(run.missionId);
  const options = act4 ? act4DecisionOptions(run) : market ? day4Beat(run.missionId,step.objectiveId)?.branch?.options||null : null;
  if (event.type === 'choose') {
    if (run.missionId === FLATS_INVITE_ID && !isFlatsTerms(run)) {
      return { ok: false, reason: 'Reach Nia’s check-in before choosing your terms.', run };
    }
    const allowed = new Set(act4 || market ? (options || []).map(option => option.id)
      : missionById(run.missionId)?.branches || []);
    if (!allowed.has(event.choiceId)) {
      return { ok: false, reason: `Unknown or unauthorized choice ${event.choiceId}.`, run };
    }
    return {
      ok: true,
      changed: true,
      run: { ...run, choiceId: event.choiceId, branchId: event.choiceId },
      dialogue: [{ type: 'branch', choiceId: event.choiceId }],
    };
  }

  if (event.type !== step.event) {
    return {
      ok: false,
      reason: `Expected “${step.event}” for “${step.label}”, received “${event.type}”.`,
      run,
    };
  }

  if (isFlatsTerms(run) && !flatsTermsAccepted(run.choiceId)) {
    return { ok: false, reason: 'Choose and confirm your terms before taking the run.', run };
  }

  if (options && !options.some(option => option.id === run.choiceId)) {
    return { ok: false, reason: 'Answer the current decision before continuing.', run };
  }
  const nextIndex = run.stepIndex + 1;
  const completed = [...run.completed, step.objectiveId];
  const cargoLoaded = run.cargoLoaded || step.objectiveId === 'load-cargo';
  const updated = {
    ...run,
    stepIndex: nextIndex,
    completed,
    cargoLoaded: cargoLoaded && step.objectiveId !== 'unload-cargo' ? true : step.objectiveId === 'unload-cargo' ? false : cargoLoaded,
    elapsed: Math.max(run.elapsed, Number(event.elapsed) || 0),
    lastEvent: event.type,
  };
  if (nextIndex >= run.steps.length) {
    return completeRun(updated, event);
  }
  const next = run.steps[nextIndex];
  return {
    ok: true,
    changed: true,
    run: updated,
    next: next.objectiveId,
    dialogue: [{ type: 'objective', objectiveId: next.objectiveId, label: next.label, detail: next.detail }],
  };
}

function completeRun(run, event) {
  const mission = missionById(run.missionId);
  const par = Number(mission?.timeLimitSeconds) || 0;
  const withinPar = par > 0 && run.elapsed > 0 && run.elapsed <= par;
  const rewards = {
    cash: (mission?.rewards?.cash || 0) + (withinPar ? mission?.rewards?.parBonus || 0 : 0),
    reputation: mission?.rewards?.reputation || 0,
    xp: mission?.rewards?.xp || 0,
    flags: mission?.rewards?.flags || [],
    unlocks: mission?.unlocks || [],
    parBonus: withinPar ? mission?.rewards?.parBonus || 0 : 0,
    withinPar,
  };
  return {
    ok: true,
    changed: true,
    complete: true,
    rewards,
    run: {
      ...run,
      status: 'complete',
      completedAt: event.at || Date.now(),
      rewardsGranted: true,
      rewards,
    },
    dialogue: [{ type: 'complete', rewards }],
  };
}

/** Read-only mission state for the HUD objective list. */
export function objectiveList(run) {
  if (!run) return [];
  return run.steps.map((step, index) => ({
    id: step.objectiveId,
    label: step.label,
    detail: step.detail,
    state: index < run.stepIndex ? 'done' : index === run.stepIndex ? 'active' : 'locked',
  }));
}

export function checkpointPayload(run, playerState = {}) {
  if (!run) return null;
  return {
    missionId: run.missionId,
    stepIndex: run.stepIndex,
    completed: [...run.completed],
    elapsed: run.elapsed,
    choiceId: run.choiceId,
    cargoLoaded: !!run.cargoLoaded,
    player: { ...playerState },
  };
}

export function restoreMissionRun(payload, { now = Date.now() } = {}) {
  if (!payload?.missionId) return { ok: false, message: 'No checkpoint to restore.' };
  const created = createMissionRun({ missionId: payload.missionId, now });
  if (!created.ok) return created;
  return {
    ok: true,
    run: {
      ...created.run,
      stepIndex: Math.min(Math.max(0, payload.stepIndex | 0), created.run.steps.length - 1),
      completed: Array.isArray(payload.completed) ? [...payload.completed] : [],
      elapsed: Math.max(0, Number(payload.elapsed) || 0),
      choiceId: payload.choiceId || null,
      branchId: payload.choiceId || null,
      cargoLoaded: !!payload.cargoLoaded,
      resumedAt: now,
    },
  };
}
