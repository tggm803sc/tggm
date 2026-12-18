import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTACT_IDS,
  PHONE_SECTIONS,
  QUICK_REPLIES,
  clearAlerts,
  contactRecords,
  ensurePhone,
  garageVehicles,
  logCall,
  mapPoints,
  markAlertRead,
  markAlertsRead,
  markThreadRead,
  missionRows,
  phoneDefaults,
  profileRows,
  pushAlert,
  readPhone,
  receiveMessage,
  sendMessage,
  unreadCount,
  venueJobs,
  visibleStoryPhone,
} from '../src/world/phone.js';
import { VENUES, applyVenueShift, isVenueOpen } from '../src/world/venues.js';
import { recordBookingPlayed } from '../src/world/relationships.js';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { levelForXp } from '../src/world/avatar-config.js';

function memoryStore() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function baseSave() {
  const save = createCareerSave({
    profile: {
      id: 'p1',
      name: 'Ade Goode',
      careerId: 'artist',
      careerLabel: 'Artist',
      districtId: 'runway',
      cash: 1000,
      reputation: 8,
      xp: 250,
      energy: 90,
      skills: { voice: 4, writing: 3 },
      avatar: { accentColor: '#f0a35e' },
    },
  }).save;
  // The phone's garage rows should read whatever the garage actually holds, so
  // this fixture holds a van instead of leaning on any default car.
  return {
    ...save,
    world: {
      ...save.world,
      garage: {
        vehicles: [{ id: 'cargo-van', name: 'Meridian Cargo Van', plate: 'TGG 808', condition: 100, fuel: 82 }],
        activeVehicleId: 'cargo-van',
      },
    },
  };
}

test('phone has every section with real labels', () => {
  // TGG RIDE is a section of its own, between the map that routes to a stop and
  // the mission list that does not care about fares.
  assert.equal(PHONE_SECTIONS.length, 12);
  assert.deepEqual(
    PHONE_SECTIONS.map((section) => section.id),
    ['contacts', 'messages', 'map', 'ride', 'missions', 'jobs', 'bookings', 'records', 'profile', 'garage', 'settings', 'alerts'],
  );
  PHONE_SECTIONS.forEach((section) => assert.ok(section.label && section.icon));
});

test('contacts come from the cast with numbers and quick replies', () => {
  const contacts = contactRecords();
  assert.equal(contacts.length, CONTACT_IDS.length);
  contacts.forEach((contact) => {
    assert.ok(contact.name && contact.role && contact.number.startsWith('(555) 01'));
    assert.ok(QUICK_REPLIES[contact.id]?.length >= 2, `${contact.id} has tap replies`);
  });
  assert.ok(contacts.find((contact) => contact.id === 'maya-osei').bio.includes('Studio 808'));
});

test('phone seeds once and keeps history after that', () => {
  let save = baseSave();
  assert.deepEqual(readPhone(save), phoneDefaults());
  save = ensurePhone(save, 1000);
  const phone = readPhone(save);
  assert.equal(phone.seeded, true);
  assert.equal(phone.threads.length, CONTACT_IDS.length - 1);
  assert.ok(phone.alerts.length === 1);
  assert.ok(unreadCount(save) >= 2, 'seeded unread messages count');
  const again = ensurePhone(save, 2000);
  assert.equal(readPhone(again).threads.length, CONTACT_IDS.length - 1, 'seeding is idempotent');
});

function afterFreight(save) {
  return { ...save, progress:{...save.progress, missionsCompleted:['m6-01-airport-freight']} };
}

test('sending a message appends, replies, alerts and marks unread', () => {
  let save = ensurePhone(afterFreight(baseSave()), 1000);
  const before = readPhone(save).threads.find((thread) => thread.contactId === 'maya-osei').messages.length;
  const sent = sendMessage(save, 'maya-osei', '  Loop is done.  ', 5000);
  const thread = sent.thread;
  assert.equal(thread.messages.length, before + 2, 'my message plus their reply');
  assert.equal(thread.messages.at(-2).text, 'Loop is done.', 'text is trimmed');
  assert.equal(thread.messages.at(-2).from, 'me');
  assert.equal(thread.messages.at(-1).from, 'them');
  assert.equal(thread.unread, 1);
  const phone = readPhone(sent.save);
  assert.equal(phone.alerts.at(-1).kind, 'message');
  assert.equal(phone.alerts.at(-1).section, 'messages');
  assert.equal(sendMessage(save, 'nobody', 'hello', 6000).save, save, 'unknown contact is refused');
  assert.equal(readPhone(sendMessage(save, 'maya-osei', '   ', 7000).save).threads.length, phone.threads.length);
});

test('an incoming label message lands unread and alerts, with no fake reply', () => {
  const save = ensurePhone(baseSave(), 1000);
  const before = readPhone(save).threads.find((thread) => thread.contactId === 'imani-rowe')?.messages.length || 0;
  const next = receiveMessage(save, 'imani-rowe', 'The first record moved. Follow-up at 55%.', 5000);
  const thread = readPhone(next).threads.find((entry) => entry.contactId === 'imani-rowe');
  assert.equal(thread.messages.length, before + 1, 'one incoming message, no auto-reply');
  assert.equal(thread.messages.at(-1).from, 'them');
  assert.equal(thread.messages.at(-1).text, 'The first record moved. Follow-up at 55%.');
  assert.ok(thread.unread >= 1);
  const alert = readPhone(next).alerts.at(-1);
  assert.equal(alert.kind, 'message');
  assert.equal(alert.contactId, 'imani-rowe');
  assert.equal(alert.body, 'The first record moved. Follow-up at 55%.');
  assert.equal(receiveMessage(save, 'imani-rowe', '   ', 6000), save, 'empty notes are refused');
  assert.equal(receiveMessage(save, 'nobody', 'hello', 7000), save, 'unknown contacts are refused');
});

test('reading a thread and calling a contact are recorded', () => {
  let save = ensurePhone(baseSave(), 1000);
  save = sendMessage(save, 'tariq-vaughn', 'Gate 9.', 2000).save;
  save = markThreadRead(save, 'tariq-vaughn');
  assert.equal(readPhone(save).threads.find((thread) => thread.contactId === 'tariq-vaughn').unread, 0);
  const called = logCall(save, 'tariq-vaughn', 3000);
  assert.ok(called.line.length > 3);
  assert.equal(readPhone(called.save).calls.length, 1);
  assert.equal(readPhone(called.save).calls[0].contactId, 'tariq-vaughn');
  assert.equal(logCall(save, 'nobody', 4000).line, null);
});

test('alerts can be pushed, read one by one and cleared', () => {
  let save = ensurePhone(baseSave(), 1000);
  save = pushAlert(save, { kind: 'fine', title: 'Speeding', body: '$25', section: 'alerts', at: 4000 });
  const alert = readPhone(save).alerts.at(-1);
  assert.equal(alert.read, false);
  assert.ok(unreadCount(save) > 0);
  const read = markAlertRead(save, alert.id);
  assert.equal(readPhone(read).alerts.find((entry) => entry.id === alert.id).read, true);
  const allRead = markAlertsRead(save);
  assert.equal(readPhone(allRead).alerts.every((entry) => entry.read), true);
  const cleared = clearAlerts(allRead);
  assert.equal(readPhone(cleared).alerts.length, 0);
  assert.deepEqual(readPhone(cleared).threads, readPhone(save).threads, 'clearing alerts keeps messages');
});

test('venue shifts respect opening hours and pay once per day', () => {
  const save = baseSave();
  const neon = VENUES.find((venue) => venue.id === 'neon-room');
  assert.equal(isVenueOpen(neon, 23), true, 'club is open at 23:00');
  assert.equal(isVenueOpen(neon, 12), false, 'club is closed at noon');
  assert.equal(isVenueOpen(VENUES.find((venue) => venue.id === 'vega-casting'), 12), true, 'casting office is open at noon');

  const openJobs = venueJobs(save, 23);
  const neonJob = openJobs.find((job) => job.venueId === 'neon-room');
  assert.equal(neonJob.state, 'available');
  assert.ok(neonJob.pay > 0 && neonJob.hours.includes('–'));
  assert.equal(venueJobs(save, 12).find((job) => job.venueId === 'neon-room').state, 'closed');

  const worked = applyVenueShift('neon-room', undefined, { day: 1, hour: 23 });
  assert.ok(worked && worked.cash === neonJob.pay);
  const save2 = { ...save, world: { ...save.world, venues: { 'neon-room': worked.state } } };
  assert.equal(venueJobs(save2, 23).find((job) => job.venueId === 'neon-room').state, 'done');
  assert.equal(applyVenueShift('neon-room', worked.state, { day: 1, hour: 23 }), null, 'one shift per day');
  assert.ok(applyVenueShift('neon-room', worked.state, { day: 2, hour: 2 }), 'next day pays again');
  assert.equal(applyVenueShift('vega-casting', undefined, { day: 1, hour: 2 }), null, 'closed office pays nothing');
});

test('map points carry venues, the player, the van and the objective', () => {
  const save = baseSave();
  const points = mapPoints({ save, player: { x: 1, z: 2 }, van: { x: 5, z: 6 }, objective: { x: 9, z: 9, label: 'Gate 9' } });
  assert.equal(points.filter((point) => point.kind === 'venue').length, VENUES.length);
  assert.ok(points.find((point) => point.id === 'player'));
  assert.ok(points.find((point) => point.kind === 'van'));
  assert.equal(points.find((point) => point.id === 'objective').label, 'Gate 9');
  assert.ok(points.find((point) => point.id === 'venue:neon-room').detail.includes('–'));
});

test('garage, profile and mission rows read the save', () => {
  const save = baseSave();
  const vehicles = garageVehicles(save);
  assert.equal(vehicles[0].name, 'Meridian Cargo Van');
  assert.equal(vehicles[0].plate, 'TGG 808');
  const profile = profileRows(save);
  assert.equal(profile.name, 'Ade Goode');
  assert.equal(profile.career, 'Artist');
  assert.equal(profile.level, levelForXp(250).level);
  assert.equal(profile.skills.voice, 4);
  const missions = missionRows(save, null);
  assert.equal(missions.completed, 0);
  assert.equal(missions.active, null);
  assert.ok(missions.catalogue.length >= 3);
  const rows = missionRows({ ...save, progress: { ...save.progress, missionsCompleted: ['m1-01-deadline-gate-9'] } }, null);
  assert.ok(rows.catalogue.find((mission) => mission.id === 'm1-01-deadline-gate-9').state === 'done');
});

test('contacts show host standing, history and the next unlock', () => {
  let save = ensurePhone(afterFreight(baseSave()), 1000);
  save = sendMessage(save, 'maya-osei', 'Loop is done.', 2000).save;
  save = recordBookingPlayed(save, { npcId: 'maya-osei', venueId: 'studio-808', night: 2, at: 3000 });

  const contacts = contactRecords(save);
  const maya = contacts.find((contact) => contact.id === 'maya-osei');
  assert.ok(maya.relationship, 'a host carries a relationship record');
  assert.equal(maya.relationship.standing, 'Known');
  assert.equal(maya.relationship.shows, 1);
  assert.equal(maya.relationship.counts.played, 1);
  assert.equal(maya.relationship.counts.conversations, 1);
  assert.equal(maya.relationship.next.label, 'Trusted');
  assert.ok(maya.relationship.greeting.line.length > 10, 'the host has a greeting for the room');
  assert.equal(contacts.find((contact) => contact.id === 'tariq-vaughn').relationship, null, 'non-hosts have no standing block');
  assert.ok(contacts.find((contact) => contact.id === 'ivy-sloane'), 'the Crown host is in the phone');
  assert.equal(contactRecords()[0].relationship, null, 'the static directory still works');
});

test('phone history survives a save round trip', () => {
  const store = memoryStore();
  let save = ensurePhone(baseSave(), 1000);
  save = sendMessage(save, 'zara-kade', 'Four tracks.', 2000).save;
  save = { ...save, world: { ...save.world, venues: {} } };
  assert.equal(writeSave(save, store).ok, true);
  const reloaded = loadSave('slot-1', store);
  assert.equal(reloaded.ok, true);
  const phone = readPhone(reloaded.save);
  assert.equal(phone.seeded, true);
  assert.ok(phone.threads.find((thread) => thread.contactId === 'zara-kade').messages.some((message) => message.text === 'Four tracks.'));
  assert.ok(readPhone(reloaded.save).alerts.some((alert) => alert.kind === 'message'));
  assert.equal(ensurePhone(reloaded.save).world.phone.seeded, true);
});

test('legacy Maya phone messages stay saved but cannot be accessed before the van return',()=>{
  const earned=receiveMessage(ensurePhone(afterFreight(baseSave()),1000),'maya-osei','Studio note',2000);
  const before={...earned,progress:{...earned.progress,missionsCompleted:['m1-01-deadline-gate-9']}};
  assert.ok(readPhone(before).threads.some(t=>t.contactId==='maya-osei'));
  assert.equal(visibleStoryPhone(before).threads.some(t=>t.contactId==='maya-osei'),false);
  assert.equal(contactRecords(before).some(t=>t.id==='maya-osei'),false);
  assert.equal(sendMessage(before,'maya-osei','Any reply?').save,before);
  assert.equal(logCall(before,'maya-osei').line,null);
  assert.equal(receiveMessage(before,'maya-osei','Do not seed'),before);
  assert.ok(visibleStoryPhone(afterFreight(before)).threads.some(t=>t.contactId==='maya-osei'));
});
