/**
 * TGG World — THE CROWN live set.
 *
 * What these pin: only released masters can go on the setlist; the set is laid
 * over the room's sixteen seconds with one drop per song; timing, the masters'
 * own quality and the audience they already reached decide the score; crowd
 * momentum follows the room; a settled night is written once with a record that
 * reloads; a strong set earns a guaranteed return and a weak one cools the door.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CROWN_CAPACITY,
  CROWN_COLD_ROOM,
  CROWN_GUARANTEE,
  CROWN_RETURN_OFFER,
  CROWN_SETLIST_MAX,
  applyCrownShow,
  crownCueAt,
  crownPerformanceTimeline,
  crownSetlistCheck,
  crownSetlistOptions,
  crownShowDoors,
  crownShowPlan,
} from '../src/world/crown-show.js';

function master(id, title, percent, audience) {
  return {
    id,
    sessionId: `studio-808:${id}`,
    title,
    beatId: 'boom-bap',
    mixId: 'ride',
    beatLabel: 'Boom bap · 92',
    mixLabel: 'Ride the fader',
    grade: percent >= 78 ? 'A' : 'D',
    gradeLabel: percent >= 78 ? 'Mastered' : 'Salvage',
    percent,
    quality: percent >= 78 ? 3 : 1,
    recordedDay: 3,
    master: 'player',
    status: 'released',
    release: { channel: 'northside', day: 3, hour: 22, rate: 45, ownership: 'label', eligibleFrom: 4 },
    revenue: { gross: 0, paid: 0, days: 0 },
    audience,
    promo: null,
    history: [],
  };
}

const unreleased = { ...master('master-003', 'Loading Bay', 100, 0), status: 'unreleased', release: null };

function crownSave(overrides = {}) {
  return {
    profile: { id: 'crown-set-test', name: 'Ade', cash: 900, reputation: 20, xp: 0, ...(overrides.profile || {}) },
    progress: { level: 1, xp: 0 },
    world: {
      day: 4,
      hour: 22,
      career: { careerId: 'artist', xp: 200, gigs: 0, history: [] },
      story: { flags: { 'crown-signed': true, ...(overrides.flags || {}) } },
      venues: {},
      music: {
        tracks: [master('master-001', 'Open Late', 100, 319), master('master-002', 'After Hours', 21, 0), unreleased],
        count: 3,
        ledger: [],
        history: [],
      },
      ...(overrides.world || {}),
    },
  };
}

function showFor(save, trackIds, { accuracy = 0.9, energy = 82, doors = 'open', day = 4 } = {}) {
  const plan = crownShowPlan(save, { day, hour: 22 });
  const picked = crownSetlistCheck(save, trackIds);
  assert.equal(picked.ok, true, picked.reason);
  const timeline = crownPerformanceTimeline(picked.tracks);
  return {
    plan,
    picked,
    timeline,
    show: {
      doors: crownShowDoors(plan, doors),
      songs: timeline.songs,
      energy,
      accuracy,
      cues: Math.round(timeline.songs.length * accuracy),
    },
  };
}

test('only released masters can make the setlist, and three is the ceiling', () => {
  const save = crownSave();
  const options = crownSetlistOptions(save);
  assert.deepEqual(options.map((track) => track.id), ['master-001', 'master-002']);
  assert.equal(options[0].audience, 319, 'release reach is carried into the set');

  assert.equal(crownSetlistCheck(save, ['master-003']).ok, false, 'unreleased stays in the folder');
  assert.equal(crownSetlistCheck(save, ['master-009']).ok, false, 'unknown ids are rejected');
  assert.equal(crownSetlistCheck(save, []).ok, false);
  assert.equal(crownSetlistCheck(save, ['a', 'b', 'c', 'd']).ok, false, 'four songs is over the limit');
  assert.equal(crownSetlistCheck(save, ['master-001', 'master-002']).ok, true);
  assert.equal(CROWN_SETLIST_MAX, 3);
});

test('the set is laid over sixteen seconds with one hittable drop per song', () => {
  const { timeline } = showFor(crownSave(), ['master-001', 'master-002']);
  assert.equal(timeline.songs.length, 2);
  assert.equal(timeline.seconds, 16);
  assert.ok(timeline.songs[0].end <= timeline.songs[1].start);
  for (const song of timeline.songs) {
    const hit = crownCueAt(timeline.songs, song.cue);
    assert.equal(hit?.songIndex, song.index, `song ${song.index} has its own cue`);
    assert.ok(hit.accuracy > 0.99, 'a centered drop is a clean hit');
    assert.equal(crownCueAt(timeline.songs, song.cue + song.window + 0.05), null, 'the window closes');
  }
  assert.equal(crownCueAt(timeline.songs, 0.1), null, 'there is no auto-pass cue');
});

test('timing, master quality and existing audience all move the Crown score', () => {
  const strong = showFor(crownSave(), ['master-001'], { accuracy: 0.95, energy: 78 });
  const weak = showFor(crownSave(), ['master-002'], { accuracy: 0.3, energy: 40 });
  const strongSettled = applyCrownShow(crownSave(), { plan: strong.plan, show: strong.show, encore: true, at: 1000 });
  const weakSettled = applyCrownShow(crownSave({ world: { day: 5 } }), {
    plan: { ...weak.plan, day: 5 },
    show: weak.show,
    at: 1100,
  });
  assert.ok(strongSettled && weakSettled);
  assert.ok(
    strongSettled.result.quality >= weakSettled.result.quality + 30,
    `${strongSettled.result.quality} vs ${weakSettled.result.quality}`,
  );
  assert.ok(strongSettled.result.following > weakSettled.result.following);
  assert.equal(strongSettled.result.crowd.rating, 'electric');
  assert.equal(weakSettled.result.crowd.rating, 'polite');
  assert.equal(weakSettled.result.headliner, false, 'a missed set does not mint a headliner');

  // The same set played badly is not the same night as the same set played well.
  const sloppy = showFor(crownSave(), ['master-001'], { accuracy: 0.1, energy: 55 });
  const sloppySettled = applyCrownShow(crownSave(), { plan: sloppy.plan, show: sloppy.show, at: 1200 });
  assert.ok(sloppySettled.result.quality < strongSettled.result.quality - 15);
});

test('a settled night is one performance record, written once, with its setlist', () => {
  const first = showFor(crownSave(), ['master-001', 'master-002']);
  const settled = applyCrownShow(crownSave(), { plan: first.plan, show: first.show, encore: false, at: 2000 });
  assert.ok(settled);
  const record = settled.save.world.performances.records.at(-1);
  assert.equal(record.id, 'crown-show-4');
  assert.equal(record.venueId, 'the-crown');
  assert.equal(record.day, 4);
  assert.deepEqual(record.setlist.map((song) => song.title), ['Open Late', 'After Hours']);
  assert.equal(record.score, settled.result.quality);
  assert.equal(record.earnings, settled.result.cash);
  assert.equal(record.followers, settled.result.following);
  assert.equal(record.crowd.rating, settled.result.crowd.rating);
  assert.ok(record.reputation > 0 && record.xp > 0);

  // Reloading the same night cannot pay twice or append a second record.
  assert.equal(applyCrownShow(settled.save, { plan: first.plan, show: first.show, at: 2001 }), null);
  assert.equal(settled.save.world.performances.records.length, 1);
  const reloaded = JSON.parse(JSON.stringify(settled.save));
  assert.equal(reloaded.world.performances.records[0].id, 'crown-show-4');
  assert.equal(readVenue(settled.save).lastShow.id, 'crown-show-4');
});

test('a strong set earns a guaranteed return; a weak one cools the room until fixed', () => {
  const strong = showFor(crownSave(), ['master-001'], { accuracy: 0.9, energy: 80 });
  const settled = applyCrownShow(crownSave(), { plan: strong.plan, show: strong.show, encore: true, at: 3000 });
  assert.equal(settled.result.followUp, true);
  assert.equal(settled.save.world.story.flags[CROWN_RETURN_OFFER], true);
  const returnPlan = crownShowPlan(settled.save, { day: 5, hour: 22 });
  assert.equal(returnPlan.followUp, true);
  assert.equal(returnPlan.guarantee, CROWN_GUARANTEE);

  // A solid but not spectacular return show collects the guarantee and does not
  // mint a fresh invitation; only another set of 70+ does.
  const back = showFor(settled.save, ['master-001'], { accuracy: 0.6, energy: 50, day: 5 });
  const paid = applyCrownShow(settled.save, { plan: back.plan, show: back.show, at: 3100 });
  assert.equal(paid.result.guarantee, CROWN_GUARANTEE);
  assert.ok(paid.result.cash > CROWN_GUARANTEE);
  assert.ok(paid.result.quality >= 55 && paid.result.quality < 70);
  assert.equal(paid.save.world.story.flags[CROWN_RETURN_OFFER], undefined, 'the standing offer is spent');
  assert.equal(paid.result.followUp, false);

  const weak = showFor(crownSave({ world: { day: 6 } }), ['master-002'], { accuracy: 0.2, energy: 38, day: 6 });
  const cold = applyCrownShow(crownSave({ world: { day: 6 } }), { plan: weak.plan, show: weak.show, at: 3200 });
  assert.ok(cold.result.quality < 42);
  assert.equal(cold.save.world.story.flags[CROWN_COLD_ROOM], true);
  const coldPlan = crownShowPlan(cold.save, { day: 7, hour: 22 });
  const warmSave = {
    ...cold.save,
    world: {
      ...cold.save.world,
      story: { ...cold.save.world.story, flags: { ...cold.save.world.story.flags, [CROWN_COLD_ROOM]: false } },
    },
  };
  const warmPlan = crownShowPlan(warmSave, { day: 7, hour: 22 });
  assert.ok(coldPlan.demand < warmPlan.demand || coldPlan.demand === CROWN_CAPACITY);
  assert.ok(crownShowDoors(coldPlan, 'open').sold < crownShowDoors(warmPlan, 'open').sold, 'the same save draws a lighter door after a polite room');
  assert.ok(coldPlan.demand >= 280);
  assert.equal(coldPlan.coldRoom, true);
});

function readVenue(save) {
  const state = save.world?.venues?.['the-crown'] || {};
  return { lastShow: state.lastShow, shows: state.shows };
}
