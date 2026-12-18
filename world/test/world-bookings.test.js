import test from 'node:test';
import assert from 'node:assert/strict';

import {
  acceptBooking,
  acceptedBookingFor,
  arrivalLine,
  bookingBoard,
  completeBooking,
  declineBooking,
  districtEvents,
  ensureBookings,
  greetBookingArrival,
  readBookings,
} from '../src/world/bookings.js';
import { createCareerSave } from '../src/world/save.js';
import { bookStudioRoom } from '../src/world/studio-booking.js';
import { localBookingDistance } from '../src/world/booking-compare.js';
import { readPhone } from '../src/world/phone.js';
import { readVenueState } from '../src/world/venues.js';

function baseSave({ career = {}, profile = {}, flags = {}, venues = {} } = {}) {
  const save = createCareerSave({
    profile: {
      id: 'booking-test',
      name: 'Ade Goode',
      careerId: 'artist',
      careerLabel: 'Artist',
      districtId: 'runway',
      cash: 1000,
      reputation: 8,
      xp: 250,
      energy: 90,
      skills: { voice: 4, writing: 3 },
      ...profile,
    },
  }).save;
  return {
    ...save,
    profile: { ...save.profile, ...profile },
    world: {
      ...save.world,
      career: { ...save.world.career, careerId: 'artist', xp: 0, ...career },
      story: { ...save.world.story, flags: { ...flags } },
      venues,
    },
  };
}

const groupFor = (board, venueId) => board.groups.find((group) => group.venueId === venueId);

test('the board opens the Neon Room and explains the locked Crown and Festival rooms', () => {
  const refreshed = ensureBookings(baseSave(), { day: 1, hour: 23 });
  assert.equal(refreshed.changed, true);
  const board = bookingBoard(refreshed.save, { day: 1, hour: 23 });

  const neon = groupFor(board, 'neon-room');
  assert.equal(neon.state, 'offer');
  assert.equal(neon.offer.action, 'set');
  assert.equal(neon.offer.status, 'received');
  assert.match(neon.offer.payoutLabel, /\$180 · \+3 rep · \+90 XP/, 'the board shows the venue’s existing payout');
  assert.ok(neon.offer.audience > 0);

  const crown = groupFor(board, 'the-crown');
  assert.equal(crown.state, 'locked');
  assert.match(crown.reason, /room credit/i);
  const festival = groupFor(board, 'meridian-festival');
  assert.equal(festival.state, 'locked');
  assert.match(festival.reason, /Crown headline|festival gate|reputation/i);

  assert.ok(readPhone(refreshed.save).alerts.some((alert) => alert.section === 'bookings'));
});

test('accepting and playing a room records completion through the existing venue payout', () => {
  const refreshed = ensureBookings(baseSave(), { day: 1, hour: 23 });
  const offer = groupFor(bookingBoard(refreshed.save, { day: 1, hour: 23 }), 'neon-room').offer;
  const accepted = acceptBooking(refreshed.save, { id: offer.id, day: 1 });
  assert.equal(accepted.ok, true);
  assert.equal(readBookings(accepted.save).offers.find((entry) => entry.id === offer.id).status, 'accepted');
  assert.equal(bookingBoard(accepted.save, { day: 1, hour: 23 }).activeId, offer.id);

  const completed = completeBooking(accepted.save, { venueId: 'neon-room', action: 'set', day: 1 });
  assert.equal(completed.status, 'completed');
  assert.ok(readVenueState(completed.save, 'neon-room').following > 0, 'the room gains followers');
  assert.equal(completed.save.world.career.history.at(-1).kind, 'booking');
  assert.equal(completed.save.profile.cash, accepted.save.profile.cash, 'booking completion does not pay a second time');

  assert.equal(completeBooking(completed.save, { venueId: 'neon-room', action: 'set', day: 1 }), null);
  assert.equal(bookingBoard(completed.save, { day: 1, hour: 23 }).playedToday, true);
});

test('a played booking leaves a show report that explains what changed and what it opened', () => {
  const refreshed = ensureBookings(baseSave(), { day: 1, hour: 23 });
  const offer = groupFor(bookingBoard(refreshed.save, { day: 1, hour: 23 }), 'neon-room').offer;
  const accepted = acceptBooking(refreshed.save, { id: offer.id, day: 1 });
  const completed = completeBooking(accepted.save, {
    venueId: 'neon-room',
    action: 'set',
    day: 1,
    result: { cash: 180, reputation: 3, xp: 90 },
  });

  const report = bookingBoard(completed.save, { day: 1, hour: 23 }).lastReport;
  assert.equal(report.venueId, 'neon-room');
  assert.equal(report.room, offer.audience, 'the report shows the room that was on the contract');
  assert.equal(report.followers, offer.following);
  assert.deepEqual(
    report.changes.map((change) => change.label),
    ['Room', 'Cash', 'Reputation', 'Career XP', 'Followers'],
  );
  assert.equal(report.changes.find((change) => change.label === 'Cash').value, '$180');
  assert.equal(report.changes.find((change) => change.label === 'Reputation').value, '+3');
  assert.equal(report.opened[0].venueId, 'the-crown');
  assert.match(report.opened[0].line, /room credit/i);
  assert.equal(completed.save.profile.cash, accepted.save.profile.cash, 'the report does not pay again');
  assert.equal(readBookings(completed.save).offers[0].report.opened[0].venueName, 'THE CROWN');
});

test('the Crown report takes its numbers from the settlement and shows the field gate', () => {
  const save = baseSave({ career: { xp: 320 }, profile: { reputation: 40 }, flags: { 'crown-headliner': true } });
  const refreshed = ensureBookings(save, { day: 2, hour: 23 });
  const offer = groupFor(bookingBoard(refreshed.save, { day: 2, hour: 23 }), 'the-crown').offer;
  const accepted = acceptBooking(refreshed.save, { id: offer.id, day: 2 });
  const completed = completeBooking(accepted.save, {
    venueId: 'the-crown',
    action: 'perform',
    day: 2,
    result: { sold: 1208, cash: 19831, reputation: 12, careerXp: 140, following: 2184 },
  });

  const report = bookingBoard(completed.save, { day: 2, hour: 23 }).lastReport;
  assert.equal(report.room, 1208);
  assert.equal(report.followers, 2184, 'Crown followers are counted from the settlement, not added twice');
  assert.equal(report.changes.find((change) => change.label === 'Cash').value, '$19,831');
  assert.equal(report.changes.find((change) => change.label === 'Career XP').value, '+140');
  assert.deepEqual(report.opened.map((room) => room.venueId), ['meridian-festival', 'the-crown']);
  assert.match(report.opened[0].line, /headliner status opens the field gate/i);
  assert.equal(readVenueState(completed.save, 'the-crown').following, 0, 'the venue keeps the settlement’s followers');
});

test('a played Neon night opens Rome’s members room to the booking board', () => {
  const save = baseSave();
  save.world.bookings = {
    day: 1,
    offers: [],
    history: [{ id: 'neon-room-1-0', venueId: 'neon-room', status: 'completed', day: 1, audience: 400, following: 20 }],
  };
  const refreshed = ensureBookings(save, { day: 2, hour: 23 });
  const vault = groupFor(bookingBoard(refreshed.save, { day: 2, hour: 23 }), 'the-vault');

  assert.equal(vault.state, 'offer', 'the fourth room joins the board without a second booking engine');
  assert.equal(vault.offer.npcName, 'Rome Castellanos');
  assert.equal(vault.offer.action, 'pitch', 'the offer routes into the venue’s existing activity');
  assert.match(vault.offer.payoutLabel, /\$220 · \+5 rep · \+100 XP/);
  assert.equal(vault.relationship.standing, 'New name');
});

test('Rome keeps the members room shut until a room credit or a producer name opens it', () => {
  const refreshed = ensureBookings(baseSave({ career: { xp: 0 } }), { day: 1, hour: 23 });
  const vault = groupFor(bookingBoard(refreshed.save, { day: 1, hour: 23 }), 'the-vault');
  assert.equal(vault.state, 'locked');
  assert.match(vault.reason, /Neon set|producer credit|remembers/i);
});

test('a host who keeps booking you opens the larger room before the numbers do', () => {
  const save = baseSave();
  save.world.relationships = { 'nia-bellamy': { shows: 2, misses: 0, lastNight: 2 } };
  const refreshed = ensureBookings(save, { day: 3, hour: 23 });
  const neon = groupFor(bookingBoard(refreshed.save, { day: 3, hour: 23 }), 'neon-room');

  assert.equal(neon.relationship.standing, 'Trusted');
  assert.match(neon.offer.title, /late set/i, 'standing opens the featured room without new reputation');
});

test('an accepted booking puts a marquee and a queue on the street', () => {
  const refreshed = ensureBookings(baseSave(), { day: 1, hour: 23 });
  const offer = groupFor(bookingBoard(refreshed.save, { day: 1, hour: 23 }), 'neon-room').offer;
  const accepted = acceptBooking(refreshed.save, { id: offer.id, day: 1 });

  const street = districtEvents(accepted.save, { day: 1, hour: 23 });
  assert.equal(street.length, 1);
  assert.equal(street[0].venueId, 'neon-room');
  assert.deepEqual(street[0].entrance, { x: 40, z: -32 });
  assert.match(street[0].label, /NIGHT 1/);

  assert.deepEqual(districtEvents(refreshed.save, { day: 1, hour: 23 }), [], 'an unaccepted offer does not dress the street');
  const completed = completeBooking(accepted.save, { venueId: 'neon-room', action: 'set', day: 1 });
  assert.deepEqual(districtEvents(completed.save, { day: 1, hour: 23 }), [], 'a played night comes off the street');
});

const hostMemoryLine = (save) => greetBookingArrival(save, { venueId: 'neon-room', day: 1, hour: 23 });

test('a host who has booked you before says so on arrival', () => {
  const refreshed = ensureBookings(baseSave(), { day: 1, hour: 23 });
  const offer = groupFor(bookingBoard(refreshed.save, { day: 1, hour: 23 }), 'neon-room').offer;
  const accepted = acceptBooking(refreshed.save, { id: offer.id, day: 1 });
  const withHistory = {
    ...accepted.save,
    world: { ...accepted.save.world, relationships: { 'nia-bellamy': { shows: 1, misses: 0, lastNight: 0 } } },
  };
  const arrival = hostMemoryLine(withHistory);
  assert.match(arrival.line, /Night 1/i);
  assert.match(arrival.line, /played here/i);
});

test('the host recognises a booked artist once on arrival and names the room', () => {
  const refreshed = ensureBookings(baseSave(), { day: 1, hour: 23 });
  const offer = groupFor(bookingBoard(refreshed.save, { day: 1, hour: 23 }), 'neon-room').offer;
  const accepted = acceptBooking(refreshed.save, { id: offer.id, day: 1 });

  assert.equal(acceptedBookingFor(refreshed.save, { venueId: 'neon-room', day: 1, hour: 23 }), null, 'an unaccepted offer is not a booking');
  assert.equal(acceptedBookingFor(accepted.save, { venueId: 'neon-room', day: 1, hour: 23 }).id, offer.id);
  assert.equal(acceptedBookingFor(accepted.save, { venueId: 'the-crown', day: 1, hour: 23 }), null);

  const line = arrivalLine(offer);
  assert.match(line, /night 1/i);
  assert.match(line, new RegExp(offer.role, 'i'));
  assert.match(line, new RegExp(offer.audience.toLocaleString('en-US')));

  const first = greetBookingArrival(accepted.save, { venueId: 'neon-room', day: 1, hour: 23 });
  assert.equal(first.ok, true);
  assert.equal(first.line, line);
  assert.ok(first.save.world.bookings.offers.find((entry) => entry.id === offer.id).greetedAt, 'the greeting is remembered');
  assert.equal(readBookings(first.save).offers.find((entry) => entry.id === offer.id).status, 'accepted', 'a greeting does not change the booking');
  assert.equal(first.save.profile.cash, accepted.save.profile.cash);

  const again = greetBookingArrival(first.save, { venueId: 'neon-room', day: 2, hour: 1 });
  assert.equal(again.line, null, 'the host only says it the first time, even after midnight');
  assert.equal(greetBookingArrival(first.save, { venueId: 'the-crown', day: 1, hour: 23 }), null);
});

test('the Crown host names the headline and the sold room on arrival', () => {
  const save = baseSave({ career: { xp: 320 }, profile: { reputation: 40 }, flags: { 'crown-headliner': true } });
  const refreshed = ensureBookings(save, { day: 4, hour: 22 });
  const offer = groupFor(bookingBoard(refreshed.save, { day: 4, hour: 22 }), 'the-crown').offer;
  const accepted = acceptBooking(refreshed.save, { id: offer.id, day: 4 });
  const arrival = greetBookingArrival(accepted.save, { venueId: 'the-crown', day: 4, hour: 22 });

  assert.match(arrival.line, /night 4/i);
  assert.match(arrival.line, /headliner/i);
  assert.match(arrival.line, new RegExp(offer.audience.toLocaleString('en-US')));
  assert.match(arrival.line, /board/i);
  assert.equal(arrival.offer.npcName, 'Ivy Sloane');
});

test('a set after midnight still belongs to the night it was booked for', () => {
  const day1 = ensureBookings(baseSave(), { day: 1, hour: 23 });
  const neon = groupFor(bookingBoard(day1.save, { day: 1, hour: 23 }), 'neon-room').offer;
  const accepted = acceptBooking(day1.save, { id: neon.id, day: 1, hour: 23 });
  assert.equal(accepted.ok, true);

  const afterMidnight = ensureBookings(accepted.save, { day: 2, hour: 1 });
  assert.equal(afterMidnight.changed, false);
  assert.equal(readBookings(afterMidnight.save).offers.find((entry) => entry.id === neon.id).status, 'accepted');

  const completed = completeBooking(accepted.save, { venueId: 'neon-room', action: 'set', day: 2, hour: 1 });
  assert.equal(completed.status, 'completed');
});

test('a headliner unlocks the larger Crown and Festival offers, and one night blocks the other choice', () => {
  const save = baseSave({
    career: { xp: 320 },
    profile: { reputation: 40 },
    flags: { 'crown-headliner': true },
    venues: { 'the-crown': { following: 1500 } },
  });
  const refreshed = ensureBookings(save, { day: 2, hour: 23 });
  const board = bookingBoard(refreshed.save, { day: 2, hour: 23 });

  const crown = groupFor(board, 'the-crown');
  const festival = groupFor(board, 'meridian-festival');
  assert.equal(crown.state, 'offer');
  assert.match(crown.offer.title, /headline/i);
  assert.equal(crown.offer.npcName, 'Ivy Sloane');
  assert.equal(festival.state, 'offer');
  assert.ok(festival.offer.audience >= 1600, 'followers raise the festival room');

  const accepted = acceptBooking(refreshed.save, { id: crown.offer.id, day: 2 });
  assert.equal(accepted.ok, true);
  const blocked = acceptBooking(accepted.save, { id: festival.offer.id, day: 2 });
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /one booking a night/i);
});

test('Voss fronts the smaller Crown room while Ivy keeps the headline', () => {
  const refreshed = ensureBookings(
    baseSave({
      career: { xp: 120 },
      profile: { reputation: 20 },
      flags: { 'crown-deal': true },
    }),
    { day: 3, hour: 23 },
  );
  const crown = groupFor(bookingBoard(refreshed.save, { day: 3, hour: 23 }), 'the-crown');
  assert.equal(crown.state, 'offer');
  assert.equal(crown.offer.npcName, 'Harlan Voss');
});

test('a missed accepted offer fails at midnight, lowers the next board and enters career history', () => {
  const save = baseSave({
    career: { xp: 320 },
    profile: { reputation: 40 },
    flags: { 'crown-headliner': true },
  });
  const day3 = ensureBookings(save, { day: 3, hour: 23 });
  const festival = groupFor(bookingBoard(day3.save, { day: 3, hour: 23 }), 'meridian-festival').offer;
  const accepted = acceptBooking(day3.save, { id: festival.id, day: 3 });
  assert.equal(accepted.ok, true);

  const day4 = ensureBookings(accepted.save, { day: 4, hour: 23 });
  const history = readBookings(day4.save).history;
  assert.ok(history.some((entry) => entry.venueId === 'meridian-festival' && entry.status === 'failed'));
  assert.equal(day4.save.world.career.history.at(-1).kind, 'booking-missed');

  const nextBoard = bookingBoard(day4.save, { day: 4, hour: 23 });
  assert.equal(groupFor(nextBoard, 'the-crown').state, 'locked');
  assert.equal(groupFor(nextBoard, 'meridian-festival').state, 'locked');
  const neon = groupFor(nextBoard, 'neon-room');
  assert.equal(neon.state, 'offer');
  assert.equal(neon.offer.tier, 0, 'the make-good room is the smaller set');
  assert.match(nextBoard.reliability, /missed night/i);
});

test('unanswered offers expire and a passed offer does not poison the next board', () => {
  const day4 = ensureBookings(baseSave(), { day: 4, hour: 23 });

  // An offer nobody answered expires at the next rollover.
  const expired = ensureBookings(day4.save, { day: 5, hour: 23 });
  const expiredHistory = readBookings(expired.save).history;
  assert.ok(expiredHistory.some((entry) => entry.venueId === 'neon-room' && entry.status === 'expired'));

  // A deliberate pass is not a missed commitment.
  const neon = groupFor(bookingBoard(day4.save, { day: 4, hour: 23 }), 'neon-room').offer;
  const declined = declineBooking(day4.save, { id: neon.id, day: 4 });
  assert.equal(declined.ok, true);
  const day5 = ensureBookings(declined.save, { day: 5, hour: 23 });
  const history = readBookings(day5.save).history;
  assert.ok(history.some((entry) => entry.venueId === 'neon-room' && entry.status === 'declined'));

  const board = bookingBoard(day5.save, { day: 5, hour: 23 });
  assert.equal(groupFor(board, 'neon-room').state, 'offer');
  assert.equal(board.reliability, null, 'passing is not a missed commitment');
});

test('followers raise the room a venue can offer', () => {
  const quiet = ensureBookings(baseSave(), { day: 6, hour: 23 });
  const quietNeon = groupFor(bookingBoard(quiet.save, { day: 6, hour: 23 }), 'neon-room').offer;

  const loud = ensureBookings(
    baseSave({
      career: { xp: 120 },
      profile: { reputation: 45 },
      venues: { 'the-crown': { following: 1600 } },
    }),
    { day: 6, hour: 23 },
  );
  const loudNeon = groupFor(bookingBoard(loud.save, { day: 6, hour: 23 }), 'neon-room').offer;
  assert.ok(loudNeon.audience > quietNeon.audience);
  assert.ok(loudNeon.following > quietNeon.following);
});

test('read-only comparison shows real room caps, terms, schedules and studio rates',()=>{
 const save=ensureBookings(baseSave(),{day:1,hour:23}).save;
 const initial=JSON.stringify(save);
 const board=bookingBoard(save,{day:1,hour:23});
 const neon=board.compare.find(row=>row.venueId==='neon-room');
 const offer=groupFor(board,'neon-room').offer;
 assert.equal(neon.capacity,400);
 assert.equal(neon.audience,offer.audience);
 assert.equal(neon.payout,offer.payoutLabel);
 assert.equal(neon.guarantee,offer.guarantee);
 assert.equal(neon.open,true);
 assert.equal(bookingBoard(save,{day:1,hour:20}).compare.find(row=>row.venueId==='neon-room').open,false);
 assert.ok(!board.compare.some(row=>row.venueId==='the-crown'));
 assert.match(board.compare.find(row=>row.venueId==='studio-808').setup,/2h · \$180.*6h · \$420/);
 assert.equal(JSON.stringify(save),initial);
 const booked=bookStudioRoom(save,{optionId:'studio-two-hours',day:1,hour:23});
 assert.ok(booked.ok,booked.reason);
 const studio=bookingBoard(booked.save,{day:1,hour:23}).compare.find(row=>row.venueId==='studio-808');
 assert.equal(studio.status,'Room held');
 assert.match(studio.setup,/2 hours · \$180 paid/);
 assert.match(studio.payout,/depends on the finished take/);
});

test('booking distance uses only venue and player pins on the current game map',()=>{
 const me={id:'player',x:13,z:8}, venue={id:'venue:neon-room',kind:'venue',x:16,z:12};
 assert.equal(localBookingDistance('neon-room',{points:[me,venue]}),5);
 assert.equal(localBookingDistance('neon-room',{points:[me,{...venue,x:13,z:8}]}),0);
 assert.equal(localBookingDistance('neon-room',{points:[me,{...venue,kind:'road-link'}]}),null);
 assert.equal(localBookingDistance('neon-room',{points:[me,{...venue,x:NaN}]}),null);
 assert.equal(localBookingDistance('neon-room',{points:[me]}),null);
 assert.equal(localBookingDistance('neon-room',null),null);
});
