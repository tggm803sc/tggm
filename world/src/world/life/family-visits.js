import { masteryPerk } from './mastery.js';
import { recordFamilyHomecoming } from '../crew-chemistry.js';
import { readLife, readSlice, writeLife, writeSlice } from './life-save.js';
import { grantMoodlet } from './moodlets.js';
import { needEffects } from './needs.js';

export const FAMILY_MOTHER = 'denise-stackhouse';
const FAMILY = Object.freeze({
  [FAMILY_MOTHER]: {
    name: 'Mom',
    opening: 'Notebook and car keys are on the front-door shelf. Eat if you can; call from Charlotte.',
    morning: 'Breakfast is out. Sit while it’s hot.',
    day: 'Laundry’s on. How’s the apartment?',
    evening: 'Your plate’s in the kitchen, same spot.',
    repeat: 'You don’t have to knock here.',
    keys: 'You got the keys! Show me around once the hall’s clear.',
  },
  'ray-stackhouse': {
    name: 'Dad',
    opening: 'Check your mirrors and take your time getting onto the highway.',
    morning: 'I will check the oil after coffee. How is your car running?',
    day: 'I have been meaning to fix that shelf. Tell me what you are building.',
    evening: 'The game is on if you want to stay for a while.',
    repeat: 'The spare key is still where it has always been.',
    keys: 'Want me to take a look at those shelves in your place sometime?',
  },
  'nia-stackhouse': {
    name: 'Nia',
    opening: 'Send the first track to me before anyone else hears it.',
    morning: 'I am about to get ready. Did you bring any new music?',
    day: 'I am making a playlist. The next slot is yours if it is good.',
    evening: 'I am keeping my headphones on until your new track is done.',
    repeat: 'You still have to send me that track.',
    keys: 'I saved you a playlist slot. When can I hear it at your new place?',
  },
});

const dayIndex = (day) => Number.isSafeInteger(day) && day >= 0 ? day : 0;
function dayPart(hour) {
  if (!Number.isFinite(hour)) return 'day';
  const h = ((hour % 24) + 24) % 24;
  return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'day' : 'evening';
}

export function readFamilyVisits(save) {
  const raw = readSlice(save, 'family', () => ({}));
  const conversations = Object.fromEntries(Object.keys(FAMILY).flatMap(id => {
    const day = raw.conversations?.[id];
    return Number.isSafeInteger(day) && day >= 0 ? [[id, day]] : [];
  }));
  const mealDay = Number.isSafeInteger(raw.mealDay) && raw.mealDay >= 0 ? raw.mealDay : null;
  const tvDay = Number.isSafeInteger(raw.tvDay) && raw.tvDay >= 0 ? raw.tvDay : null;
  const checkIn = Number.isSafeInteger(raw.checkIn?.day) && raw.checkIn.day >= 0 &&
    Number.isSafeInteger(raw.checkIn?.count) && raw.checkIn.count > 0
    ? { day: raw.checkIn.day, count: raw.checkIn.count } : null;
  const supper = Number.isSafeInteger(raw.supper?.day) && raw.supper.day >= 1 &&
    ['table','reduced-motion'].includes(raw.supper?.method)
    ? { day: raw.supper.day, method: raw.supper.method } : null;
  return { conversations, mealDay, tvDay, checkIn, ...(supper ? { supper } : {}) };
}

const hasMoved = save => Boolean(save?.world?.entry?.stage && save.world.entry.stage !== 'family-home');

function settleVisit(save, family, day, at, action, effects, allowVisit, result) {
  const visitCompleted = allowVisit && family.mealDay === day &&
    (family.checkIn?.day ?? -1) < day &&
    Object.keys(FAMILY).every(id => family.conversations[id] === day);
  const aided=action.startsWith('family-talk:')&&Number.isFinite(effects.social)&&effects.social>0
    ?{...effects,social:effects.social*(1+masteryPerk(save,'charisma')*.01)}:effects;
  const benefited = visitCompleted ? { ...aided, mood: 5, stress: -4 } : aided;
  const nextFamily = visitCompleted
    ? { ...family, checkIn: { day, count: Math.min(Number.MAX_SAFE_INTEGER, (family.checkIn?.count || 0) + 1) } }
    : family;
  if (!Object.keys(benefited).length) {
    return { ...result, save: writeSlice(save, 'family', nextFamily, action, at), visitCompleted };
  }
  const activities = readSlice(save, 'activities', () => ({ history: [], last: null, count: 0 }));
  const next = writeLife(save, {
    ...readLife(save),
    family: nextFamily,
    activities: { ...activities, stats: needEffects(activities.stats, benefited) },
    lastAction: { action },
  }, at);
  const celebrated=visitCompleted ? recordFamilyHomecoming(next,day) : next;
  const homecoming=celebrated!==next;
  return { ...result,save:celebrated,visitCompleted,homecoming,
    line: homecoming ? result.line + ' Homecoming supper · glad we could spend part of the day together.'
      : visitCompleted ? result.line + ' Good to be home.' : result.line };
}

/** Return visits use the existing daily need meters and never award cash or gate Moving Day. */
export function talkToFamily(save, id, { day, hour, opening = false, at = Date.now() } = {}) {
  const person = Object.hasOwn(FAMILY, id) ? FAMILY[id] : null;
  if (!save || !person) return null;
  const family = readFamilyVisits(save);
  const currentDay = dayIndex(day);
  const already = family.conversations[id] === currentDay;
  const part = dayPart(hour);
  const returned = hasMoved(save) && !opening;
  const hasKeys = Boolean(readLife(save).apartment?.keys);
  const line = already ? person.repeat : opening ? person.opening
    : returned && hasKeys && part === 'day' ? person.keys : person[part];
  if (already) return { save, speaker: person.name, line, already, visitCompleted: false };
  return settleVisit(save, {
    ...family, conversations: { ...family.conversations, [id]: currentDay },
  }, currentDay, at, 'family-talk:' + id, returned ? { social: 3 } : {}, returned,
  { speaker: person.name, line, already: false });
}

/** One free meal per simulation day. This never changes rent, story or cash. */
export function eatFamilyMeal(save, { day, at = Date.now() } = {}) {
  if (!save) return null;
  const family = readFamilyVisits(save);
  const currentDay = dayIndex(day);
  if (family.mealDay === currentDay) {
    return { save, speaker: 'Mom', line: 'You had a plate today. Come back tomorrow.', already: true };
  }
  const meal = settleVisit(save, { ...family, mealDay: currentDay }, currentDay, at, 'family-meal',
    { hunger: 24 }, hasMoved(save), {
      speaker: 'Mom', line: 'Eat while it’s warm. You’ve got time.', already: false,
    });
  return { ...meal, save: grantMoodlet(meal.save, 'energized', { day: currentDay }, at) };
}

/** Returning home uses the same daily plate allowance as Moving Day. */
export function familySupperStatus(save, { day } = {}) {
  if (!hasMoved(save) || !Number.isSafeInteger(day) || day < 1)
    return { ok: false, reason: 'Finish Moving Day before coming back for a family meal.' };
  if ((readFamilyVisits(save).mealDay ?? -1) >= day)
    return { ok: false, reason: 'You already had a family plate today.' };
  return { ok: true };
}

/** Only the native Chester chair controller asks to settle a finished plate. */
export function finishFamilySupper(save, { day, completed, seated, method, at = Date.now() } = {}) {
  const status = familySupperStatus(save, { day });
  if (!status.ok) return { ...status, save };
  if (completed !== true || seated !== true || !['table','reduced-motion'].includes(method))
    return { ok: false, save, reason: 'Finish the meal at the family table first.' };
  const meal = eatFamilyMeal(save, { day, at });
  const supper = { day, method };
  return { ...meal, ok: true, supper, save: writeSlice(meal.save, 'family',
    { ...readFamilyVisits(meal.save), supper }, 'family-supper', at) };
}

export const FAMILY_TV = Object.freeze({ x: -4.58, z: 6.10, radius: 0.30, watchSeconds: 12 });

export function canReachFamilyTv(player) {
  return Number.isFinite(player?.x) && Number.isFinite(player?.z) &&
    Math.hypot(player.x - FAMILY_TV.x, player.z - FAMILY_TV.z) <= FAMILY_TV.radius;
}

export function canWatchFamilyTv(player) {
  return Number.isFinite(player?.x) && Number.isFinite(player?.z) &&
    player.x >= -7.7 && player.x <= -4.2 && player.z >= 4.35 && player.z <= 6.5;
}

/** A visit benefit, not a reward that can be farmed by cycling power. */
export function finishFamilyTv(save, { day, at = Date.now() } = {}) {
  if (!save) return null;
  const family = readFamilyVisits(save);
  const currentDay = dayIndex(day);
  if (family.tvDay === currentDay) return { save, already: true };
  const activities = readSlice(save, 'activities', () => ({ history: [], last: null, count: 0 }));
  const next = writeLife(save, {
    ...readLife(save),
    family: { ...family, tvDay: currentDay },
    activities: { ...activities, stats: needEffects(activities.stats, { mood: 4, stress: -3 }) },
    lastAction: { action: 'family-television' },
  }, at);
  return { save: next, already: false, line: 'A little downtime at home.' };
}
