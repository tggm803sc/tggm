/**
 * Mission enforcement at the point of no return.
 *
 * `world-progression.test.js` proves the rule itself. This file proves the rule
 * is actually wired into the places the player touches: `session.start()` must
 * refuse a locked mission before the scene swaps, the opening mission must
 * record the Gate 9 call, and the story menu must render a locked row without
 * throwing. The session is built with an injected engine because Node has no
 * WebGL context; every other object on the path is the real one.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import { missionById } from '../src/world/data/story.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createSession } from '../src/world/game/session.js';
import { mountMenu } from '../src/world/ui/menu.js';
import { GATE9_CALLED, GATE9_MISSION_ID, gate9State } from '../src/world/progression.js';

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

/** A renderer-free engine: everything the scene builders and camera touch. */
function stubEngine() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#0a0d14', 20, 200);
  return {
    scene,
    camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 400),
    profile: 'mobile',
    settings: { shadows: false, drawDistance: 120, propDensity: 0.2, reducedMotion: true },
    renderer: { domElement: dom.createElement('div') },
    applyWeather() {},
    applyHour() {},
    applyProfile() {
      return { id: 'mobile' };
    },
    disposeScene() {},
    stop() {},
  };
}

function harness(save) {
  const toasts = [];
  const saves = [];
  const starts = [];
  const hud = {
    state: {},
    phoneOpen: false,
    dialogueOpen: false,
    paused: false,
    touchState: {},
    cancelDialogue() {},
    hideComplete() {},
    showToast(message) {
      toasts.push(String(message));
    },
    showTutorial() {},
    showSubtitle() {},
    setMission() {},
    setMissions() {},
    setContacts() {},
    setTimer() {},
    setSave(next) {
      saves.push(next);
    },
    setPhoneData() {},
    refreshPhone() {},
    drawMinimap() {},
    setPrompt() {},
    showComplete() {},
    togglePhone() {},
    playDialogue: async () => null,
  };
  const audio = {
    setWeather() {},
    startAmbience() {},
    stopAmbience() {},
    startEngine() {},
    stopEngine() {},
    door() {},
    success() {},
    blip() {},
    unlock() {},
  };
  const session = createSession({
    container: dom.createElement('div'),
    hud,
    audio,
    save,
    displayProfile: 'mobile',
    engine: stubEngine(),
    callbacks: {
      onMissionStart: ({ missionId, save: next }) => {
        starts.push({ missionId, save: next });
        return next;
      },
    },
  });
  return { session, toasts, saves, starts };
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

test('the opening mission start writes gate9-called through the same path', () => {
  const save = freshSave();
  assert.equal(gate9State(save), 'unset');
  const { session, saves, starts } = harness(save);

  const result = session.start(GATE9_MISSION_ID);

  assert.deepEqual(result, { missionId: GATE9_MISSION_ID }, 'the opening mission starts');
  assert.equal(session.missionId, GATE9_MISSION_ID);
  assert.equal(starts.length, 1, 'the handoff went through the start callback');
  assert.equal(starts[0].missionId, GATE9_MISSION_ID);
  assert.equal(starts[0].save.world.story.flags[GATE9_CALLED], true, 'the callback received the called flag');
  assert.equal(gate9State(starts[0].save), 'called');
  assert.equal(gate9State(saves.at(-1)), 'called', 'the HUD received the same save');
  assert.equal(save.world.story.flags[GATE9_CALLED], undefined, 'the input save is untouched');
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
