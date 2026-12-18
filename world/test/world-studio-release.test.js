/**
 * TGG World — a bounced console session becoming a real release.
 *
 * What these pin: the bounce enters the same portfolio as every other master,
 * carrying a title, a genre and a royalty path; nothing is paid at release time,
 * so a replayed bounce cannot mint cash; a recorded bounce earns more than a
 * beat-only one; the genre changes the nightly gross; the same take cannot be
 * released twice; and Northside is a path only when a deal exists.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CONSOLE_GENRES,
  dailyGross,
  genreById,
  publishConsoleMaster,
  readMusic,
  recordBoard,
  settleReleaseDay,
} from '../src/world/releases.js';
import { labelPrompt, signLabelDeal, unlockLabelOffer } from '../src/world/label-deal.js';
import { createCareerSave } from '../src/world/save.js';
import { scoreTake } from '../src/world/studio-recording.js';

const cleanTake = scoreTake({
  beatId: 'boom-bap',
  mixId: 'low-end',
  hits: Array.from({ length: 12 }, () => ({ delta: 3 })),
});

function baseSave() {
  const save = createCareerSave({
    profile: {
      id: 'studio-release-test',
      name: 'Ade Goode',
      careerId: 'artist',
      careerLabel: 'Artist',
      districtId: 'studio-row',
      cash: 1200,
      reputation: 10,
      xp: 400,
      energy: 90,
      skills: { performance: 3, writing: 2, production: 1, business: 1 },
    },
  }).save;
  return { ...save, world: { ...save.world, day: 4, hour: 23 } };
}

function signedSave() {
  let save = baseSave();
  save = { ...save, world: { ...save.world, career: { ...save.world.career, cash: 1200 } } };
  const opened = unlockLabelOffer(save, { take: cleanTake, day: 4, hour: 23, at: 1000 });
  assert.equal(opened.ok, true, opened.reason);
  const signed = signLabelDeal(opened.save, { at: 2000 });
  assert.equal(signed.ok, true, signed.reason);
  return signed.save;
}

function bounce(save, overrides = {}) {
  return publishConsoleMaster(save, {
    title: '  Neon Room   Bounce ',
    genre: 'neon-soul',
    channel: 'independent',
    signature: 'sig-a',
    day: 4,
    hour: 23,
    at: 5000,
    ...overrides,
  });
}

test('a bounce becomes one released master with a title, a genre and a rate', () => {
  const result = bounce(baseSave());
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.track.title, 'Neon Room Bounce');
  assert.equal(result.track.status, 'released');
  assert.equal(result.track.genre.id, 'neon-soul');
  assert.equal(result.track.genre.label, 'Neon soul');
  assert.equal(result.track.master, 'player');
  assert.equal(result.track.release.rate, 100);
  assert.equal(result.track.release.channel, 'independent');
  assert.equal(result.track.release.eligibleFrom, 5);
  assert.equal(result.track.quality, 2);

  const music = readMusic(result.save);
  assert.equal(music.tracks.length, 1);
  assert.equal(music.tracks[0].sessionId, 'console-sig-a');
  assert.equal(music.count, 1);
});

test('releasing pays nothing by itself, and the record earns from the next night', () => {
  const save = baseSave();
  const released = bounce(save);
  assert.equal(released.save.profile.cash, save.profile.cash, 'a release is not a payout');
  assert.equal(released.save.profile.xp, save.profile.xp);

  const sameNight = settleReleaseDay(released.save, { day: 4, at: 6000 });
  assert.equal(sameNight.paid, 0, 'a record released tonight does not earn tonight');

  const nextNight = settleReleaseDay(released.save, { day: 5, at: 7000 });
  assert.ok(nextNight.paid > 0, `expected a royalty, got ${nextNight.paid}`);
  assert.equal(nextNight.save.profile.cash, released.save.profile.cash + nextNight.paid);

  const replay = settleReleaseDay(nextNight.save, { day: 5, at: 8000 });
  assert.equal(replay.paid, 0, 'the same night cannot pay twice');
});

test('the same take cannot be released twice', () => {
  const first = bounce(baseSave());
  const again = bounce(first.save);
  assert.equal(again.ok, false);
  assert.equal(again.duplicate, true);
  assert.match(again.reason, /already out/);
});

test('the genre moves the nightly gross', () => {
  const shipped = bounce(baseSave(), { genre: 'midtown-rap' }).track;
  const small = bounce(baseSave(), { genre: 'warehouse' }).track;
  const rap = dailyGross(shipped, { day: 6 });
  const warehouse = dailyGross(small, { day: 6 });
  assert.ok(rap > warehouse, `midtown rap ${rap} should out-earn warehouse ${warehouse}`);
  // The multiplier is bounded: no genre doubles a record by itself.
  const ratio = rap / warehouse;
  assert.ok(ratio > 1 && ratio < 1.5, `unexpected genre spread: ${ratio}`);
  assert.ok(CONSOLE_GENRES.every((genre) => genre.reach >= 0.9 && genre.reach <= 1.15));
  assert.equal(genreById('nope'), null);
  assert.equal(genreById('warehouse').label, 'Warehouse');
});

test('an unknown genre falls back instead of refusing the release', () => {
  const result = bounce(baseSave(), { genre: 'polka' });
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.track.genre.id, CONSOLE_GENRES[0].id);
});

test('Northside is a path only with a deal, and then at the deal rate', () => {
  const unsigned = bounce(baseSave(), { channel: 'northside' });
  assert.equal(unsigned.ok, false);
  assert.match(unsigned.reason, /signed deal/);

  const signed = signedSave();
  const issued = bounce(signed, { channel: 'northside' });
  assert.equal(issued.ok, true, issued.reason);
  assert.equal(issued.track.master, 'northside');
  assert.ok(issued.rate > 0 && issued.rate < 100, `deal rate was ${issued.rate}`);
  assert.equal(issued.track.release.rate, issued.rate);
  assert.match(issued.line, /Northside at \d+%/);
  assert.equal(labelPrompt(signed, { masters: 1 }).action, 'release');
});

test('the records board carries the genre and the settled royalty', () => {
  const released = bounce(baseSave());
  const settled = settleReleaseDay(released.save, { day: 5, at: 7000 });
  const board = recordBoard(settled.save);
  assert.equal(board.totals.masters, 1);
  assert.equal(board.totals.released, 1);
  const entry = board.tracks[0];
  assert.equal(entry.genre, 'Neon soul');
  assert.equal(entry.statusLabel, 'Released · independent');
  assert.ok(entry.gross > 0);
  assert.match(entry.royaltyLabel, /settled over 1 night/);
});

test('a missing signature still releases, under the next title in the folder', () => {
  const result = publishConsoleMaster(baseSave(), { genre: 'slow-rnb', day: 4 });
  assert.equal(result.ok, true, result.reason);
  assert.ok(result.track.title.length > 0);
  assert.equal(readMusic(result.save).tracks[0].sessionId, 'console-untitled');
});
