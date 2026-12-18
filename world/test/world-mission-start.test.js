/**
 * Mission enforcement and the Gate 9 handoff at the point of no return.
 *
 * `world-progression.test.js` proves the rules. This file proves they are wired
 * into the places the player touches: `session.start()` must refuse a locked
 * mission before the scene swaps, the opening mission must play Tariq's call
 * and wait for an answer, the deferral must not start the mission, the mission
 * entry must read the decision, and the story menu must render a locked row.
 * The session is built with an injected engine because Node has no WebGL
 * context; every other object on the path is the real one.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { missionById } from '../src/world/data/story.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { mountMenu } from '../src/world/ui/menu.js';
import {
  GATE9_CALLED,
  GATE9_DEFERRED,
  GATE9_MISSION_ID,
  gate9State,
} from '../src/world/progression.js';
import { GATE9_ACCEPT, GATE9_CALL, GATE9_DEFER } from '../src/world/gate9-call.js';

const dom = installDom();
after(() => dom.restore());

const LOCKED_MISSION_ID = 'm2-01-crown-offer';

function freshSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Gate Runner' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  return created.save;
}

/** Let the async call scene run to its answer. */
function settle() {
  return new Promise((resolve) => setTimeout(resolve, 25));
}

function harness(save, { answers = [] } = {}) {
  const starts = [];
  const decisions = [];
  const exits = [];
  const { session, toasts, saves, dialogues } = createHeadlessSession({
    dom,
    save,
    answers,
    callbacks: {
      onMissionStart: ({ missionId, save: next }) => {
        starts.push({ missionId, save: next });
        return next;
      },
      onGate9Decision: (next, meta) => {
        decisions.push({ save: next, meta });
        return next;
      },
      onExit: () => exits.push('menu'),
    },
  });
  return { session, toasts, saves, starts, decisions, exits, dialogues };
}

test('session.start() refuses a locked mission on a fresh save and leaves the save untouched', () => {
  const save = freshSave();
  const before = structuredClone(save);
  const { session, toasts, saves, starts } = harness(save);

  const result = session.start(LOCKED_MISSION_ID);

  assert.equal(result.blocked, true, 'the start is refused');
  assert.match(result.reason, /Finish .+ first\./, 'the refusal names the blocking mission');
  assert.deepEqual(save, before, 'the save is not mutated');
  assert.equal(starts.length, 0, 'no mission-start callback ran');
  assert.equal(saves.length, 0, 'no save was handed to the HUD');
  assert.equal(session.missionId, null, 'no scene or mission became active');
  assert.equal(toasts.at(-1), result.reason, 'the player sees the reason');
});

test('the opening mission plays Tariq’s call and starts nothing until the player answers', async () => {
  const save = freshSave();
  const before = structuredClone(save);
  const { session, starts, decisions, saves, exits, dialogues } = harness(save, { answers: [GATE9_DEFER] });

  const result = session.start(GATE9_MISSION_ID);

  assert.deepEqual(result, { pending: 'gate9-call' }, 'the call is pending, not a mission start');
  assert.equal(dialogues.length, 1, 'exactly one conversation opened');
  const branch = dialogues[0].branch;
  assert.equal(branch.prompt, GATE9_CALL.prompt);
  assert.deepEqual(branch.options.map((option) => option.id), [GATE9_ACCEPT, GATE9_DEFER], 'accept and defer are the choices');
  assert.equal(starts.length, 0, 'no mission-start callback ran before the answer');
  assert.equal(session.missionId, null, 'no mission became active');

  await settle();

  assert.equal(decisions.length, 1, 'the answer reached the save layer');
  assert.equal(gate9State(decisions[0].save), 'deferred');
  assert.equal(decisions[0].save.world.story.flags[GATE9_DEFERRED], true, 'gate9-deferred persisted');
  assert.equal(gate9State(saves.at(-1)), 'deferred', 'the HUD received the same save');
  assert.equal(session.missionId, null, 'deferring does not load the mission');
  assert.deepEqual(exits, [], 'deferring leaves the player in the world with the job still on the board');
  assert.deepEqual(save, before, 'the input save is untouched');
});

test('accepting the call continues into the opening mission and never asks twice', async () => {
  const save = freshSave();
  const { session, starts, decisions, saves, dialogues } = harness(save, { answers: [GATE9_ACCEPT] });

  assert.deepEqual(session.start(GATE9_MISSION_ID), { pending: 'gate9-call' });
  await settle();

  assert.equal(decisions.length, 1);
  assert.equal(gate9State(decisions[0].save), 'called');
  assert.equal(session.missionId, GATE9_MISSION_ID, 'the mission loaded after the answer');
  assert.equal(starts.length, 1, 'the mission-start callback ran once');
  assert.equal(gate9State(starts[0].save), 'called', 'the start received the called flag');
  assert.equal(gate9State(saves.at(-1)), 'called');

  // Replaying the mission does not reopen the call or overwrite the decision.
  session.start(GATE9_MISSION_ID);
  await settle();
  const callShows = dialogues.filter((conversation) => conversation.branch?.id === 'gate9-call');
  assert.equal(callShows.length, 1, 'the call is not shown again');
  assert.equal(decisions.length, 1, 'no second decision was recorded');
});

test('m1-01 entry reads a deferral and acknowledges it in the intro', async () => {
  const deferredRun = harness(freshSave(), { answers: [GATE9_DEFER] });
  deferredRun.session.start(GATE9_MISSION_ID);
  await settle();

  const deferredSave = deferredRun.decisions[0].save;
  const resumed = harness(deferredSave);
  const result = resumed.session.start(GATE9_MISSION_ID);
  assert.deepEqual(result, { missionId: GATE9_MISSION_ID }, 'the deferred job can still be played');
  await settle();

  assert.equal(resumed.dialogues.length, 1, 'the mission intro played');
  assert.match(resumed.dialogues[0].lines[0].line, /not tonight/i, 'Tariq opens on the deferral');
  assert.equal(resumed.starts[0].save.world.story.flags[GATE9_DEFERRED], true, 'the entry keeps the decision');
  assert.equal(resumed.starts[0].save.world.story.flags[GATE9_CALLED], true);
});

test('Continue points to the real return prerequisite without resetting an advanced career', () => {
  for(const [returned,target] of [[false,'m6-01-airport-freight'],[true,'m1-03-play-it-for-the-city']]){
    const save = freshSave();
    save.progress.missionsCompleted = ['m1-01-deadline-gate-9', 'm1-02-the-room',
      ...(returned?['m6-01-airport-freight']:[])];
    delete save.world.entry;
    const root=dom.createElement('div'), calls=[];
    const previous=structuredClone(save.progress);
    mountMenu(root,{
      save,project:null,onNewCareer:()=>calls.push('new'),onContinue:(missionId)=>calls.push(`continue:${missionId}`),
      onPlayMission:(missionId)=>calls.push(`play:${missionId}`),onProduction:()=>calls.push('production'),
      onAgency:()=>calls.push('agency'),onDelete:()=>calls.push('delete'),
    });
    const button=root.querySelectorAll('button').find(item=>item.textContent.startsWith('Continue'));
    assert.ok(button,'an advanced save always offers Continue');
    button.click();
    assert.deepEqual(calls,[`continue:${target}`]);
    assert.deepEqual(save.progress,previous,'routing leaves all older saved progress intact');
  }
});

test('the story menu renders a locked row for an unavailable mission without throwing', () => {
  const save = freshSave();
  const root = dom.createElement('div');
  const calls = [];

  assert.doesNotThrow(() =>
    mountMenu(root, {
      save,
      project: null,
      onNewCareer: () => calls.push('new'),
      onContinue: (missionId) => calls.push(`continue:${missionId}`),
      onPlayMission: (missionId) => calls.push(`play:${missionId}`),
      onProduction: () => calls.push('production'),
      onAgency: () => calls.push('agency'),
      onDelete: () => calls.push('delete'),
    }),
  );

  const rows = root.querySelectorAll('.w-mission');
  const rowFor = (missionId) => {
    const title = missionById(missionId).title;
    return rows.find((row) => row.textContent.includes(title));
  };

  const locked = rowFor(LOCKED_MISSION_ID);
  assert.ok(locked, 'the locked mission has a row');
  assert.equal(locked.classList.contains('locked'), true, 'the row is marked locked');
  const lock = locked.querySelector('.w-mission-lock');
  assert.equal(lock.textContent, 'Locked');
  assert.match(lock.getAttribute('title'), /Finish .+ first\./);
  assert.equal(locked.querySelector('button'), null, 'a locked mission has no Play button');

  const opening = rowFor(GATE9_MISSION_ID);
  assert.ok(opening, 'the opening mission has a row');
  assert.equal(opening.classList.contains('locked'), false);
  const play = opening.querySelector('.w-mission-play');
  assert.ok(play, 'the opening mission is playable');
  play.click();
  assert.deepEqual(calls, [`play:${GATE9_MISSION_ID}`]);
});

test('game-first menu groups secondary modes and retains live actions', () => {
  const root = dom.createElement('div');
  const calls = [];
  mountMenu(root, {
    save: freshSave(), project: null,
    onNewLife: () => calls.push('new'),
    onContinue: () => calls.push('continue'),
    onFreeRoam: () => calls.push('roam'),
    onVehicles: () => calls.push('garage'),
    onAgency: () => calls.push('agency'),
    onProduction: () => calls.push('production'),
  });
  const button = (label) => root.querySelectorAll('button').find((node) => node.textContent.startsWith(label));
  assert.ok(root.querySelector('.w-game-front'));
  assert.ok(button('Continue').classList.contains('is-primary'));
  assert.ok(button('New Game'));
  button('Game Modes').click();
  assert.ok(root.querySelector('.tgg-drawer').querySelector('.tgg-more'));
  button('Free Roam').click();
  button('Vehicles').click();
  button('Agency HQ').click();
  button('Production').click();
  assert.deepEqual(calls, ['roam', 'garage', 'agency', 'production']);
  button('Story & Missions').click();
  assert.ok(root.querySelector('.tgg-drawer').querySelector('.w-mission'));
});

test('new careers receive New Game as the primary game action', () => {
  const root = dom.createElement('div');
  const calls = [];
  mountMenu(root, { save: null, project: null, onNewLife: () => calls.push('new') });
  const primary = root.querySelector('.is-primary');
  assert.ok(primary.textContent.startsWith('New Game'));
  primary.click();
  assert.deepEqual(calls, ['new']);
});
