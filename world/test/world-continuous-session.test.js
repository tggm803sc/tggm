/** Real session + save + mission state, renderer-free. These tests dispatch
 * QA events; they do not substitute for normal-control browser acceptance. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { venueById } from '../src/world/venues.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave, applyMissionResult } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { newLifeState, MOVING_DAY, continueDecision } from '../src/world/entry.js';
import { recordStoryStart, recordStoryCompletion, storyFreeRoam } from '../src/world/story-journey.js';
import { missionSteps } from '../src/world/mission-state.js';

const dom = installDom();
after(() => dom.restore());
const prior = ['m1-01-deadline-gate-9','m1-02-the-room'];
const performance = 'm1-03-play-it-for-the-city';
const firstDrop = 'm1-04-first-drop';
function makeSave() {
  const { profile } = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Journey Tester' }),
    backgroundId: 'graft', careerId: 'producer', now: 10,
  });
  const result = createCareerSave({ profile, now: 20 });
  assert.equal(result.ok, true);
  return result.save;
}
function harness(initial) {
  let current = initial;
  const starts = [], cards = [], exits = [];
  const h = createHeadlessSession({ dom, save: current, callbacks: {
    onMissionStart({ missionId, save }) {
      starts.push(missionId);
      current = recordStoryStart(save, missionId);
      return current;
    },
    onMissionComplete({ missionId, rewards }) {
      const applied = applyMissionResult(current, { missionId, rewards });
      assert.equal(applied.ok, true);
      current = recordStoryCompletion(applied.save, missionId);
      return current;
    },
    onStoryFreeRoam(save) { current = storyFreeRoam(save); return current; },
    onExit() { exits.push('menu'); },
  } });
  h.hud.showComplete = card => cards.push(card);
  return { ...h, starts, cards, exits, saved: () => current };
}
function continueAtVault(h) {
  const selected = h.session.phoneAction('continueStory');
  assert.equal(selected.pending, 'world-travel');
  assert.equal(selected.missionId, firstDrop);
  assert.equal(h.session.missionId, null);
  const { x, z } = venueById('the-vault').entrance;
  h.session.debugTeleport(x, z, 0);
  h.hud.touchState.interact = true;
  h.session.debugTick(1 / 60);
  h.hud.touchState.interact = false;
}
function finish(session, id) {
  for (const step of missionSteps(id)) {
    assert.ok(step.event, 'authored objective has an event: ' + step.objectiveId);
    assert.equal(session.debugDispatch(step.event).ok, true, step.objectiveId);
  }
}
function readySave() {
  const s = makeSave();
  s.progress.missionsCompleted = [...prior];
  s.world.entry = { ...newLifeState({ stage:'first-apartment', at: 1 }), mode:'free-roam' };
  return s;
}
test('phone Continue Story starts next eligible chapter; active chapter cannot be skipped', () => {
  const h = harness(readySave());
  try {
    h.session.start('free-roam');
    h.session.phoneAction('continueStory');
    assert.equal(h.session.missionId, performance);
    const original = h.session.objective;
    h.session.phoneAction('continueStory');
    assert.equal(h.session.objective, original);
    assert.deepEqual(h.starts, [performance]);
    assert.match(h.toasts.at(-1), /Finish the active objective/);
    assert.deepEqual(h.exits, []);
  } finally { h.session.destroy(); }
});
test('third mission completion hands off to First Drop in the same session', () => {
  const h = harness(readySave());
  try {
    h.session.start('free-roam');
    h.session.phoneAction('continueStory');
    finish(h.session, performance);
    h.session.debugTick(0);
    assert.equal(h.cards.length, 0, 'continuous play must not open a modal');
    assert.match(h.toasts.join(' '), /First Drop/);
    assert.equal(continueDecision(h.saved()).target, firstDrop);
    const cash = h.saved().profile.cash;
    continueAtVault(h);
    assert.equal(h.session.missionId, firstDrop);
    assert.equal(h.saved().profile.cash, cash);
    assert.deepEqual(h.starts, [performance,firstDrop]);
    assert.deepEqual(h.exits, []);
  } finally { h.session.destroy(); }
});
test('explore after completion suspends the next chapter and phone resumes it', () => {
  const h = harness(readySave());
  try {
    h.session.start('free-roam');
    h.session.phoneAction('continueStory');
    finish(h.session, performance);
    h.session.debugTick(0);
    assert.equal(h.cards.length, 0);
    const roaming = storyFreeRoam(h.saved());
    assert.equal(roaming.world.entry.suspendedMission, firstDrop);
    h.session.syncSave(roaming);
    assert.equal(h.session.missionId, null);
    assert.equal(roaming.world.entry.mode, 'free-roam');
    continueAtVault(h);
    assert.equal(h.session.missionId, firstDrop);
    assert.deepEqual(h.exits, []);
  } finally { h.session.destroy(); }
});
test('fresh new life cannot start the campaign from Continue Story before prologue completion', () => {
  const s = makeSave();
  s.world.entry = newLifeState({at:1});
  s.world.entry.movingDay.done = MOVING_DAY.map(r=>r.id);
  const h = harness(s);
  try {
    h.session.start('scene-apartments');
    h.session.phoneAction('continueStory');
    assert.equal(h.session.missionId, null);
    assert.deepEqual(h.starts, []);
    assert.match(h.toasts.at(-1), /Finish Moving Day and set up 2B/);
  } finally { h.session.destroy(); }
});
