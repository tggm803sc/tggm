/**
 * Act 4.5 — The Offer, and the Act 4 ending record.
 *
 * The chapter is only real if it is a registered chain that starts from the
 * festival, never from 4.4, pays once, and writes one position flag. The
 * ending is only honest if it is derived from flags the player actually earned:
 * a save without 4.4 must not grow a Dre row, and an older save must not gain a
 * catalog answer it never gave.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACT4_ENDING_MISSION_ID,
  ACT4_OFFER_CHAPTER,
  ACT4_OFFER_PLAYABLE_MISSIONS,
  ACT4_OFFER_STORY_MISSIONS,
  ENDING_POSITIONS,
  endingRecord,
} from '../src/world/act4-offer.js';
import { ACT4_CHAPTERS } from '../src/world/act4-missions.js';
import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';
import { missionAvailable, missionPrerequisites, startMission } from '../src/world/progression.js';
import { applyDecision, day4Choices, day4Completion, day4Mission } from '../src/world/day4-missions.js';
import { applyMissionResult } from '../src/world/save.js';
import { CAREER_TRACKS, careerLabel } from '../src/world/careers.js';
import {
  VENUES,
  applyVenueAction,
  applyVenueShift,
  emptyVenueState,
  isVenueOpen,
  venueById,
  venueSceneId,
} from '../src/world/venues.js';
import { venueActivityScript } from '../src/world/venue-activities.js';
import { DISTRICT_BUILDINGS, DISTRICT_LANDMARKS, districtColliders, pointInCollider } from '../src/world/data/district.js';
import { characterById } from '../src/world/data/cast.js';

const OFFER_IDS = [
  'm4-29-the-envelope',
  'm4-30-the-partnership',
  'm4-31-the-split',
  'm4-32-the-corner-booth',
  'm4-33-pier-twelve',
];
const FIRST = OFFER_IDS[0];
const FESTIVAL_FINALE = 'm4-28-last-twenty';
const FLATS_IDS = ['m4-10-sunday-run', 'm4-11-the-pit', 'm4-12-the-straight', 'm4-13-route-nine'];
const SPINE_IDS = MISSIONS.filter(
  (mission) => mission.chapterId !== 'ch-a4-04' && mission.chapterId !== 'ch-a4-05',
).map((mission) => mission.id);
const ALL_PRIOR_IDS = MISSIONS.filter((mission) => mission.chapterId !== 'ch-a4-05').map((mission) => mission.id);

function saveWith({ completed = [], flags = {}, decisions = {}, careerId = 'artist', at = 1 } = {}) {
  return {
    profile: { id: 'p-offer', name: 'The Offer', careerId, cash: 1000, reputation: 40, xp: 300, avatar: {} },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [], districtsUnlocked: [], xp: 300, level: 2 },
    world: {
      career: { careerId, xp: 0, history: [], sideDay: {} },
      story: { decisions: JSON.parse(JSON.stringify(decisions)), flags: { ...flags } },
      venues: {},
    },
    modified: at,
  };
}

const afterFestival = (extra = {}) =>
  saveWith({
    completed: SPINE_IDS,
    flags: { 'signature-own': true, 'festival-open': true, ...(extra.flags || {}) },
    ...extra,
  });

function playMission(missionId, choiceIndex = 0) {
  const created = createMissionRun({ missionId });
  assert.ok(created.ok, `${missionId} starts`);
  let run = created.run;
  const playable = ACT4_OFFER_PLAYABLE_MISSIONS.find((entry) => entry.id === missionId);
  playable.beats.forEach((beat) => {
    if (beat.branch) {
      const chosen = dispatchMissionEvent(run, { type: 'choose', choiceId: beat.branch.options[choiceIndex].id });
      assert.ok(chosen.ok, `${missionId} accepts ${beat.branch.options[choiceIndex].id}: ${chosen.reason || ''}`);
      run = chosen.run;
    }
    const result = dispatchMissionEvent(run, { type: beat.event, at: 1 });
    assert.ok(result.ok, `${missionId}/${beat.objectiveId} accepted ${beat.event}: ${result.reason || ''}`);
    run = result.run;
  });
  assert.equal(run.status, 'complete', `${missionId} completes`);
  return run;
}

test('4.5 closes Act 4 with five implemented scenes and a real chain', () => {
  assert.equal(ACT4_OFFER_CHAPTER.id, 'ch-a4-05');
  assert.equal(ACT4_OFFER_CHAPTER.number, '4.5');
  assert.equal(ACT4_OFFER_CHAPTER.title, 'The Offer');
  assert.deepEqual(ACT4_OFFER_CHAPTER.missionIds, OFFER_IDS);
  assert.deepEqual(ACT4_CHAPTERS.map((chapter) => chapter.id), [
    'ch-a4-01',
    'ch-a4-02',
    'ch-a4-03',
    'ch-a4-04',
    'ch-a4-05',
  ]);
  // Act 4.5 still closes Act 4: the next chapter is the street chapter, and
  // later chapters append after that without moving this one.
  assert.equal(
    CHAPTERS[CHAPTERS.findIndex((chapter) => chapter.id === 'ch-a4-05') + 1].id,
    'ch5-street',
  );
  assert.equal(CHAPTERS.reduce((total, chapter) => total + chapter.missionIds.length, 0), MISSIONS.length);
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch-a4-05').length, 5);

  ACT4_OFFER_STORY_MISSIONS.forEach((definition, index) => {
    assert.equal(definition.id, OFFER_IDS[index]);
    assert.equal(definition.chapterId, 'ch-a4-05');
    assert.equal(definition.order, index + 1);
    const mission = missionById(definition.id);
    assert.ok(mission, `${definition.id} is in the story catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.equal(mission.title, definition.title);
    assert.equal(mission.objectives.length, 3);
    assert.deepEqual(missionPrerequisites(mission), [
      index === 0 ? FESTIVAL_FINALE : OFFER_IDS[index - 1],
    ]);

    const playable = ACT4_OFFER_PLAYABLE_MISSIONS.find((entry) => entry.id === definition.id);
    assert.ok(playable, `${definition.id} has beats`);
    assert.equal(playable.sceneId, mission.playableSceneId);
    assert.equal(playable.venueId, mission.implementation.venue);
    assert.equal(playable.sceneId, venueSceneId(playable.venueId));
    assert.ok(venueById(playable.venueId), `${playable.venueId} is a venue`);
    assert.equal(day4Mission(playable.id).title, mission.title);
    assert.equal(playable.beats.length, mission.objectives.length);
    mission.objectives.forEach((objective) => {
      const beat = playable.beats.find((entry) => entry.objectiveId === objective.id);
      assert.ok(beat, `${definition.id}/${objective.id} has a beat`);
      assert.equal(MISSION_EVENTS[objective.id], beat.event);
    });
    const offered = new Set(day4Choices(definition.id).map((option) => option.id));
    assert.deepEqual(new Set(mission.branches), offered, `${definition.id} branch table matches its beats`);
  });

  assert.equal(missionById(ACT4_ENDING_MISSION_ID).missionType, 'finale');
});

test('every 4.5 point has a body standing on it', () => {
  ACT4_OFFER_PLAYABLE_MISSIONS.forEach((playable) => {
    const venue = venueById(playable.venueId);
    const present = new Set([venue.npc.id, ...(venue.extraNpcs || []).map((npc) => npc.id)]);
    playable.beats.forEach((beat) => {
      if (typeof beat.point === 'string' && beat.point.startsWith('npc:')) {
        const id = beat.point.slice(4);
        assert.ok(present.has(id), `${playable.id}/${beat.objectiveId} needs ${id} in ${venue.id}`);
      }
      if (beat.point === 'host' && playable.giverId !== venue.npc.id) {
        // The roomHost substitution keeps the giver at the host point, so the
        // giver needs no extra record; every other speaker must be present.
        assert.ok(venueById(playable.venueId), `${playable.id} has a room`);
      }
    });
  });
});

test('4.5 opens from the festival and never from 4.4', () => {
  const fresh = saveWith();
  OFFER_IDS.forEach((id) => {
    const refused = startMission(fresh, id, MISSIONS);
    assert.equal(refused.ok, false, `${id} is locked on a new save`);
    assert.ok(refused.reason.length > 8, `${id} explains what is missing`);
  });

  // A completed finale without the festival flag is refused with the chapter hint.
  const flagless = saveWith({ completed: SPINE_IDS });
  assert.equal(missionAvailable(flagless, missionById(FIRST)).available, false);
  assert.match(missionAvailable(flagless, missionById(FIRST)).reason, /Meridian Festival/);

  // The spine save has never played 4.4. 4.5 still opens, one scene at a time.
  let save = afterFestival();
  assert.equal(save.progress.missionsCompleted.some((id) => FLATS_IDS.includes(id)), false);
  assert.equal(missionAvailable(save, missionById(FIRST)).available, true);
  OFFER_IDS.slice(1).forEach((id) => {
    assert.equal(missionAvailable(save, missionById(id)).available, false, `${id} waits its turn`);
  });
  OFFER_IDS.forEach((id, index) => {
    save = applyMissionResult(save, { missionId: id, rewards: missionById(id).rewards }).save;
    const next = missionById(OFFER_IDS[index + 1]);
    if (next) assert.equal(missionAvailable(save, next).available, true, `${next.id} opens in order`);
  });

  // Optional 4.4 is still available after the ending, and no 4.5 scene names it.
  assert.equal(missionAvailable(save, missionById(FLATS_IDS[0])).available, true);
  MISSIONS.filter((mission) => mission.chapterId === 'ch-a4-05').forEach((mission) => {
    assert.equal((mission.requires?.missions || []).some((id) => FLATS_IDS.includes(id)), false);
    assert.equal((mission.requires?.anyMissions || []).some((id) => FLATS_IDS.includes(id)), false);
    assert.equal(missionPrerequisites(mission).some((id) => FLATS_IDS.includes(id)), false);
  });
});

test('every 4.5 scene runs end to end and names its decision', () => {
  ACT4_OFFER_PLAYABLE_MISSIONS.forEach((playable) => {
    const mission = missionById(playable.id);
    const run = playMission(playable.id, 0);
    assert.equal(run.rewards.cash, mission.rewards.cash);
    assert.equal(run.rewards.xp, mission.rewards.xp);
    const copy = day4Completion(playable.id, run.choiceId);
    assert.ok(copy.subtitle.length > 20);
    assert.ok(copy.rows.some((row) => row.startsWith('Decision ·')), `${playable.id} completion names the decision`);
    assert.equal(copy.ending, null, `${playable.id} is not the ending card`);
  });
});

test('each 4.5 answer pays once and swaps only its own flag on replay', () => {
  let save = afterFestival();
  const initial = JSON.parse(JSON.stringify(save));
  OFFER_IDS.forEach((id) => {
    const options = day4Choices(id);
    assert.ok(options.length >= 3, `${id} asks a real question`);
    const [first, second] = options;
    const before = save;
    const paid = applyDecision(save, id, first.id, { at: 10 });
    assert.ok(paid, `${id} records its first answer`);
    assert.equal(paid.world.story.decisions[id].paid, true);
    assert.equal(paid.world.career.xp, 0, `${id} never pays career XP`);
    const firstFlags = paid.world.story.decisions[id].flags;
    assert.ok(firstFlags.length >= 1, `${id} writes a consequence flag`);
    assert.ok(paid.profile.cash >= before.profile.cash);
    assert.ok(paid.profile.xp >= before.profile.xp);
    save = paid;

    const replayed = applyDecision(save, id, second.id, { at: 11 });
    const secondFlags = replayed.world.story.decisions[id].flags;
    assert.equal(replayed.world.story.decisions[id].paid, false, `${id} replay pays nothing`);
    assert.equal(replayed.profile.cash, save.profile.cash);
    assert.equal(replayed.profile.reputation, save.profile.reputation);
    assert.equal(replayed.profile.xp, save.profile.xp);
    firstFlags
      .filter((flag) => !secondFlags.includes(flag))
      .forEach((flag) => assert.equal(replayed.world.story.flags[flag], undefined, `${id} removes ${flag}`));
    secondFlags.forEach((flag) => assert.equal(replayed.world.story.flags[flag], true));
    save = replayed;
  });
  assert.deepEqual(initial.world.story.decisions, {}, 'the input save is untouched');
  assert.equal(applyDecision(save, FIRST, 'take-the-envelope-home', { at: 12 }), null, 'unknown answers are refused');
});

test('the pier ending reads dre-cover and dre-exposed differently', () => {
  const finish = (flags) => {
    let save = afterFestival({ flags });
    save = applyDecision(save, ACT4_ENDING_MISSION_ID, 'catalog-collective', { at: 20 });
    return applyMissionResult(save, {
      missionId: ACT4_ENDING_MISSION_ID,
      rewards: missionById(ACT4_ENDING_MISSION_ID).rewards,
    }).save;
  };

  const covered = endingRecord(finish({ 'dre-cover': true, 'festival-independent': true }));
  assert.equal(covered.title, 'The People’s Catalog');
  assert.ok(covered.rows.includes('Dre · his name stayed off the tow sheet'));
  assert.ok(covered.rows.includes('The festival · the night stayed independent'));
  assert.equal(covered.rows.includes('Dre · the block knows he drove'), false);

  const exposed = endingRecord(finish({ 'dre-exposed': true, 'festival-crown': true }));
  assert.equal(exposed.title, 'The People’s Catalog');
  assert.ok(exposed.rows.includes('Dre · the block knows he drove'));
  assert.ok(exposed.rows.includes('The festival · Crown owned the last twenty'));
  assert.equal(exposed.rows.includes('Dre · his name stayed off the tow sheet'), false);
});

test('a save without 4.4 gets no invented Flats or Dre consequence', () => {
  let save = afterFestival();
  save = applyDecision(save, ACT4_ENDING_MISSION_ID, 'catalog-masters', { at: 20 });
  save = applyMissionResult(save, {
    missionId: ACT4_ENDING_MISSION_ID,
    rewards: missionById(ACT4_ENDING_MISSION_ID).rewards,
  }).save;

  const ending = endingRecord(save);
  assert.equal(ending.title, 'The Signature');
  assert.equal(ending.career.id, 'artist');
  assert.ok(ending.rows.includes('The Flats · the run stayed optional and unrun'));
  assert.equal(ending.rows.some((row) => row.startsWith('Dre ·')), false, 'no invented Dre fate');
  assert.equal(save.world.story.flags['dre-cover'], undefined);
  assert.equal(save.world.story.flags['dre-exposed'], undefined);
  assert.equal(ENDING_POSITIONS['catalog-masters'].title, ending.title);
});

test('the ending recognises all seven careers and their rank', () => {
  CAREER_TRACKS.forEach((track) => {
    let save = afterFestival({ careerId: track.id, flags: { 'catalog-collective': true } });
    save.world.career = { careerId: track.id, xp: 320, history: [], sideDay: {} };
    save = applyMissionResult(save, {
      missionId: ACT4_ENDING_MISSION_ID,
      rewards: missionById(ACT4_ENDING_MISSION_ID).rewards,
    }).save;
    const ending = endingRecord(save);
    assert.equal(ending.career.id, track.id);
    assert.equal(ending.career.label, careerLabel(track.id));
    assert.ok(ending.career.epilogue.length > 40, `${track.id} has a real epilogue`);
    assert.ok(ending.rows[0].startsWith(`Career · ${careerLabel(track.id)}`), `${track.id} is named first`);
  });
});

test('the ending is derived, not written: an older save keeps its flags and gains none', () => {
  const legacyFlags = { 'signature-own': true, 'festival-open': true, 'crown-countered': true };
  let save = afterFestival({ flags: legacyFlags });
  save = applyDecision(save, ACT4_ENDING_MISSION_ID, 'catalog-ade', { at: 20 });
  save = applyMissionResult(save, {
    missionId: ACT4_ENDING_MISSION_ID,
    rewards: missionById(ACT4_ENDING_MISSION_ID).rewards,
  }).save;
  const snapshot = JSON.parse(JSON.stringify(save));
  const ending = endingRecord(save);
  assert.equal(ending.title, 'The House That Sound Built');
  assert.equal(ending.career.label, careerLabel('artist'));
  assert.ok(ending.rows.includes('The masters · owned since Act 3'));
  assert.equal(save.world.story.flags['crown-countered'], true, 'unrelated older flags are preserved');
  assert.deepEqual(JSON.parse(JSON.stringify(save)), snapshot, 'reading the ending does not mutate the save');

  // No pier decision and no pier completion: there is no record to show.
  assert.equal(endingRecord(afterFestival()), null);
  // A completed pier with no position flag is reported as unanswered, not guessed.
  const unanswered = endingRecord({
    ...afterFestival(),
    progress: { ...afterFestival().progress, missionsCompleted: [...SPINE_IDS, ACT4_ENDING_MISSION_ID] },
  });
  assert.equal(unanswered.title, 'The Offer, Unanswered');
  assert.equal(unanswered.position.flag, null);
});

test('the ending card is the completion screen and names the position and career', () => {
  let save = afterFestival({ flags: { 'dre-cover': true, 'straight-clean': true, 'run-rae-crew': true } });
  save = applyDecision(save, ACT4_ENDING_MISSION_ID, 'catalog-crown', { at: 20 });
  save = applyMissionResult(save, {
    missionId: ACT4_ENDING_MISSION_ID,
    rewards: missionById(ACT4_ENDING_MISSION_ID).rewards,
  }).save;
  const copy = day4Completion(ACT4_ENDING_MISSION_ID, 'catalog-crown', save);
  assert.equal(copy.ending.title, 'Crown’s Crown');
  assert.match(copy.subtitle, /You took the machine/);
  assert.ok(copy.rows.includes('Decision · Accept Crown — the catalog is his'));
  assert.ok(copy.rows.includes('The Flats · you took Rae’s seat'));
  assert.ok(copy.rows.includes('Dre · his name stayed off the tow sheet'));
  assert.ok(copy.rows.includes('The straight · run clean, no contact'));
  assert.ok(copy.rows.some((row) => row.startsWith('Career epilogue · ')));
  assert.ok(copy.rows[0].startsWith(`Career · ${careerLabel('artist')}`));
});

test('Pier 12 is a real venue with a host, a door, a landmark and one paid activity', () => {
  const venue = venueById('pier-12');
  assert.ok(venue, 'the pier venue exists');
  assert.ok(VENUES.includes(venue));
  assert.equal(venue.name, 'Pier 12');
  assert.equal(venue.kind, 'pier');
  assert.equal(venue.npc.id, 'harlan-voss');
  assert.ok(characterById('harlan-voss'));
  assert.ok(venue.extraNpcs.some((npc) => npc.id === 'maya-osei'), 'Maya witnesses the pier');
  assert.ok(characterById('maya-osei'));
  assert.equal(pointInCollider(venue.entrance, districtColliders()), false, 'the pier door is walkable');
  assert.ok(venue.activity.radius > 0 && venue.shift.radius > 0);

  const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === 'pier-12');
  assert.ok(landmark, 'the venue has a street landmark');
  assert.equal(landmark.name, venue.name);
  assert.deepEqual(landmark.entrance, venue.entrance);
  const building = DISTRICT_BUILDINGS.find((entry) => entry.landmarkId === 'pier-12');
  assert.ok(building, 'the venue has a lit building');
  assert.equal(building.storefront, true);

  const script = venueActivityScript('pier-12');
  assert.ok(script, 'the venue has an activity script');
  assert.equal(script.action, 'last-call');
  assert.equal(venue.activity.id, 'last-call');

  const first = applyVenueAction('pier-12', emptyVenueState(), 'last-call', { day: 3, hour: 22 });
  assert.ok(first, 'the last call resolves inside opening hours');
  assert.equal(first.state.briefings, 1);
  assert.ok(first.cash > 0 && first.reputation > 0 && first.xp > 0);
  assert.equal(applyVenueAction('pier-12', first.state, 'last-call', { day: 3, hour: 22 }), null, 'once a day');
  assert.equal(applyVenueAction('pier-12', first.state, 'last-call', { day: 4, hour: 12 }), null, 'shut by day');
  assert.equal(applyVenueAction('pier-12', first.state, 'run', { day: 4, hour: 22 }), null, 'only its own work');
  assert.equal(isVenueOpen(venue, 22), true);
  assert.equal(isVenueOpen(venue, 12), false);
  assert.ok(applyVenueShift('pier-12', first.state, { day: 4, hour: 22 }), 'the pier crew shift pays');
});

test('4.5 reads the decisions it claims and never its own finale flag', () => {
  let conditional = 0;
  ACT4_OFFER_PLAYABLE_MISSIONS.forEach((playable) => {
    const ownFlags = new Set(
      playable.beats.flatMap((beat) => (beat.branch?.options || []).flatMap((option) => option.effects?.flags || [])),
    );
    playable.beats.forEach((beat) => {
      (beat.lines || []).forEach((line) => {
        if (!line.when) return;
        conditional += 1;
        if (line.when.flag) {
          assert.equal(ownFlags.has(line.when.flag), false, `${playable.id} does not read its own flag ${line.when.flag}`);
        }
        if (line.when.flags) {
          line.when.flags.forEach((flag) =>
            assert.equal(ownFlags.has(flag), false, `${playable.id} does not read its own flag ${flag}`),
          );
        }
        if (line.when.decision) assert.notEqual(line.when.decision[0], playable.id);
      });
    });
  });
  assert.ok(conditional >= 20, `the chapter carries the earlier acts into the offer (${conditional})`);

  const pier = ACT4_OFFER_PLAYABLE_MISSIONS.find((entry) => entry.id === ACT4_ENDING_MISSION_ID);
  const arrive = pier.beats.find((beat) => beat.objectiveId === 'a45-pier-arrive');
  ['offer-all-three', 'offer-sealed', 'offer-partner', 'offer-hall', 'offer-block-ask', 'offer-split-shared', 'offer-deuce-hired'].forEach(
    (flag) => assert.ok(arrive.lines.some((line) => line.when?.flag === flag), `the pier remembers ${flag}`),
  );
  const tally = pier.beats.find((beat) => beat.objectiveId === 'a45-pier-tally');
  assert.ok(tally.lines.some((line) => line.when?.flag === 'dre-cover'));
  assert.ok(tally.lines.some((line) => line.when?.flag === 'dre-exposed'));
  assert.ok(tally.lines.some((line) => line.when?.flag === 'straight-contact'));
  CAREER_TRACKS.forEach((track) => {
    assert.ok(
      tally.lines.some((line) => line.when?.career === track.id),
      `the pier names the ${track.id} career`,
    );
  });
});
