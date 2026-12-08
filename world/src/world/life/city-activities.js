/**
 * City activities.
 *
 * The things a person does that are not a mission: eat, shop, work out, buy a
 * record, busk, take a shift, sit in the library, get a coffee at one in the
 * morning. Each one has hours, a cost, a length and an effect, and none of them
 * needs a story to justify it. Two are gated by what you actually have — a
 * washer needs the apartment, a busking pitch needs a take.
 */
import { readSlice, writeSlice } from './life-save.js';
import { readApartment } from './apartments.js';
import { readProducer } from './producer.js';
import { DEFAULT_NEEDS, normalizeNeeds, needEffects, needMood } from './needs.js';

const activity = (row) => ({
  cost: 0,
  minutes: 45,
  open: [8, 22],
  days: [1, 2, 3, 4, 5, 6, 7],
  requires: null,
  effects: {},
  ...row,
});

export const ACTIVITIES = Object.freeze([
  activity({
    id: 'diner-breakfast',
    label: 'Breakfast at the Chester diner',
    kind: 'food',
    venue: 'The Chester Counter',
    cost: 11,
    minutes: 40,
    open: [6, 14],
    effects: { energy: 22, mood: 8, hunger: 45, stress: -8 },
    detail: 'Two eggs, grits, toast, and a refill you did not ask for.',
  }),
  activity({
    id: 'coffee-late',
    label: 'Coffee at the all-night place',
    kind: 'food',
    venue: 'Seventh Street Coffee',
    cost: 6,
    minutes: 25,
    open: [18, 2],
    effects: { energy: 12, inspiration: 8, hunger: 4 },
    detail: 'Open until two. The barista is also working on a record.',
  }),
  activity({
    id: 'grocery-run',
    label: 'Grocery run',
    kind: 'shopping',
    venue: 'Chester Market',
    cost: 34,
    minutes: 50,
    open: [7, 21],
    effects: { energy: 10, mood: 4, hunger: 20 },
    requires: 'apartment',
    detail: 'A full fridge is a kind of mental health.',
  }),
  activity({
    id: 'record-store',
    label: 'Dig through the record store',
    kind: 'shopping',
    venue: 'Second Spin Records',
    cost: 18,
    minutes: 55,
    open: [11, 20],
    effects: { inspiration: 20, mood: 6 },
    detail: 'Three dollars a record in the bin by the door. You will find something.',
  }),
  activity({
    id: 'gym-session',
    label: 'Work out',
    kind: 'recreation',
    venue: 'East Side Gym',
    cost: 9,
    minutes: 70,
    open: [5, 23],
    effects: { energy: -14, mood: 14, social: 6 },
    detail: 'Free weights, one working treadmill, a radio on a country station.',
  }),
  activity({
    id: 'park-pickup',
    label: 'Pick-up basketball',
    kind: 'recreation',
    venue: 'Chester Park',
    cost: 0,
    minutes: 60,
    open: [15, 21],
    days: [2, 4, 6],
    effects: { energy: -18, mood: 16, social: 18 },
    detail: 'Half court, uneven rims, a good game if you wait for next.',
  }),
  activity({
    id: 'library-afternoon',
    label: 'Read at the library',
    kind: 'recreation',
    venue: 'Chester Public Library',
    cost: 0,
    minutes: 80,
    open: [9, 19],
    effects: { inspiration: 14, mood: 4 },
    detail: 'A quiet table and a book about a city you have not seen.',
  }),
  activity({
    id: 'thrift-fit',
    label: 'Thrift a new fit',
    kind: 'shopping',
    venue: 'East Side Thrift',
    cost: 24,
    minutes: 45,
    open: [10, 20],
    effects: { mood: 18, social: 4 },
    detail: 'Somebody else’s jacket, and it fits better than the one you own.',
  }),
  activity({
    id: 'laundromat',
    label: 'Do the laundry',
    kind: 'chore',
    venue: '721 East laundry room',
    cost: 4,
    minutes: 55,
    open: [0, 24],
    effects: { mood: 6 },
    requires: 'apartment',
    detail: 'Two washers work. The third one is a rumour.',
  }),
  activity({
    id: 'busking-corner',
    label: 'Play the corner',
    kind: 'music',
    venue: 'Seventh and East',
    cost: 0,
    minutes: 75,
    open: [16, 23],
    effects: { mood: 10, social: 10, cash: 26, xp: 35 },
    requires: 'take',
    detail: 'A guitar case, a sign, and whatever the street decides.',
  }),
  activity({
    id: 'open-mic-night',
    label: 'Open mic at the Blue Hour',
    kind: 'music',
    venue: 'The Blue Hour',
    cost: 5,
    minutes: 120,
    open: [19, 1],
    days: [3, 6],
    effects: { inspiration: 16, social: 22, reputation: 3, xp: 45 },
    detail: 'Three songs, one microphone, and whoever stayed.',
  }),
  activity({
    id: 'hardware-store',
    label: 'Hardware store run',
    kind: 'shopping',
    venue: 'Eastside Hardware',
    cost: 16,
    minutes: 35,
    open: [7, 19],
    effects: { mood: 2 },
    detail: 'Cable ties, a curtain rod, and a hook that will hold a microphone.',
  }),
  activity({
    id: 'desk-shift',
    label: 'Pick up a shift',
    kind: 'work',
    venue: 'Chester front desk',
    cost: 0,
    minutes: 240,
    open: [8, 18],
    days: [1, 2, 3, 4, 5],
    effects: { energy: -26, cash: 92, social: 8, xp: 25 },
    detail: 'Eight hours of answering a phone that does not ring.',
  }),
  activity({
    id: 'rooftop-quiet',
    label: 'Sit on the roof',
    kind: 'recreation',
    venue: '721 East rooftop',
    cost: 0,
    minutes: 40,
    open: [17, 2],
    effects: { mood: 12, inspiration: 16, energy: 6, comfort: 12, stress: -18 },
    requires: 'apartment',
    detail: 'The skyline does the talking. Nobody knows you are up here.',
  }),
]);

export function defaultActivities() {
  return {
    stats: { ...DEFAULT_NEEDS },
    history: [],
    last: null,
    count: 0,
  };
}

export function readActivities(save) {
  const activities = readSlice(save, 'activities', defaultActivities);
  return { ...activities, stats: normalizeNeeds(activities.stats) };
}

export function writeActivities(save, patch, action = null) {
  return writeSlice(save, 'activities', { ...readActivities(save), ...patch }, action);
}

/** Opening hours can wrap midnight: 18–2 is open at 23 and at 1. */
export function isOpen(activity, { hour = 12, day = 1 } = {}) {
  if (!activity) return false;
  if (!activity.days.includes(day)) return false;
  const [start, end] = activity.open;
  if (start === end) return true;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

function requirementCheck(save, activity) {
  if (!activity.requires) return { ok: true };
  if (activity.requires === 'apartment' && !readApartment(save).lease) {
    return { ok: false, reason: 'That needs your own place. Sign a lease at 721 East.' };
  }
  if (activity.requires === 'take' && !readProducer(save).takes.length) {
    return { ok: false, reason: 'Record a take before you play the corner.' };
  }
  return { ok: true };
}

export function availableActivities(save, { hour = 12, day = 1 } = {}) {
  return ACTIVITIES.map((row) => {
    const requirement = requirementCheck(save, row);
    const open = isOpen(row, { hour, day });
    return {
      ...row,
      open,
      enabled: open && requirement.ok,
      reason: !requirement.ok ? requirement.reason : !open ? 'Closed at this hour.' : '',
    };
  });
}

export function doActivity(save, id, { hour = 12, day = 1, at = Date.now() } = {}) {
  const row = ACTIVITIES.find((entry) => entry.id === id);
  if (!row) return { ok: false, reason: 'That is not something you can do here.', save };
  const requirement = requirementCheck(save, row);
  if (!requirement.ok) return { ok: false, reason: requirement.reason, save };
  if (!isOpen(row, { hour, day })) return { ok: false, reason: `${row.venue} is closed at this hour.`, save };
  const cash = Math.round(Number(save?.profile?.cash) || 0);
  const cashGain = Number(row.effects.cash) || 0;
  const cost = Number(row.cost) || 0;
  if (cost > cash) return { ok: false, reason: `That costs $${cost}. You have $${cash}.`, save };
  const activities = readActivities(save);
  const stats = needEffects(activities.stats, row.effects);
  const reputation = Number(row.effects.reputation) || 0;
  const xp = Number(row.effects.xp) || 0;
  const profile = {
    ...save.profile,
    cash: cash - cost + cashGain,
    reputation: Math.round(Number(save.profile?.reputation) || 0) + reputation,
    xp: Math.round(Number(save.profile?.xp) || 0) + xp,
  };
  const entry = { id, at, day, hour, cost, cashGain, minutes: row.minutes };
  const next = writeActivities(
    { ...save, profile },
    {
      stats,
      history: [...activities.history, entry].slice(-40),
      last: entry,
      count: activities.count + 1,
    },
    `activity:${id}`,
    at,
  );
  return {
    ok: true,
    save: next,
    activity: row,
    stats,
    minutes: row.minutes,
    line: `${row.label} · ${row.minutes} min${cost ? ` · -$${cost}` : ''}${cashGain ? ` · +$${cashGain}` : ''}`,
  };
}

export function citySummary(save, { hour = 12, day = 1 } = {}) {
  const activities = readActivities(save);
  const rows = availableActivities(save, { hour, day });
  return {
    ...activities,
    moodlet: needMood(activities.stats),
    rows,
    openNow: rows.filter((row) => row.enabled).length,
    total: rows.length,
    kinds: [...new Set(rows.map((row) => row.kind))],
  };
}
