import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMogulAction, labelStudioConflict, mogulChart, readMogul, MOGUL_ARTISTS } from '../src/world/mogul-empire.js';
import { bookStudioRoom } from '../src/world/studio-booking.js';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';

const at = (day, hour, atStudioDesk = false) => ({ day, hour, atStudioDesk, at: day * 100 + hour });
const fresh = (rep = 0) => {
  const { save } = createCareerSave({ profile: { id: 'qa-jordan', name: 'Jordan', careerId: 'music-producer' } });
  return { ...save, profile: { ...save.profile, cash: 1800, reputation: rep } };
};
function send(save, action, input, context = at(1, 19)) {
  const result = applyMogulAction(save, action, input, context);
  assert.ok(result.ok, result.reason);
  return result.save;
}
function roster(save, ...ids) {
  return ids.reduce((career, artistId) => send(send(career, 'scout', { artistId }), 'sign', { artistId }), save);
}
const option = (artistId, day = 1, hour = 20) => ({ artistId, day, hour });
const ids = MOGUL_ARTISTS.map(({ id }) => id);

test('scout before signing; duplicate sign and scout do not reward or mutate', () => {
  const save = fresh();
  assert.equal(applyMogulAction(save, 'sign', { artistId: ids[0] }, at(1, 19)).ok, false);
  const signed = roster(save, ids[0]);
  assert.equal(readMogul(signed).roster[0].status, 'signed');
  assert.equal(readMogul(save).roster.length, 0);
  for (const action of ['scout', 'sign']) {
    assert.equal(applyMogulAction(signed, action, { artistId: ids[0] }, at(1, 19)).ok, false);
  }
  assert.equal(signed.profile.cash, save.profile.cash);
});

test('same-room collision blocks artists and score, adjacent and next-day sessions work', () => {
  const save = send(roster(fresh(), ...ids), 'reserve-studio', option(ids[0]));
  assert.match(applyMogulAction(save, 'reserve-studio', option(ids[1]), at(1, 19)).reason, /already booked/);
  assert.match(applyMogulAction(save, 'reserve-studio', { ...option(null), purpose: 'score' }, at(1, 19)).reason, /already booked/);
  const next = send(send(save, 'reserve-studio', option(ids[1], 1, 21)), 'reserve-studio', option(ids[0], 2, 20));
  assert.equal(readMogul(next).agenda.length, 3);
  assert.equal(labelStudioConflict(next, { day: 1, hour: 22, hours: 1 }), null);
  const cancelled = send(save, 'cancel-booking', { id: readMogul(save).agenda[0].id });
  assert.equal(readMogul(send(cancelled, 'reserve-studio', option(ids[1]))).agenda.length, 2);
});

test('old Studio 808 sheet and label calendar reject overlaps both ways and over midnight', () => {
  const save = roster(fresh(), ids[0]);
  const legacy = bookStudioRoom(save, { optionId: 'studio-two-hours', day: 1, hour: 23.5 });
  assert.ok(legacy.ok, legacy.reason);
  const denied = applyMogulAction(legacy.save, 'reserve-studio', option(ids[0], 2, 0), at(1, 23));
  assert.match(denied.reason, /room booking/);
  const label = send(save, 'reserve-studio', option(ids[0], 2, 0), at(1, 23));
  assert.match(bookStudioRoom(label, { optionId: 'studio-two-hours', day: 1, hour: 23.5 }).reason, /label has reserved/);
});

test('only active Studio 808 console session can release, then chart and offline rotation update', () => {
  const save = send(roster(fresh(), ids[0]), 'reserve-studio', option(ids[0]));
  const id = readMogul(save).agenda[0].id;
  const input = { id };
  assert.match(applyMogulAction(save, 'master-session', input, at(1, 20)).reason, /Studio 808 console/);
  assert.match(applyMogulAction(save, 'master-session', input, at(1, 21, true)).reason, /not active/);
  const released = send(save, 'master-session', input, at(1, 20, true));
  assert.equal(mogulChart(released).leader.title, MOGUL_ARTISTS[0].title);
  assert.equal(mogulChart(released).rotation[0].id, ids[0]);
  assert.equal(released.profile.reputation - save.profile.reputation, 4);
  assert.equal(applyMogulAction(released, 'master-session', input, at(1, 20, true)).ok, false);
});

test('master an original locked-picture score with three cue choices; add it to charts once', () => {
  const save = send(fresh(), 'reserve-studio', { day: 1, hour: 20, purpose: 'score' });
  const id = readMogul(save).agenda[0].id;
  assert.equal(applyMogulAction(save, 'master-score', { id, cues: ['glass'] }, at(1, 20, true)).ok, false);
  assert.equal(applyMogulAction(save, 'master-score', { id, cues: ['glass', 'rail', '__proto__'] }, at(1, 20, true)).ok, false);
  const cues = ['rail', 'soft', 'glass'];
  const scored = send(save, 'master-score', { id, cues }, at(1, 20, true));
  assert.deepEqual(readMogul(scored).film.cues, cues);
  assert.equal(mogulChart(scored).leader.source, 'film');
  assert.equal(applyMogulAction(scored, 'master-score', { id, cues }, at(1, 20, true)).ok, false);
});

test('show reserves venue and artist, charges once, settles once even after Save and Continue', () => {
  const save = roster(fresh(12), ...ids);
  const show = { artistId: ids[0], venueId: 'the-crown', day: 2 };
  const booked = send(save, 'book-tour', show);
  const id = readMogul(booked).agenda[0].id;
  assert.equal(booked.profile.cash, save.profile.cash - 240);
  assert.equal(applyMogulAction(booked, 'book-tour', show, at(1, 19)).ok, false);
  assert.equal(applyMogulAction(booked, 'book-tour', { ...show, artistId: ids[1] }, at(1, 19)).ok, false);
  assert.equal(applyMogulAction(booked, 'book-tour', { ...show, venueId: 'neon-room' }, at(1, 19)).ok, false);
  assert.equal(applyMogulAction(booked, 'reserve-studio', option(ids[0], 2, 22), at(1, 19)).ok, false);
  assert.equal(applyMogulAction(booked, 'settle-tour', { id }, at(2, 22.99)).ok, false);
  const paid = send(booked, 'settle-tour', { id }, at(2, 23));
  assert.equal(paid.profile.cash, booked.profile.cash + 630);
  const m = new Map();
  const storage = { getItem: (key) => m.get(key), setItem: (key, value) => m.set(key, value) };
  assert.ok(writeSave(paid, storage).ok);
  const { save: loaded } = loadSave(paid.slot, storage);
  assert.equal(loaded.profile.cash, paid.profile.cash);
  assert.equal(readMogul(loaded).agenda[0].paid.id, id);
  assert.equal(applyMogulAction(loaded, 'settle-tour', { id }, at(3, 0)).ok, false);
});

test('unreleased tracks never chart; existing released careers get original radio cues, not imported audio', () => {
  const save = fresh(25);
  save.world.music = { tracks: [
    { id: 'first', title: 'Jordan’s first', status: 'released', percent: 90, release: { at: 1 } },
    { id: 'second', title: 'Unreleased track', status: 'unreleased', percent: 100, audio: 'untrusted.mp3' },
  ] };
  const view = mogulChart(save);
  assert.deepEqual(view.chart.map((row) => row.title), ['Jordan’s first']);
  assert.equal(view.rotation.length, 1);
  assert.equal(view.rotation[0].audio, undefined);
});
