import { readLife, readSlice, writeLife, writeSlice } from './life-save.js';
import { needEffects } from './needs.js';

export const FAMILY_MOTHER = 'denise-stackhouse';
const FAMILY = Object.freeze({
  [FAMILY_MOTHER]: {
    name: 'Mom',
    opening: 'Charlotte is two hours. Call when you get there.',
    morning: 'I put some breakfast out. Sit down before it gets cold.',
    day: 'I just put the laundry on. Tell me how the apartment is coming along.',
    evening: 'There is a plate for you in the kitchen, same as always.',
    repeat: 'You do not have to knock here. You know that.',
  },
  'ray-stackhouse': {
    name: 'Dad',
    opening: 'Check your mirrors and take your time getting onto the highway.',
    morning: 'I will check the oil after coffee. How is your car running?',
    day: 'I have been meaning to fix that shelf. Tell me what you are building.',
    evening: 'The game is on if you want to stay for a while.',
    repeat: 'The spare key is still where it has always been.',
  },
  'nia-stackhouse': {
    name: 'Nia',
    opening: 'Send the first track to me before anyone else hears it.',
    morning: 'I am about to get ready. Did you bring any new music?',
    day: 'I am making a playlist. The next slot is yours if it is good.',
    evening: 'I am keeping my headphones on until your new track is done.',
    repeat: 'You still have to send me that track.',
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
  return { conversations, mealDay, tvDay };
}

/** Family identity is fixed; only the latest simulation day for each member is saved. */
export function talkToFamily(save, id, { day, hour, opening = false, at = Date.now() } = {}) {
  const person = Object.hasOwn(FAMILY, id) ? FAMILY[id] : null;
  if (!save || !person) return null;
  const family = readFamilyVisits(save);
  const currentDay = dayIndex(day);
  const already = family.conversations[id] === currentDay;
  const line = already ? person.repeat : opening ? person.opening : person[dayPart(hour)];
  const next = already ? save : writeSlice(save, 'family', {
    ...family, conversations: { ...family.conversations, [id]: currentDay },
  }, 'family-talk:' + id, at);
  return { save: next, speaker: person.name, line, already };
}

/** One free meal per simulation day. This never changes rent, story or cash. */
export function eatFamilyMeal(save, { day, at = Date.now() } = {}) {
  if (!save) return null;
  const family = readFamilyVisits(save);
  const currentDay = dayIndex(day);
  if (family.mealDay === currentDay) {
    return { save, speaker: 'Mom', line: 'You already had a plate today. Come back tomorrow.', already: true };
  }
  const activities = readSlice(save, 'activities', () => ({ history: [], last: null, count: 0 }));
  const next = writeLife(save, {
    ...readLife(save),
    family: { ...family, mealDay: currentDay },
    activities: { ...activities, stats: needEffects(activities.stats, { hunger: 24 }) },
    lastAction: { action: 'family-meal' },
  }, at);
  return { save: next, speaker: 'Mom', line: 'Eat while it is warm. You have time.', already: false };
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
