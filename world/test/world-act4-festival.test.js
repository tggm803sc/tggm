/**
 * Act 4.3 — festival site, seven career rooms and the shared finale.
 *
 * These tests pin the parts the browser cannot prove by itself:
 * - the site is a real venue and district landmark;
 * - 4.1 must be finished before the festival opens;
 * - each career chapter accepts only its own career;
 * - festival and career flags are written once and switch cleanly on replay;
 * - any one career chapter opens the shared finale;
 * - every career decision pays career XP through the existing career block.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACT4_CAREER_CHAPTERS,
  ACT4_CAREER_MISSION_IDS,
  ACT4_CAREER_XP_GATE,
  ACT4_FESTIVAL_CHAPTERS,
  ACT4_FESTIVAL_PLAYABLE_MISSIONS,
  ACT4_FESTIVAL_STORY_MISSIONS,
} from '../src/world/act4-festival.js';
import { ACT4_STORY_MISSIONS } from '../src/world/act4-missions.js';
import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { applyDecision, day4Mission } from '../src/world/day4-missions.js';
import { applyMissionResult } from '../src/world/save.js';
import { launchMissionId } from '../src/world/launch.js';
import { createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';
import { missionAvailable, startMission } from '../src/world/progression.js';
import { VENUES, applyVenueAction, emptyVenueState, venueById } from '../src/world/venues.js';
import { DISTRICT_BUILDINGS, DISTRICT_LANDMARKS } from '../src/world/data/district.js';

const FESTIVAL = 'm4-04-meridian-festival';
const FINALE = 'm4-28-last-twenty';

function saveWith({ completed = [], flags = {}, careerId = 'artist', decisions = {}, careerXp = 0 } = {}) {
  return {
    profile: { id: 'p-festival', name: 'Festival', careerId, cash: 1000, reputation: 50, xp: 400, avatar: {} },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [], districtsUnlocked: [], xp: 400, level: 2 },
    world: {
      career: { careerId, xp: careerXp, history: [] },
      story: { decisions: { ...decisions }, flags: { ...flags } },
      venues: {},
    },
  };
}

const opened = (careerId = 'artist', extra = {}) =>
  saveWith({
    careerId,
    careerXp: ACT4_CAREER_XP_GATE,
    completed: ['m4-02-the-second-page', 'm4-09-the-block', FESTIVAL],
    flags: { 'signature-own': true, 'festival-open': true },
    ...extra,
  });

test('the festival chapter registers one site, seven career rooms and a shared finale', () => {
  assert.equal(ACT4_FESTIVAL_CHAPTERS.length, 1);
  const chapter = CHAPTERS.find((entry) => entry.id === 'ch-a4-03');
  assert.ok(chapter);
  assert.equal(chapter.number, '4.3');
  assert.equal(chapter.missionIds.length, 9);
  assert.equal(chapter.missionIds[0], FESTIVAL);
  assert.equal(chapter.missionIds.at(-1), FINALE);
  assert.equal(CHAPTERS.reduce((total, entry) => total + entry.missionIds.length, 0), MISSIONS.length);

  assert.equal(ACT4_CAREER_CHAPTERS.length, 7);
  assert.deepEqual(
    ACT4_CAREER_CHAPTERS.map((entry) => entry.careerId).sort(),
    ['actor', 'artist', 'creator', 'dj', 'entrepreneur', 'producer', 'promoter'],
  );
  ACT4_CAREER_CHAPTERS.forEach((career) => {
    assert.equal(career.flags.length, 3, `${career.id} has three documented outcomes`);
    assert.equal(new Set(career.flags).size, 3);
    assert.ok(ACT4_CAREER_MISSION_IDS.includes(career.missionId));
    const mission = missionById(career.missionId);
    assert.ok(mission, `${career.missionId} is in the story catalogue`);
    assert.equal(mission.requires.careerId, career.careerId);
    assert.equal(mission.status, 'implemented');
    const playable = day4Mission(career.missionId);
    assert.ok(playable, `${career.missionId} has beats`);
    const offered = playable.beats.flatMap((beat) => (beat.branch?.options || []).map((option) => option.id));
    assert.equal(offered.length, 3, `${career.id} has three playable answers`);
  });
});

test('the site is a real venue, district landmark and one-shot activity', () => {
  const venue = venueById('meridian-festival');
  assert.ok(venue);
  assert.equal(venue.kind, 'festival');
  assert.ok(venue.activity?.prompt);
  assert.ok(venue.shift?.pay > 0);
  assert.ok(VENUES.some((entry) => entry.id === 'meridian-festival'));
  assert.ok(DISTRICT_LANDMARKS.some((entry) => entry.id === 'meridian-festival'));
  assert.ok(DISTRICT_BUILDINGS.some((entry) => entry.landmarkId === 'meridian-festival' && entry.storefront));

  const first = applyVenueAction('meridian-festival', emptyVenueState(), 'perform', { day: 3, hour: 20 });
  assert.ok(first);
  assert.equal(first.state.sets, 1);
  assert.ok(first.cash > 0 && first.reputation > 0 && first.xp > 0);
  assert.equal(applyVenueAction('meridian-festival', first.state, 'perform', { day: 3, hour: 20 }), null);
});

test('the festival state machine carries its completion flag into the payout', () => {
  const playable = ACT4_FESTIVAL_PLAYABLE_MISSIONS.find((entry) => entry.id === FESTIVAL);
  let run = createMissionRun({ missionId: FESTIVAL }).run;
  playable.beats.forEach((beat) => {
    if (beat.branch) {
      run = dispatchMissionEvent(run, { type: 'choose', choiceId: beat.branch.options[0].id }).run;
    }
    run = dispatchMissionEvent(run, { type: beat.event }).run;
  });
  assert.equal(run.status, 'complete');
  assert.ok(run.rewards.flags.includes('festival-open'));
});

test('the festival and career gates refuse a start without touching the save', () => {
  const fresh = saveWith();
  const before = JSON.parse(JSON.stringify(fresh));
  const festivalRefused = startMission(fresh, FESTIVAL, MISSIONS);
  assert.equal(festivalRefused.ok, false);
  assert.match(festivalRefused.reason, /The Block/);
  assert.deepEqual(fresh, before);

  const artist = opened('artist');
  const beforeCareer = JSON.parse(JSON.stringify(artist));
  const careerRefused = startMission(artist, 'm4-22-producer-room', MISSIONS);
  assert.equal(careerRefused.ok, false);
  assert.match(careerRefused.reason, /belongs to the .* career/);
  assert.deepEqual(artist, beforeCareer);
});

test('the festival opens only after Act 4.2, the signature and its completion flag', () => {
  const fresh = saveWith();
  const closed = missionAvailable(fresh, missionById(FESTIVAL));
  assert.equal(closed.available, false);
  assert.match(closed.reason, /The Block/);

  // Act 4.1 alone is not enough: 4.2 is the chapter that opens the site.
  const act41 = saveWith({ completed: ['m4-02-the-second-page'], flags: { 'signature-own': true } });
  assert.equal(missionAvailable(act41, missionById(FESTIVAL)).available, false);
  assert.match(missionAvailable(act41, missionById(FESTIVAL)).reason, /The Block/);

  // 4.2 without a signature is still short of the Act 4 position.
  const unsigned = saveWith({ completed: ['m4-09-the-block'] });
  const locked = missionAvailable(unsigned, missionById(FESTIVAL));
  assert.equal(locked.available, false);
  assert.deepEqual(locked.requiresFlags, ['signature-own', 'signature-share', 'signature-sell']);

  const signed = saveWith({
    completed: ['m4-09-the-block'],
    flags: { 'signature-own': true },
  });
  assert.equal(missionAvailable(signed, missionById(FESTIVAL)).available, true);

  const finished = applyMissionResult(signed, {
    missionId: FESTIVAL,
    rewards: { ...missionById(FESTIVAL).rewards },
  });
  assert.equal(finished.ok, true);
  assert.equal(finished.save.world.story.flags['festival-open'], true);
  const replay = applyMissionResult(finished.save, {
    missionId: FESTIVAL,
    rewards: { ...missionById(FESTIVAL).rewards },
  });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.granted.cash, 0);
  assert.deepEqual(replay.save.progress.missionsCompleted, finished.save.progress.missionsCompleted);
});

test('a Continue replay of a completed festival mission cannot pay its rewards twice', () => {
  // At 55 career XP every festival room is still behind its gate, so the resume
  // rule replays the completed festival instead of moving forward.
  const save = opened('artist', { careerXp: 55 });
  assert.equal(launchMissionId(save, MISSIONS), FESTIVAL, 'Continue resumes the completed festival');

  const mission = missionById(FESTIVAL);
  const before = { cash: save.profile.cash, reputation: save.profile.reputation, xp: save.profile.xp };
  const replay = applyMissionResult(save, { missionId: FESTIVAL, rewards: { ...mission.rewards } });
  assert.equal(replay.duplicate, true);
  assert.deepEqual(replay.granted, { cash: 0, reputation: 0, xp: 0 });
  assert.equal(replay.save.profile.cash, before.cash, 'cash is not paid twice');
  assert.equal(replay.save.profile.reputation, before.reputation, 'reputation is not paid twice');
  assert.equal(replay.save.profile.xp, before.xp, 'XP is not paid twice');
  assert.deepEqual(replay.save.progress.missionsCompleted, save.progress.missionsCompleted, 'the clear is not recorded twice');

  // Answering the replay's pages again rewrites the choice, never the payout.
  const answered = applyDecision(replay.save, FESTIVAL, 'screen-lena');
  assert.equal(answered.world.story.flags['festival-screen-lena'], true);
  assert.equal(answered.world.story.decisions[FESTIVAL].paid, false);
  assert.equal(answered.profile.cash, before.cash);
  assert.equal(answered.profile.reputation, before.reputation);
  assert.equal(answered.profile.xp, before.xp);
});

test('every career room needs its first earned rank, not just the career at creation', () => {
  ACT4_CAREER_CHAPTERS.forEach((career) => {
    const underworked = opened(career.careerId, { careerXp: ACT4_CAREER_XP_GATE - 1 });
    const locked = missionAvailable(underworked, missionById(career.missionId));
    assert.equal(locked.available, false, `${career.careerId} is not open at the gate minus one`);
    assert.equal(locked.requiresCareerXp, ACT4_CAREER_XP_GATE);
    assert.equal(locked.careerXp, ACT4_CAREER_XP_GATE - 1);
    assert.match(locked.reason, /career XP/);

    const earned = opened(career.careerId, { careerXp: ACT4_CAREER_XP_GATE });
    assert.equal(
      missionAvailable(earned, missionById(career.missionId)).available,
      true,
      `${career.careerId} opens at the gate`,
    );
  });
});

test('each career room accepts its own career and rejects the other six', () => {
  const save = opened('producer');
  ACT4_CAREER_CHAPTERS.forEach((career) => {
    const access = missionAvailable(save, missionById(career.missionId));
    if (career.careerId === 'producer') {
      assert.equal(access.available, true, `${career.missionId} opens for its career`);
    } else {
      assert.equal(access.available, false, `${career.missionId} rejects another career`);
      assert.match(access.reason, /belongs to the .* career/);
      assert.equal(access.requiresCareer, career.careerId);
    }
  });
});

test('a career decision writes its flag and career XP once, and switches flags on replay', () => {
  const before = opened('artist');
  const first = applyDecision(before, 'm4-21-artist-headline', 'coheadline-nia');
  assert.ok(first);
  assert.equal(first.world.story.flags['festival-independent-bill'], true);
  assert.equal(first.world.story.decisions['m4-21-artist-headline'].paid, true);
  assert.deepEqual(first.world.story.decisions['m4-21-artist-headline'].flags, ['festival-independent-bill']);
  assert.equal(first.world.career.xp, before.world.career.xp + 120);
  assert.equal(first.profile.cash, before.profile.cash, 'this answer pays reputation, not cash');
  assert.equal(first.profile.reputation, before.profile.reputation + 6);

  const replay = applyDecision(first, 'm4-21-artist-headline', 'take-crown-headline');
  assert.ok(replay);
  assert.equal(replay.world.story.flags['festival-independent-bill'], undefined, 'the old answer is removed');
  assert.equal(replay.world.story.flags['festival-crown-headline'], true);
  assert.equal(replay.world.story.decisions['m4-21-artist-headline'].paid, false);
  assert.equal(replay.world.career.xp, first.world.career.xp, 'career XP is not paid twice');
  assert.equal(replay.profile.cash, first.profile.cash, 'cash is not paid twice');
  assert.equal(replay.profile.reputation, first.profile.reputation, 'reputation is not paid twice');
});

test('every career pays career XP into the same career block and writes its documented flag', () => {
  ACT4_CAREER_CHAPTERS.forEach((career) => {
    const save = opened(career.careerId);
    const optionId = career.flags[0] === 'festival-independent-bill' ? 'coheadline-nia' : null;
    const mission = day4Mission(career.missionId);
    const choice = optionId
      ? mission.beats.flatMap((beat) => beat.branch?.options || []).find((entry) => entry.id === optionId)
      : mission.beats.flatMap((beat) => beat.branch?.options || [])[0];
    const result = applyDecision(save, career.missionId, choice.id);
    assert.ok(result, `${career.id} decision resolves`);
    assert.ok(result.world.career.xp >= 120, `${career.id} pays career XP`);
    assert.equal(result.world.story.decisions[career.missionId].paid, true);
    assert.ok(result.world.story.decisions[career.missionId].flags.length >= 1);
  });
});

test('the finale opens after any one career chapter and writes one spine flag plus festival-stake', () => {
  const before = opened('artist');
  assert.equal(missionAvailable(before, missionById(FINALE)).available, false);

  const careers = ['artist', 'producer', 'dj', 'actor', 'creator', 'entrepreneur', 'promoter'];
  careers.forEach((careerId) => {
    const save = opened(careerId, { completed: ['m4-02-the-second-page', FESTIVAL, ACT4_CAREER_CHAPTERS.find((entry) => entry.careerId === careerId).missionId] });
    const access = missionAvailable(save, missionById(FINALE));
    assert.equal(access.available, true, `${careerId} opens the finale`);
  });

  const crown = applyDecision(before, FINALE, 'give-night-crown');
  assert.equal(crown.world.story.flags['festival-crown'], true);
  assert.equal(crown.world.story.flags['festival-stake'], true);
  const split = applyDecision(crown, FINALE, 'split-last-twenty');
  assert.equal(split.world.story.flags['festival-crown'], undefined, 'replaying the finale cannot hold two nights');
  assert.equal(split.world.story.flags['festival-split'], true);
  assert.equal(split.world.story.flags['festival-stake'], true);
});

test('each festival page keeps its own flag when the next page is answered', () => {
  let save = opened();
  save = applyDecision(save, FESTIVAL, 'screen-split');
  save = applyDecision(save, FESTIVAL, 'clause-neither');
  save = applyDecision(save, FESTIVAL, 'open-both');

  assert.equal(save.world.story.flags['festival-screen-split'], true);
  assert.equal(save.world.story.flags['festival-clause-neither'], true);
  assert.equal(save.world.story.flags['festival-gates-open'], true);
  assert.deepEqual(
    [...save.world.story.decisions[FESTIVAL].flags].sort(),
    ['festival-clause-neither', 'festival-gates-open', 'festival-screen-split'],
  );

  const replayed = applyDecision(save, FESTIVAL, 'screen-lena');
  assert.equal(replayed.world.story.flags['festival-screen-split'], undefined);
  assert.equal(replayed.world.story.flags['festival-screen-lena'], true);
  assert.equal(replayed.world.story.flags['festival-clause-neither'], true, 'the other pages keep their flags');
  assert.equal(replayed.world.story.flags['festival-gates-open'], true, 'the gate answer keeps its flag');
  assert.deepEqual(
    [...replayed.world.story.decisions[FESTIVAL].flags].sort(),
    ['festival-clause-neither', 'festival-gates-open', 'festival-screen-lena'],
    'the mission summary is the union of the pages still standing',
  );
  assert.equal(replayed.world.story.decisions[`${FESTIVAL}#screen`].paid, false, 'the answered page does not pay twice');
});

test('a legacy completed festival replay cannot pay the per-page effects again', () => {
  const legacy = opened('artist', { completed: ['m4-02-the-second-page', FESTIVAL] });
  const before = legacy.profile.cash;
  const replayed = applyDecision(legacy, FESTIVAL, 'clause-voss');
  assert.equal(replayed.world.story.flags['festival-clause-voss'], true);
  assert.equal(replayed.world.story.decisions[`${FESTIVAL}#clause`].paid, false);
  assert.equal(replayed.profile.cash, before, 'the legacy clear already paid');
});

test('the festival dialogue reads the 4.1 decision store without rewriting it', () => {
  const festival = ACT4_FESTIVAL_PLAYABLE_MISSIONS.find((entry) => entry.id === FESTIVAL);
  const pageFour = festival.beats.find((beat) => beat.objectiveId === 'a4-read-page-four');
  assert.ok(pageFour.lines.some((line) => line.when?.decision?.[0] === 'm4-02-the-second-page'));
  assert.ok(pageFour.lines.some((line) => line.when?.decision?.[0] === 'm4-03-the-letter'));
  assert.ok(!pageFour.lines.some((line) => line.when?.flag === 'festival-open'), 'opening dialogue does not depend on itself');

  const storyIds = new Set(ACT4_STORY_MISSIONS.map((entry) => entry.id));
  assert.ok(storyIds.has(FESTIVAL));
  assert.ok(storyIds.has(FINALE));
});

test('The Current creator brief supports Imani’s edit and records the local result only once', () => {
  const id='m4-25-creator-edit';
  const save=opened('creator');
  assert.equal(startMission(save,id,MISSIONS).ok,true);
  assert.equal(startMission(opened('producer'),id,MISSIONS).ok,false);
  const mission=day4Mission(id);
  assert.equal(mission.venueId,'the-current');
  assert.deepEqual(mission.beats.map(beat=>beat.event),['creator-clip-watched','creator-story-read','creator-edit-answered']);

  let run=createMissionRun({missionId:id,now:10}).run;
  assert.equal(dispatchMissionEvent(run,{type:'creator-edit-answered'}).ok,false);
  let result;
  for(const type of ['creator-clip-watched','creator-story-read']){
    result=dispatchMissionEvent(run,{type,at:20});
    assert.equal(result.ok,true);
    assert.notEqual(result.complete,true);
    run=result.run;
  }
  const chosen=dispatchMissionEvent(run,{type:'choose',choiceId:'hold-dre-story'});
  assert.equal(chosen.ok,true);
  result=dispatchMissionEvent(chosen.run,{type:'creator-edit-answered',at:30});
  assert.equal(result.complete,true);
  assert.deepEqual(result.run.completed,['a4-creator-clip','a4-creator-story','a4-creator-edit']);

  const decision=applyDecision(save,id,'hold-dre-story',{at:30});
  assert.equal(decision.world.story.flags['creator-hold-dre'],true);
  assert.equal(decision.world.story.flags['creator-post-dre'],undefined);
  assert.equal(decision.profile.cash,save.profile.cash,'the chosen edit gives reputation rather than a decision cash bonus');
  assert.equal(decision.profile.reputation,save.profile.reputation+6);
  assert.equal(decision.world.career.xp,save.world.career.xp+120);
  const settled=applyMissionResult(decision,{missionId:id,rewards:result.rewards});
  assert.equal(settled.ok,true);
  assert.equal(settled.granted.cash,480);
  const repeat=applyMissionResult(applyDecision(settled.save,id,'hold-dre-story'),{missionId:id,rewards:result.rewards});
  assert.equal(repeat.duplicate,true);
  assert.deepEqual(repeat.granted,{cash:0,reputation:0,xp:0});
  assert.equal(repeat.save.profile.cash,settled.save.profile.cash);
  assert.equal(repeat.save.world.career.xp,settled.save.world.career.xp);
});
