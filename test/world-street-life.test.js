/**
 * Street life — who is on the block, and the Chapter 5 street missions that
 * use it. Pure model and pure rules, so this runs without a renderer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STREET_HOTSPOTS,
  STREET_LIFE_QUALITY,
  STREET_ROLES,
  pavementPoint,
  roleOnShift,
  streetHotspots,
  streetLifeAt,
  streetLifeSummary,
  streetActorMotion,
} from '../src/world/street-life.js';
import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { DAY4_MISSIONS, applyDecision, day4Mission } from '../src/world/day4-missions.js';
import { MISSION_EVENTS } from '../src/world/mission-state.js';
import { missionPrerequisites, missionAvailable, orderedMissions } from '../src/world/progression.js';
import { STREET_LIFE_CHAPTER, STREET_LIFE_STORY_MISSIONS } from '../src/world/street-missions.js';
import { districtColliders, pointInCollider } from '../src/world/data/district.js';

const NEW_IDS = ['m5-01-block-walk', 'm5-02-night-market'];
const colliders = districtColliders();

test('every street hotspot resolves to a landmark and stands on the pavement', () => {
  const hotspots = streetHotspots();
  assert.equal(hotspots.length, STREET_HOTSPOTS.length, 'a hotspot landmark no longer exists');
  for (const hotspot of hotspots) {
    assert.ok(hotspot.entrance, `${hotspot.id} has no entrance`);
    for (const along of [-3, 0, 3]) {
      const point = pavementPoint(hotspot, { offset: 3, along });
      assert.equal(
        pointInCollider(point, colliders),
        false,
        `${hotspot.id} places a body inside a building at along ${along}`,
      );
    }
  }
});

test('no actor or prop is placed inside a building at any hour or profile', () => {
  let actors = 0;
  let props = 0;
  for (let hour = 0; hour < 24; hour += 0.5) {
    for (const quality of ['pc', 'mobile']) {
      for (const rain of [0, 1]) {
        const plan = streetLifeAt({ hour, quality, weather: { rain } });
        for (const actor of plan.actors) {
          actors += 1;
          assert.equal(
            pointInCollider(actor, colliders),
            false,
            `${actor.id} is inside a collider at ${hour}h/${quality}/rain ${rain}`,
          );
        }
        for (const prop of plan.props) {
          props += 1;
          assert.equal(
            pointInCollider(prop, colliders),
            false,
            `${prop.id} is inside a collider at ${hour}h/${quality}/rain ${rain}`,
          );
        }
      }
    }
  }
  assert.ok(actors > 1000, `only sampled ${actors} actor placements`);
  assert.ok(props > 1000, `only sampled ${props} prop placements`);
});

test('a worker’s own prop stands with the worker, not stacked on one tile', () => {
  const plan = streetLifeAt({ hour: 22, weather: { rain: 0 } });
  const carts = plan.props.filter((prop) => prop.kind === 'cart');
  assert.ok(carts.length >= 2, 'expected more than one vendor cart at night');
  assert.notEqual(`${carts[0].x},${carts[0].z}`, `${carts[1].x},${carts[1].z}`);
  for (const cart of carts) {
    const owner = plan.actors.find((actor) => actor.role === 'vendor' && actor.x === cart.x && actor.z === cart.z);
    assert.ok(owner, `${cart.id} does not stand with its vendor`);
  }
});

test('shifts wrap midnight and the street changes with the hour', () => {
  assert.equal(roleOnShift(STREET_ROLES.vendor, 22), true);
  assert.equal(roleOnShift(STREET_ROLES.vendor, 9), false);
  assert.equal(roleOnShift(STREET_ROLES.bouncer, 1), true);
  assert.equal(roleOnShift(STREET_ROLES.cleaner, 5), true);
  assert.equal(roleOnShift(STREET_ROLES.cleaner, 12), false);
  assert.equal(roleOnShift(STREET_ROLES.barista, 0.5), false);

  const night = streetLifeAt({ hour: 22 });
  const day = streetLifeAt({ hour: 12 });
  assert.equal(night.night, true);
  assert.equal(night.mode, 'night');
  assert.ok(night.counts.actors > 0, 'the street is empty at night');
  assert.ok(night.counts.practicals > 0, 'night has no lit corners');
  assert.equal(day.night, false);
  assert.equal(day.counts.practicals, 0, 'daylight is spending practical lights');
  assert.ok(day.counts.actors > 0, 'the street is empty at noon');
  assert.ok(day.counts.actors < night.counts.actors, 'day should be quieter than night');
  assert.ok(day.actors.every((actor) => ['courier', 'barista', 'flower', 'news'].includes(actor.role)));
});

test('the profile budget caps what a phone has to draw', () => {
  const desktop = streetLifeAt({ hour: 22, quality: 'pc' });
  const mobile = streetLifeAt({ hour: 22, quality: 'mobile' });
  assert.equal(mobile.counts.actors, Math.min(desktop.counts.actors, STREET_LIFE_QUALITY.mobile.actors));
  assert.ok(mobile.counts.actors <= STREET_LIFE_QUALITY.mobile.actors);
  assert.ok(mobile.counts.props <= STREET_LIFE_QUALITY.mobile.props);
  assert.ok(mobile.counts.practicals <= STREET_LIFE_QUALITY.mobile.practicals);
  assert.equal(mobile.budget, STREET_LIFE_QUALITY.mobile);
  assert.ok(desktop.counts.actors > mobile.counts.actors);
});

test('rain thins the corners and pulls people under the doors', () => {
  const dry = streetLifeAt({ hour: 22, weather: { rain: 0 } });
  const wet = streetLifeAt({ hour: 22, weather: { rain: 1 } });
  assert.equal(dry.sheltered, false);
  assert.equal(wet.sheltered, true);
  assert.equal(wet.wetness, 1);
  assert.ok(wet.counts.actors < dry.counts.actors, 'rain should empty the pavement');
  assert.ok(wet.actors.every((actor) => actor.shelter === true));

  // The same hour and weather is the same street, and the signature only moves
  // when a rebuild is actually needed.
  assert.equal(streetLifeAt({ hour: 22 }).signature, streetLifeAt({ hour: 22 }).signature);
  assert.notEqual(streetLifeAt({ hour: 22 }).signature, streetLifeAt({ hour: 22.5 }).signature);
});

test('ambient pedestrian strolls stay bounded, deterministic and reverse direction', () => {
  const actor = streetLifeAt({ hour: 22 }).actors[0];
  const start = streetActorMotion(actor, 0, 0);
  const later = streetActorMotion(actor, 4, 0);
  const repeat = streetActorMotion(actor, 4, 0);
  assert.notDeepEqual(later, start, 'pedestrian should move along the frontage');
  assert.deepEqual(later, repeat, 'same elapsed time should produce the same position');
  const distance = Math.hypot(later.x - actor.x, later.z - actor.z);
  assert.ok(distance <= 0.621, 'pedestrian drifted outside the sidewalk stroll envelope');
  assert.ok(Number.isFinite(later.heading));
  assert.ok(later.lift >= 0.018 && later.lift <= 0.036);
});

test('the summary reports the corner, not a promise', () => {
  const plan = streetLifeAt({ hour: 22 });
  const summary = streetLifeSummary(plan);
  assert.match(summary, /corners/);
  assert.match(summary, new RegExp(`${plan.counts.actors} out`));
  assert.equal(streetLifeSummary(null), 'No street life.');
});

test('chapter 5 is registered without moving an existing prerequisite', () => {
  assert.ok(CHAPTERS.some((chapter) => chapter.id === STREET_LIFE_CHAPTER.id));
  assert.equal(
    CHAPTERS.reduce((total, chapter) => total + chapter.missionIds.length, 0),
    MISSIONS.length,
  );
  // The street missions stay adjacent and in order. Later chapters append
  // after them, so this asserts contiguity rather than "last in the list".
  const orderedIds = orderedMissions(MISSIONS).map((mission) => mission.id);
  const streetStart = orderedIds.indexOf(NEW_IDS[0]);
  assert.deepEqual(orderedIds.slice(streetStart, streetStart + 2), NEW_IDS);
  // Act 4 still starts from the signature — appending Chapter 5 moved nothing.
  assert.deepEqual(
    missionPrerequisites(missionById('m4-01-the-price-of-a-name'), MISSIONS),
    ['m3-04-signature'],
  );
  assert.deepEqual(missionPrerequisites(missionById(NEW_IDS[1]), MISSIONS), [NEW_IDS[0]]);
});

test('the street missions are implemented, mapped and driven by known events', () => {
  for (const id of NEW_IDS) {
    const mission = missionById(id);
    assert.ok(mission, `${id} is not in the story catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.equal(mission.playableSceneId, 'scene-district');
    const playable = day4Mission(id);
    assert.ok(playable, `${id} has no playable beats`);
    assert.ok(DAY4_MISSIONS.some((entry) => entry.id === id));
    for (const beat of playable.beats) {
      assert.equal(MISSION_EVENTS[beat.objectiveId], beat.event, `${id}/${beat.objectiveId} has no event`);
      assert.ok(beat.prompt && beat.away, `${id}/${beat.objectiveId} has no prompt`);
    }
    for (const objective of mission.objectives) {
      assert.ok(MISSION_EVENTS[objective.id], `${id}/${objective.id} is not dispatchable`);
    }
    // A branch is a real decision: three options, each with a note and a flag.
    const branch = playable.beats.find((beat) => beat.branch);
    assert.ok(branch, `${id} has no decision`);
    assert.equal(branch.branch.options.length, 3);
    for (const option of branch.branch.options) {
      assert.ok(option.effects.note, `${id}/${option.id} has no consequence note`);
      assert.ok(option.effects.flag, `${id}/${option.id} writes no flag`);
    }
  }
  assert.equal(STREET_LIFE_STORY_MISSIONS.length, 2);
});

test('a street decision pays once and is rewritten on replay', () => {
  const mission = STREET_LIFE_STORY_MISSIONS[1];
  const playable = day4Mission(mission.id);
  const option = playable.beats.find((beat) => beat.branch).branch.options[0];
  const base = {
    profile: { cash: 0, reputation: 0, xp: 0 },
    progress: { missionsCompleted: [] },
    world: { story: { decisions: {}, flags: {} } },
  };

  const first = applyDecision(base, mission.id, option.id, { at: 1 });
  assert.equal(first.profile.cash, option.effects.cash);
  assert.equal(first.profile.reputation, option.effects.reputation);
  assert.equal(first.world.story.decisions[mission.id].paid, true);
  assert.equal(first.world.story.flags[option.effects.flag], true);

  const replay = applyDecision(first, mission.id, option.id, { at: 2 });
  assert.equal(replay.profile.cash, option.effects.cash, 'replay paid the decision twice');
  assert.equal(replay.world.story.decisions[mission.id].paid, false);

  // The chapter is reachable in the story order, not by a stray unlock string.
  const progressed = {
    ...base,
    progress: { missionsCompleted: orderedMissions(MISSIONS).slice(0, -2).map((entry) => entry.id) },
    world: { story: { decisions: {}, flags: { 'signature-own': true } } },
  };
  assert.equal(missionAvailable(progressed, missionById(NEW_IDS[0]), MISSIONS).available, true);
  assert.equal(missionAvailable(base, missionById(NEW_IDS[0]), MISSIONS).available, false);
});
