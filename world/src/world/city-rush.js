/**
 * TGG CITY RUSH — arcade scoring, kept apart from the simulation.
 *
 * The realistic career pays a metered fare (see `transportation.js`). This file
 * is the optional arcade activity on top: a clock, a destination streak, skill
 * bonuses and a score. Opt-in driving combos can bank a separate game-wallet
 * bonus; a City Rush score cannot change the base fare, rating or rank.
 */
import { drivingComboCash } from './rush-driving-combo.js';

const RUSH_FARES_PER_RUN = 5;
const RUSH_SECONDS = 210;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function rushDefaults() {
  return {
    score: 0,
    best: 0,
    streak: 0,
    bestStreak: 0,
    fares: 0,
    runs: 0,
    active: null,
    history: [],
  };
}

export function readRush(save) {
  const raw = save?.world?.cityRush || {};
  return {
    ...rushDefaults(),
    ...raw,
    score: Math.max(0, Number(raw.score) || 0),
    best: Math.max(0, Number(raw.best) || 0),
    streak: Math.max(0, Number(raw.streak) || 0),
    bestStreak: Math.max(0, Number(raw.bestStreak) || 0),
    fares: Math.max(0, Number(raw.fares) || 0),
    runs: Math.max(0, Number(raw.runs) || 0),
    history: Array.isArray(raw.history) ? raw.history : [],
    active: raw.active && typeof raw.active === 'object' ? raw.active : null,
  };
}

function withRush(save, rush, at = Date.now()) {
  return { ...save, world: { ...(save.world || {}), cityRush: rush }, modified: at };
}

/**
 * City Rush is open to a licensed driver from the first fare.
 *
 * It used to open at Rush Specialist (career level 10), which meant the arcade
 * could not be played — or verified — without hours of metered fares first.
 * The rank ladder still ranks the driver; it no longer locks the mode.
 */
export function rushUnlocked() {
  return true;
}

/** Start a run. One at a time: a second call while a run is live is refused. */
export function startRush(save, { day = 1, hour = 12, classId = 'city-taxi', seconds = RUSH_SECONDS, at = Date.now() } = {}) {
  const rush = readRush(save);
  if (rush.active) return { ok: false, reason: 'A City Rush run is already live.' };
  const active = {
    id: `rush-${day}-${Math.floor(hour)}-${at}`,
    day,
    hour,
    classId,
    remaining: Math.max(30, Number(seconds) || RUSH_SECONDS),
    target: RUSH_FARES_PER_RUN,
    fares: 0,
    streak: 0,
    score: 0,
    startedAt: at,
  };
  return { ok: true, save: withRush(save, { ...rush, active }, at), active };
}

/**
 * Points for one arcade fare.
 *
 * Deliberately generous and legible: a clean, early, happy delivery is worth
 * roughly double a late one, and the streak multiplies from the *previous*
 * streak so the first fare is always ×1.
 */
export function scoreFare({ elapsedSeconds = 0, estimateSeconds = 0, collisions = 0, satisfaction = 80, streak = 0 } = {}) {
  const target = Math.max(1, Number(estimateSeconds) || 1) * 1.15;
  const elapsed = Math.max(0, Number(elapsedSeconds) || 0);
  const onTime = elapsed <= target;
  const speed = Math.round(Math.max(0, target - elapsed) * 20);
  const impacts = Math.max(0, Math.floor(Number(collisions) || 0));
  const clean = impacts === 0 ? 150 : Math.max(0, 150 - impacts * 45);
  const mood = Math.round(clamp(Number(satisfaction) || 0, 0, 100) * 3);
  const multiplier = round2(1 + Math.min(8, Math.max(0, Number(streak) || 0)) * 0.15);
  const points = Math.round((300 + speed + clean + mood) * multiplier);
  return { points, onTime, speed, clean, mood, multiplier, targetSeconds: round2(target) };
}

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

/**
 * Record one fare inside the live run.
 *
 * Returns the updated run, whether the run finished and the breakdown, so the
 * HUD can show "FAST · CLEAN · ×2.3" without recomputing the rule.
 */
export function recordRushFare(save, { elapsedSeconds = 0, estimateSeconds = 0, collisions = 0, satisfaction = 80, drivingCombo = null, at = Date.now() } = {}) {
  const rush = readRush(save);
  if (!rush.active) return { ok: false, reason: 'No City Rush run is live.' };
  const active = rush.active;
  const scored = scoreFare({
    elapsedSeconds,
    estimateSeconds,
    collisions,
    satisfaction,
    streak: active.streak,
  });
  const comboCash = drivingComboCash(drivingCombo, { onTime:scored.onTime,collisions });
  const keepsStreak = scored.onTime && (Number(satisfaction) || 0) >= 75;
  const streak = keepsStreak ? active.streak + 1 : 0;
  const remaining = Math.max(0, active.remaining - Math.max(0, Number(elapsedSeconds) || 0));
  const fares = active.fares + 1;
  const score = active.score + scored.points;
  const finished = remaining <= 0 || fares >= active.target;
  const nextActive = finished
    ? null
    : { ...active, remaining: round2(remaining), fares, score, streak };
  const best = Math.max(rush.best, score);
  const bestStreak = Math.max(rush.bestStreak, streak);
  const history = finished
    ? [
        {
          id: active.id,
          score,
          fares,
          bestStreak: Math.max(active.streak, streak),
          runStreak: streak,
          day: active.day,
          hour: active.hour,
          at,
        },
        ...rush.history,
      ].slice(0, 15)
    : rush.history;
  const next = {
    ...rush,
    active: nextActive,
    score: finished ? 0 : score,
    best,
    streak: finished ? 0 : streak,
    bestStreak,
    fares: rush.fares + 1,
    runs: finished ? rush.runs + 1 : rush.runs,
    history,
  };
  const wallet = comboCash ? { ...save, profile:{ ...save.profile,cash:(Number(save.profile?.cash)||0)+comboCash } } : save;
  return {
    ok: true,
    save: withRush(wallet, next, at),
    comboCash,
    points: scored.points,
    breakdown: scored,
    streak,
    remaining: nextActive ? nextActive.remaining : 0,
    fares,
    target: active.target,
    score,
    finished,
    grade: rushGrade(score),
    best,
    line: `${scored.points.toLocaleString('en-US')} pts · ${scored.onTime ? 'on time' : 'late'}${
      scored.clean >= 150 ? ' · clean' : ''
    } · ×${scored.multiplier}${comboCash ? ` · Driving combo +$${comboCash}` : ''}`,
  };
}

/** End a run early. The score still counts toward the best. */
export function endRush(save, { reason = 'Ended', at = Date.now() } = {}) {
  const rush = readRush(save);
  if (!rush.active) return { ok: false, reason: 'No City Rush run is live.' };
  const active = rush.active;
  const best = Math.max(rush.best, active.score);
  const next = {
    ...rush,
    active: null,
    score: 0,
    streak: 0,
    best,
    runs: rush.runs + 1,
    history: [
      {
        id: active.id,
        score: active.score,
        fares: active.fares,
        bestStreak: active.streak,
        day: active.day,
        hour: active.hour,
        reason,
        at,
      },
      ...rush.history,
    ].slice(0, 15),
  };
  return { ok: true, save: withRush(save, next, at), score: active.score, best };
}

/** Letter grade for a run score. */
export function rushGrade(score) {
  const value = Math.max(0, Number(score) || 0);
  if (value >= 12000) return 'S';
  if (value >= 9000) return 'A';
  if (value >= 6500) return 'B';
  if (value >= 4000) return 'C';
  if (value > 0) return 'D';
  return '—';
}

/** The arcade card: best score, streaks, last runs and whether it is open. */
export function rushSummary(save) {
  const rush = readRush(save);
  return {
    unlocked: rushUnlocked(save),
    active: rush.active,
    best: rush.best,
    bestGrade: rushGrade(rush.best),
    bestStreak: rush.bestStreak,
    runs: rush.runs,
    fares: rush.fares,
    score: rush.active?.score || 0,
    streak: rush.active?.streak || 0,
    remaining: rush.active?.remaining ?? 0,
    history: rush.history,
    target: RUSH_FARES_PER_RUN,
  };
}
