/**
 * Venue activity launch/payout planning.
 *
 * Keeps the daily gate and the script lookup in one pure place so the dialogue
 * path and the Neon Room sequencer path cannot drift apart.
 */
import { applyVenueAction } from './venues.js';
import { venueActivityScript } from './venue-activities.js';

function normalizeDay(day) {
  if (day == null) return null;
  const raw = typeof day === 'string' ? day.trim() : day;
  if (raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export function planVenueActivity(venueId, state, day, night = null) {
  const script = venueActivityScript(venueId);
  if (!script) return { status: 'missing', script: null, action: null };
  const activityDay = normalizeDay(day);
  const activityNight = normalizeDay(night);
  if (activityDay == null) return { status: 'invalid-day', script, action: script.action };
  if (state?.lastActivityDay != null && Number(state.lastActivityDay) === activityDay) {
    return { status: 'locked', script, action: script.action, day: activityDay, night: activityNight };
  }
  if (activityNight != null && state?.lastActivityNight != null && Number(state.lastActivityNight) === activityNight) {
    return { status: 'locked', script, action: script.action, day: activityDay, night: activityNight };
  }
  return {
    status: 'ready',
    kind: script.kind,
    action: script.action,
    script,
    day: activityDay,
    night: activityNight,
  };
}

/**
 * The single payout entry point for a venue activity, including the sequencer
 * branch. Returns null for missing, locked or invalid-day plans.
 */
export function payVenueActivity(venueId, state, day, hour, night = null) {
  const plan = planVenueActivity(venueId, state, day, night);
  if (plan.status !== 'ready') return null;
  return applyVenueAction(venueId, state, plan.action, { day: plan.day, hour, night: plan.night });
}
