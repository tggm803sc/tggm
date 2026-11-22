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
  { id: 'the-vault', name: 'The Vault', kind: 'club', schedule: { open: 18, close: 4 }, activity: { prompt: 'run the late set' } },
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
    assert.ok(option.missionId, `${category} routes to a real mission`);
  }
  const business = route.options.find((entry) => entry.category === 'business');
  assert.equal(business.available, true);
  assert.equal(business.missionId, 'm2-01');
  assert.equal(route.explore.missionId, 'free-roam');
  assert.equal(route.options.find((entry) => entry.category === 'explore').available, true);
  assert.match(route.options.find((entry) => entry.category === 'job').subtitle, /Vault Night/);
  assert.equal(route.options.find((entry) => entry.category === 'activity').title, 'run the late set');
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

test('mission venue resolution supports explicit and scene-venue metadata', () => {
  assert.equal(missionVenueId({ implementation: { venue: 'the-vault' } }), 'the-vault');
  assert.equal(missionVenueId({ playableSceneId: 'scene-venue-harborline' }), 'harborline');
  assert.equal(missionVenueId({ playableSceneId: 'scene-district' }), null);
});
