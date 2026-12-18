/**
 * TGG World — the in-game phone.
 *
 * Pure data and rules for every phone section: contacts, message threads,
 * calls, jobs, alerts and the map points. The HUD renders these records and the
 * session/main layers own the live parts (navigation targets, vehicle
 * retrieval, settings). Everything a player does here is stored in
 * `save.world.phone`, so it survives a reload without touching mission state.
 */
import { CHARACTERS, characterById } from './data/cast.js';
import { MISSIONS } from './data/story.js';
import { VENUES, isVenueOpen, readVenueState, venueById, venueHoursLabel } from './venues.js';
import { levelForXp } from './avatar-config.js';
import { readCareer, rankFor } from './careers.js';
import { missionAvailable } from './progression.js';
import { campaignActStatus } from './story-campaign-status.js';
import { mayaUnlocked } from './maya-story.js';
import { refuelQuote, repairQuote } from './garage.js';
import { resaleValue } from './dealership.js';
import { INDUSTRY_HOSTS, relationshipRecord } from './relationships.js';

export const PHONE_SECTIONS = [
  { id: 'contacts', label: 'Contacts', icon: '☰' },
  { id: 'messages', label: 'Messages', icon: '✉' },
  { id: 'map', label: 'Map', icon: '◎' },
  { id: 'ride', label: 'TGG RIDE', icon: '⇄' },
  { id: 'missions', label: 'Missions', icon: '▣' },
  { id: 'jobs', label: 'Jobs', icon: '⌂' },
  { id: 'bookings', label: 'Bookings', icon: '✦' },
  { id: 'records', label: 'Records', icon: '♪' },
  { id: 'profile', label: 'Profile', icon: '◍' },
  { id: 'garage', label: 'Garage', icon: '⛭' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
  { id: 'alerts', label: 'Alerts', icon: '!' },
];

export const PHONE_NUMBER_PREFIX = '(555) 01';

/** Contacts the phone knows about, in the order they unlock. */
export const CONTACT_IDS = [
  'tariq-vaughn',
  'maya-osei',
  'zara-kade',
  'marisol-vega',
  'nia-bellamy',
  'skye-adeyemi',
  'rome-castellanos',
  'ivy-sloane',
  'harlan-voss',
];

const CONTACT_EXTRA = {
  'tariq-vaughn': { number: '01', venue: null, hint: 'Night cargo floor. Knows every gate.' },
  'maya-osei': { number: '02', venue: 'studio-808', hint: 'Studio 808, Studio Row. Books by the hour.' },
  'zara-kade': { number: '03', venue: 'neon-room', hint: 'Books the Neon Room. Answers after 6.' },
  'marisol-vega': { number: '04', venue: 'vega-casting', hint: 'Casting office on Midtown Row.' },
  'nia-bellamy': { number: '05', venue: 'neon-room', hint: 'On the bill tonight. Text first.' },
  'skye-adeyemi': { number: '06', venue: 'the-current', hint: '91.7 The Current. Live after 18:00.' },
  'rome-castellanos': { number: '07', venue: 'the-vault', hint: 'The Vault. Members and deals.' },
  'ivy-sloane': { number: '08', venue: 'the-crown', hint: 'THE CROWN main room. Books the headline.' },
  'harlan-voss': { number: '09', venue: 'the-crown', hint: 'Voss Records. The label room above THE CROWN.' },
};

/** Seeded conversations. `when` gates a thread on mission progress. */
const THREADS = [
  {
    contactId: 'tariq-vaughn',
    unread: 1,
    messages: [
      { from: 'them', text: 'Gate 9 closes at 02:00. If the crate is not on the dock by then it rides tomorrow.' },
      { from: 'me', text: 'On my way.' },
    ],
  },
  {
    contactId: 'maya-osei',
    unread: 1,
    messages: [
      { from: 'them', text: 'Room is free at 23:00. Bring the loop, not the excuses.' },
      { from: 'them', text: 'And do not touch the console gain. I will know.' },
    ],
  },
  {
    contactId: 'zara-kade',
    unread: 0,
    messages: [
      { from: 'them', text: 'Neon Room, 8th Street. Door list is open under your name.' },
      { from: 'me', text: 'What is the set worth?' },
      { from: 'them', text: 'Depends if the room stays. Bring four tracks.' },
    ],
  },
  {
    contactId: 'marisol-vega',
    unread: 0,
    messages: [{ from: 'them', text: 'Casting Thursday. Do not wear the van clothes.' }],
  },
  {
    contactId: 'nia-bellamy',
    unread: 0,
    messages: [{ from: 'them', text: 'I heard the loop. It is not finished. That is a compliment.' }],
  },
  {
    contactId: 'skye-adeyemi',
    unread: 0,
    messages: [{ from: 'them', text: 'Segment is nine minutes. Talk like a person.' }],
  },
  {
    contactId: 'rome-castellanos',
    unread: 0,
    messages: [{ from: 'them', text: 'Vault is members only. Bring a number, not a pitch deck.' }],
  },
  {
    contactId: 'ivy-sloane',
    unread: 0,
    messages: [{ from: 'them', text: 'Main room is held until Thursday. Do not make me give it to the label.' }],
  },
  {
    contactId: 'harlan-voss',
    unread: 0,
    messages: [{ from: 'them', text: 'You signed well. The label room is above the Crown — bring a number, not a story.' }],
  },
];

/** Incoming replies, cycled per send so a thread never dead-ends. */
const REPLIES = {
  'tariq-vaughn': ['Copy that, boss.', 'Bring the manifest this time.', 'If the gate is wet, take the long way.'],
  'maya-osei': ['Bring it to the room.', 'That is a start. Not a record.', 'Do not make me ask twice.'],
  'zara-kade': ['I will put you on the list.', 'Room is at 400. Do not bring the whole city.', 'Door closes at one.'],
  'marisol-vega': ['Thursday. Be early.', 'Read it straight.', 'I will tell them you are coming.'],
  'nia-bellamy': ['Play it for the back of the room.', 'You are closer than you think.', 'I will be by the bar.'],
  'skye-adeyemi': ['Segment is booked.', 'Say something true.', 'We go live at the top of the hour.'],
  'rome-castellanos': ['Numbers first.', 'I will hold a table.', 'Do not be late. Do not be early.'],
  'ivy-sloane': ['I can hold the room.', 'What does the balcony look like?', 'Send me the run time.'],
  'harlan-voss': ['Send the terms.', 'The masters stay mine.', 'What is the advance?'],
};



/** Three tap-friendly replies per contact, so a phone can answer without a keyboard. */
export const QUICK_REPLIES = {
  'tariq-vaughn': ['On my way.', 'Gate 9 or the long way?', 'Crate is loaded.'],
  'maya-osei': ['I have the loop.', 'Give me an hour.', 'What time is the room free?'],
  'zara-kade': ['Put me on the list.', 'Four tracks, no filler.', 'What does the door pay?'],
  'marisol-vega': ['I can be there.', 'What is the read?', 'Send the sides.'],
  'nia-bellamy': ['Come to the set.', 'It is closer than I thought.', 'Listen to bar five.'],
  'skye-adeyemi': ['I will say it straight.', 'Book the segment.', 'What is the first question?'],
  'rome-castellanos': ['A cut of the door.', 'I bring the room.', 'What is your number?'],
  'ivy-sloane': ['Put my name on the board.', 'I will hold the main room.', 'What time is soundcheck?'],
  'harlan-voss': ['I will hear the offer.', 'What is the number?', 'The masters stay mine.'],
};

export function phoneDefaults() {
  return { threads: [], calls: [], alerts: [], seeded: false, nav: null, lastReadAt: 0 };
}

/** Read the phone block without mutating the save. */
export function readPhone(save) {
  const raw = save?.world?.phone || {};
  return {
    ...phoneDefaults(),
    ...raw,
    threads: Array.isArray(raw.threads) ? raw.threads : [],
    calls: Array.isArray(raw.calls) ? raw.calls : [],
    alerts: Array.isArray(raw.alerts) ? raw.alerts : [],
  };
}

const mayaContactReady = (save, contactId) => contactId !== 'maya-osei' || mayaUnlocked(save);

// Hide old seeded messages before the current career has returned the van.
// Read-only presentation: writing a phone action always uses the raw history
// so nothing from a legacy save is dropped or rewritten.
export function visibleStoryPhone(save) {
  const phone = readPhone(save);
  if (mayaUnlocked(save)) return phone;
  const allowed = row => mayaContactReady(save,row.contactId);
  return { ...phone, threads:phone.threads.filter(allowed), calls:phone.calls.filter(allowed),
    alerts:phone.alerts.filter(allowed) };
}

function withPhone(save, phone) {
  return { ...save, world: { ...(save.world || {}), phone }, modified: Date.now() };
}

/** Seed the phone once, then leave existing history alone. */
export function ensurePhone(save, at = Date.now()) {
  const phone = readPhone(save);
  if (phone.seeded) return save;
  const threads = THREADS.filter(thread => mayaContactReady(save,thread.contactId)).map((thread) => ({
    id: thread.contactId,
    contactId: thread.contactId,
    unread: thread.unread || 0,
    messages: thread.messages.map((message, index) => ({
      id: `${thread.contactId}-${index}`,
      from: message.from,
      text: message.text,
      at: at - (thread.messages.length - index) * 3600000,
    })),
  }));
  const alerts = [
    {
      id: `seed-${at}`,
      kind: 'service',
      title: 'Welcome to Meridian LTE',
      body: 'Your phone is active. Messages, jobs, the map and the garage all live here.',
      section: 'messages',
      at,
      read: false,
    },
  ];
  return withPhone(save, { ...phone, threads, alerts, seeded: true });
}

export function contactRecords(save = null) {
  return CONTACT_IDS.map((id, index) => {
    const character = characterById(id);
    const extra = CONTACT_EXTRA[id] || {};
    return {
      id,
      name: character?.name || id,
      role: character?.role || 'Contact',
      bio: character?.bio || '',
      number: `${PHONE_NUMBER_PREFIX}${extra.number || String(index + 1).padStart(2, '0')}`,
      venueId: extra.venue || null,
      hint: extra.hint || (character?.voice || ''),
      // A host's standing and history, read from the one relationship record.
      // Contacts who never book a room have no relationship block at all.
      relationship: save && INDUSTRY_HOSTS[id] ? relationshipRecord(save, id) : null,
    };
  }).filter(contact => !save || mayaContactReady(save,contact.id));
}

export function unreadCount(save) {
  const phone = visibleStoryPhone(save);
  const messages = phone.threads.reduce((sum, thread) => sum + (thread.unread || 0), 0);
  const alerts = phone.alerts.filter((alert) => !alert.read).length;
  return messages + alerts;
}

export function threadFor(phone, contactId) {
  return phone.threads.find((thread) => thread.contactId === contactId) || null;
}

function replyFor(contactId, count) {
  const pool = REPLIES[contactId] || ['Got it.'];
  return pool[count % pool.length];
}

/**
 * Send one message and let the contact answer. Returns the new save plus the
 * thread so the HUD can render it immediately.
 */
export function sendMessage(save, contactId, text, at = Date.now()) {
  const phone = readPhone(save);
  const clean = String(text || '').trim().slice(0, 240);
  if (!mayaContactReady(save, contactId)) return { save, thread: null };
  if (!clean || !contactById(contactId)) return { save, thread: threadFor(phone, contactId) };
  const existing = threadFor(phone, contactId);
  const thread = existing
    ? { ...existing, messages: [...existing.messages] }
    : { id: contactId, contactId, unread: 0, messages: [] };
  thread.messages.push({ id: `${contactId}-${at}-me`, from: 'me', text: clean, at });
  thread.messages.push({
    id: `${contactId}-${at}-them`,
    from: 'them',
    text: replyFor(contactId, thread.messages.length),
    at: at + 1000,
  });
  thread.unread = 1;
  const threads = existing
    ? phone.threads.map((entry) => (entry.contactId === contactId ? thread : entry))
    : [...phone.threads, thread];
  const contact = contactById(contactId);
  const next = withPhone(save, {
    ...phone,
    threads,
    alerts: [
      ...phone.alerts,
      {
        id: `msg-${at}`,
        kind: 'message',
        title: `${contact?.name || 'Contact'} replied`,
        body: thread.messages[thread.messages.length - 1].text,
        section: 'messages',
        contactId,
        at: at + 1000,
        read: false,
      },
    ].slice(-40),
  });
  return { save: next, thread };
}

/**
 * An incoming message: it lands in the thread unread, with its own alert. No
 * auto-reply, because a label writing to the player is not a conversation the
 * player started.
 */
export function receiveMessage(save, contactId, text, at = Date.now()) {
  const phone = readPhone(save);
  const clean = String(text || '').trim().slice(0, 320);
  if (!clean || !contactById(contactId) || !mayaContactReady(save, contactId)) return save;
  const existing = threadFor(phone, contactId);
  const thread = existing
    ? { ...existing, messages: [...existing.messages] }
    : { id: contactId, contactId, unread: 0, messages: [] };
  thread.messages.push({ id: `${contactId}-${at}-them`, from: 'them', text: clean, at });
  thread.unread = (thread.unread || 0) + 1;
  const threads = existing
    ? phone.threads.map((entry) => (entry.contactId === contactId ? thread : entry))
    : [...phone.threads, thread];
  const contact = contactById(contactId);
  return withPhone(save, {
    ...phone,
    threads,
    alerts: [
      ...phone.alerts,
      {
        id: `note-${at}-${String(contactId).slice(0, 6)}`,
        kind: 'message',
        title: contact?.name || 'Contact',
        body: clean,
        section: 'messages',
        contactId,
        at,
        read: false,
      },
    ].slice(-40),
  });
}

/** Place a call: logs it, returns the line the contact says. */
export function logCall(save, contactId, at = Date.now()) {
  const contact = contactById(contactId);
  const phone = readPhone(save);
  if (!contact || !mayaContactReady(save, contactId)) return { save, line: null, phone: visibleStoryPhone(save) };
  const line = REPLIES[contactId]?.[(phone.calls.length + 1) % 3] || 'Call me later.';
  const calls = [...phone.calls, { id: `call-${at}`, contactId, at, line }].slice(-30);
  return { save: withPhone(save, { ...phone, calls }), line, phone: { ...phone, calls } };
}

export function contactById(id) {
  return CHARACTERS.find((character) => character.id === id) || null;
}

export function pushAlert(save, { kind = 'event', title, body, section = 'alerts', at = Date.now() }) {
  const phone = readPhone(save);
  const alert = {
    id: `${kind}-${at}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    title,
    body,
    section,
    at,
    read: false,
  };
  return withPhone(save, { ...phone, alerts: [...phone.alerts, alert].slice(-40) });
}

export function markThreadRead(save, contactId) {
  const phone = readPhone(save);
  return withPhone(save, {
    ...phone,
    threads: phone.threads.map((thread) =>
      thread.contactId === contactId ? { ...thread, unread: 0 } : thread,
    ),
  });
}

export function markAlertRead(save, id) {
  const phone = readPhone(save);
  return withPhone(save, {
    ...phone,
    alerts: phone.alerts.map((alert) => (alert.id === id ? { ...alert, read: true } : alert)),
  });
}

export function markAlertsRead(save) {
  const phone = readPhone(save);
  return withPhone(save, {
    ...phone,
    lastReadAt: Date.now(),
    alerts: phone.alerts.map((alert) => ({ ...alert, read: true })),
  });
}

export function clearAlerts(save) {
  const phone = readPhone(save);
  return withPhone(save, { ...phone, alerts: [], lastReadAt: Date.now() });
}

/** Venue shifts are the repeatable paid work behind the Jobs tab. */
export function venueJobs(save, hour) {
  return VENUES.filter((venue) => venue?.shift).map((venue) => {
    const state = readVenueState(save, venue.id);
    const open = isVenueOpen(venue, hour);
    const workedToday = state.lastShiftDay === save?.world?.day;
    return {
      id: `${venue.id}:shift`,
      venueId: venue.id,
      title: venue.shift.label,
      detail: `${venue.name} · ${venueHoursLabel(venue)}`,
      pay: venue.shift.pay,
      reputation: venue.shift.reputation,
      hours: venueHoursLabel(venue),
      open,
      workedToday,
      state: workedToday ? 'done' : open ? 'available' : 'closed',
      prompt: venue.shift.prompt,
    };
  });
}

/** Mission rows for the Missions tab: live run first, then the catalogue. */
export function missionRows(save, run = null, career = []) {
  const completed = save?.progress?.missionsCompleted || [];
  const active = run
    ? {
        id: run.missionId,
        title: run.title || missionTitle(run.missionId),
        state: 'active',
        detail: `${run.stepIndex + 1}/${run.steps?.length || 0} · ${run.steps?.[run.stepIndex]?.label || 'In progress'}`,
      }
    : null;
  const catalogue = MISSIONS.map((mission) => {
    const done = completed.includes(mission.id);
    const access = missionAvailable(save, mission, MISSIONS);
    return {
      id: mission.id,
      title: mission.title,
      state: mission.status === 'implemented' ? (access.available ? (done ? 'done' : 'available') : 'locked') : 'production',
      detail:
        done
          ? (access.available ? 'Complete · replayable' : `Recorded · replay locked · ${access.reason}`)
          : mission.status !== 'implemented'
            ? 'In production'
            : access.available
              ? 'Playable from the menu'
              : access.reason || 'Locked',
      reason: access.reason,
      rewards: mission.rewards || null,
    };
  });
  // Career missions run in the world rather than from a story scene: they keep
  // their own state row and never offer the menu's Play button.
  return { active, catalogue: [...catalogue, ...career], completed: completed.length, campaignActs: campaignActStatus(save) };
}

function missionTitle(id) {
  return MISSIONS.find((mission) => mission.id === id)?.title || 'Mission';
}

/** Map points for the Map tab and for navigation. */
export function mapPoints({ save, player, van, objective, opportunities = null } = {}) {
  const points = VENUES.map((venue) => ({
    id: `venue:${venue.id}`,
    kind: 'venue',
    label: venue.name,
    x: venue.entrance.x,
    z: venue.entrance.z,
    detail: venueHoursLabel(venue),
    open: isVenueOpen(venue, save?.world?.hour ?? 23),
  }));
  if (player) points.push({ id: 'player', kind: 'player', label: 'You', x: player.x, z: player.z });
  if (van) points.push({ id: 'van', kind: 'van', label: 'Cargo van', x: van.x, z: van.z });
  if (objective) {
    points.push({ id: 'objective', kind: 'objective', label: objective.label, x: objective.x, z: objective.z });
  }
  // A posted job is a place, not just a line on the board: the Map tab routes
  // to the same door the street prompt stands at.
  const jobs = [...(opportunities?.active || []), ...(opportunities?.open || [])];
  const seen = new Set();
  jobs.forEach((job) => {
    const venue = VENUES.find((entry) => entry.id === job.venueId);
    if (!venue || seen.has(job.id)) return;
    seen.add(job.id);
    points.push({
      id: `opportunity:${job.id}`,
      kind: 'opportunity',
      label: `${job.title} · ${venue.name}`,
      x: venue.entrance.x,
      z: venue.entrance.z,
      detail: job.status === 'accepted' ? 'Due tonight' : `$${job.pay} · posted`,
    });
  });
  return points;
}

export function garageVehicles(save) {
  const garage = save?.world?.garage || {};
  const vehicles = Array.isArray(garage.vehicles) && garage.vehicles.length
    ? garage.vehicles
    : [{ id: 'cargo-van', name: 'Meridian Cargo Van', plate: 'TGG 808', condition: 100, fuel: 82 }];
  return vehicles.map((vehicle) => ({
    ...vehicle,
    paint: vehicle.paint || '#e6e2d6',
    repairCost: repairQuote(vehicle),
    refuelCost: refuelQuote(vehicle),
    // The last vehicle in the garage has no resale quote: selling it would
    // leave the player with nothing to drive.
    salePrice: vehicles.length > 1 ? resaleValue(vehicle.id) : null,
  }));
}

export function profileRows(save) {
  const career = readCareer(save);
  const { rank } = rankFor(career.track, career.xp, save?.world?.story?.flags || {});
  const profile = save?.profile || {};
  const level = levelForXp(profile.xp || save?.progress?.xp || 0);
  return {
    name: profile.name || 'Newcomer',
    career: profile.careerLabel || profile.careerId || 'Unassigned',
    careerRank: rank?.name || '',
    careerXp: career.xp,
    district: profile.districtId || 'runway',
    cash: profile.cash || 0,
    reputation: profile.reputation || 0,
    xp: profile.xp || 0,
    energy: profile.energy ?? 100,
    level: level.level,
    rank: level.title,
    next: level.percent,
    skills: profile.skills || {},
    completed: (save?.progress?.missionsCompleted || []).length,
    releases: (save?.releases || []).length,
    background: profile.background || '',
    avatar: profile.avatar || {},
  };
}
