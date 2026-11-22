import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAutoRoute, missionVenueId } from '../src/world/auto-route.js';

const MISSIONS = [
  { id: 'm1-01', chapterId: 'ch1', order: 1, title: 'Opening', status: 'implemented', missionType: 'drive', playableSceneId: 'scene-airport' },
  { id: 'm1-02', chapterId: 'ch1', order: 2, title: 'Second', status: 'implemented', missionType: 'music', playableSceneId: 'scene-studio' },
  { id: 'm2-01', chapterId: 'ch2', order: 1, title: 'Vault Night', status: 'implemented', missionType: 'negotiation', implementation: { venue: 'the-vault' } },
  { id: 'm2-02', chapterId: 'ch2', order: 2, title: 'Street Run', status: 'implemented', missionType: 'driving', playableSceneId: 'scene-district' },
  { id: 'm9-01', chapterId: 'ch9', order: 1, title: 'Designed only', status: 'designed' },
];
const VENUES = [
  { id: 'the-vault', name: 'The Vault', kind: 'club', schedule: { open: 18, close: 4 }, activity: { id: 'pitch', prompt: 'pitch the room' } },
  { id: 'crown-records', name: 'Crown Records', kind: 'shop', schedule: { open: 10, close: 21 }, activity: { id: 'session', prompt: 'run the listening session' } },
];
const CAREER = { available: true, pay: 120, venue: { id: 'the-vault', name: 'The Vault' }, track: { work: 'Run a session' } };

test('director resumes progression and exposes mission prerequisites', () => {
  const route = buildAutoRoute({ save: { progress: { missionsCompleted: ['m1-01'] } }, missions: MISSIONS, venues: VENUES, career: CAREER, hour: 22 });
  assert.equal(route.resumeId, 'm1-02');
  const mission = route.options.find((option) => option.id === 'mission:m2-01');
  assert.equal(mission.available, false);
  assert.equal(mission.reason, 'Finish the previous mission first.');
});

test('director groups jobs, businesses, activities and exploration around playable venues', () => {
  const route = buildAutoRoute({ save: { progress: { missionsCompleted: ['m1-01', 'm1-02', 'm2-01'] } }, missions: MISSIONS, venues: VENUES, career: CAREER, hour: 22 });
  for (const category of ['job', 'business', 'activity', 'explore']) {
    const option = route.options.find((entry) => entry.category === category);
    assert.ok(option, `${category} option exists`);
    assert.ok(option.missionId || option.venueId, `${category} routes to a playable place`);
  }
  const business = route.options.find((entry) => entry.category === 'business');
  assert.equal(business.available, true);
  assert.equal(business.missionId, null);
  assert.equal(business.venueId, 'the-vault');
  assert.match(business.subtitle, /enter the venue/);
  const job = route.options.find((entry) => entry.category === 'job');
  assert.equal(job.missionId, null);
  assert.equal(job.venueId, 'the-vault');
  assert.equal(job.focus, 'shift');
  assert.match(job.subtitle, /staff ring/);
  const activity = route.options.find((entry) => entry.category === 'activity');
  assert.equal(activity.missionId, null);
  assert.equal(activity.venueId, 'the-vault');
  assert.equal(activity.activityId, 'pitch');
  assert.equal(route.explore.missionId, 'free-roam');
  assert.equal(route.options.find((entry) => entry.category === 'explore').available, true);
  assert.equal(route.options.filter((entry) => entry.category === 'business').length, 2, 'every venue gets a business card');
});

test('closed venues and completed careers are represented honestly', () => {
  const route = buildAutoRoute({ save: { progress: { missionsCompleted: ['m1-01', 'm1-02', 'm2-01', 'm2-02'] } }, missions: MISSIONS, venues: VENUES, career: CAREER, hour: 12 });
  assert.equal(route.resumeId, 'm2-02');
  const business = route.options.find((entry) => entry.category === 'business');
  assert.equal(business.available, false);
  assert.match(business.reason, /Closed/);
  const job = route.options.find((entry) => entry.category === 'job');
  assert.equal(job.available, false);
});

test('venue destinations survive with no implemented missions', () => {
  const route = buildAutoRoute({ save: { progress: { missionsCompleted: [] } }, missions: [], venues: VENUES, career: CAREER, hour: 22 });
  assert.equal(route.resumeId, null);
  assert.equal(route.options.filter((entry) => entry.category === 'business').length, 2);
  assert.equal(route.options.find((entry) => entry.category === 'job').venueId, 'the-vault');
  assert.equal(route.explore.missionId, 'free-roam');
});

test('mission venue resolution supports explicit and scene-venue metadata', () => {
  assert.equal(missionVenueId({ implementation: { venue: 'the-vault' } }), 'the-vault');
  assert.equal(missionVenueId({ playableSceneId: 'scene-venue-harborline' }), 'harborline');
  assert.equal(missionVenueId({ playableSceneId: 'scene-district' }), null);
});
