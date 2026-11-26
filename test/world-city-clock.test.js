/**
 * The city clock is one live value, not a field the save file keeps rewriting.
 *
 * Two bugs met here: every scene load reseeded the clock from the save, so
 * walking through a venue door rewound the hour to the last save point, and the
 * opportunity board then rolled for the *previous* night and stamped its posts
 * with it. The save only ever caught the clock at midnight, so a reload dropped
 * the player back to 00:00 as well.
 *
 * These tests drive a real session with an injected engine (Node has no WebGL
 * context) and the real opportunity layer, so they prove the wiring the player
 * actually touches: `loadScene` must not reseed, and the board must roll for the
 * live night.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createSession } from '../src/world/game/session.js';
import { ensureOpportunities, opportunityBoard, readOpportunities } from '../src/world/opportunities.js';
import { recordBookingPlayed, relationshipFor } from '../src/world/relationships.js';

const dom = installDom();
after(() => dom.restore());

const NIGHT = 3;

/** A DJ save reloaded at 03:30 on day 3, after two Vault nights with Rome. */
function savedAtMidnight() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Abel Cross' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({
    profile: { ...profile, cash: 4000, reputation: 12, xp: 900 },
    now: 20,
  });
  assert.equal(created.ok, true);
  let save = {
    ...created.save,
    world: {
      ...created.save.world,
      day: 3,
      hour: 3.5,
      career: { ...created.save.world.career, careerId: 'dj', xp: 24, gigs: 2 },
    },
  };
  // Two played nights at The Vault: Rome is Trusted, so his post is preferred.
  save = recordBookingPlayed(save, { npcId: 'rome-castellanos', venueId: 'the-vault', night: 1, at: 1 });
  save = recordBookingPlayed(save, { npcId: 'rome-castellanos', venueId: 'the-vault', night: 2, at: 2 });
  assert.equal(relationshipFor(save, 'rome-castellanos').trust, 2);
  // The board as the rewind left it: stamped with the night that had already run out.
  return ensureOpportunities(save, { day: 3, hour: 3.5, at: 3 }).save;
}

function stubEngine() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a0d14');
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

/** A session with the real opportunity board behind `onOpportunitySync`. */
function harness(save) {
  const syncs = [];
  const clockWrites = [];
  let current = save;
  const hud = {
    state: {},
    phoneOpen: false,
    dialogueOpen: false,
    paused: false,
    touchState: {},
    cancelDialogue() {},
    hideComplete() {},
    showToast() {},
    showTutorial() {},
    showSubtitle() {},
    setMission() {},
    setMissions() {},
    setContacts() {},
    setTimer() {},
    setSave(next) {
      if (next) current = next;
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
      onOpportunitySync: ({ day, hour }) => {
        syncs.push({ day, hour });
        const result = ensureOpportunities(current, { day, hour, at: 4 });
        if (result.changed) current = result.save;
        return current;
      },
      onWorldClock: ({ hour, day }) => {
        clockWrites.push({ hour, day });
        current = { ...current, world: { ...(current.world || {}), hour, day } };
        return current;
      },
      onExit() {},
    },
  });
  return { session, syncs, clockWrites, live: () => current };
}

test('re-entering a scene keeps the live clock instead of rewinding to the saved hour', () => {
  const { session } = harness(savedAtMidnight());

  session.start('free-roam');
  assert.equal(session.debugState.hour, 3.5, 'the session opens on the saved hour');
  assert.equal(session.debugState.day, 3);

  // The player works the evening; the clock is live, the save still says 03:30.
  session.debugSetHour(20.5);
  assert.equal(session.debugState.hour, 20.5);

  // The launch screen's destination route (and the phone's Go) both re-enter
  // through start(), which used to reseed the clock from the save.
  session.start('free-roam', { venueId: 'the-vault' });

  const after = session.debugState;
  assert.equal(after.hour, 20.5, 're-entry does not rewind the clock to the save point');
  assert.equal(after.day, 3, 'nor the day');
  assert.equal(after.venue, 'the-vault', 'the venue actually loaded');
});

test('the board rolls for the live night, not the night the save was stamped with', () => {
  const { session, syncs, live } = harness(savedAtMidnight());

  session.start('free-roam');
  assert.equal(readOpportunities(live()).day, 2, 'the stale save starts on the old board');

  session.debugSetHour(20.5);
  session.start('free-roam', { venueId: 'the-vault' });

  const last = syncs.at(-1);
  assert.equal(last.day, 3, 'the board sync carries the live day');
  assert.equal(last.hour, 20.5, 'the board sync carries the live hour');
  assert.equal(readOpportunities(live()).day, NIGHT, 'the board is stamped with the live night');

  const posts = readOpportunities(live()).offers;
  const livePosts = posts.filter((offer) => offer.status === 'open');
  assert.ok(livePosts.length >= 3, 'tonight has posts');
  assert.ok(
    livePosts.every((offer) => offer.id.startsWith(`opp-${NIGHT}-`)),
    'every open post belongs to the live night',
  );
  assert.ok(
    !posts.some((offer) => offer.status === 'open' && offer.id.startsWith('opp-2-')),
    'the old night is not resurrected as tonight',
  );

  // Rome is Trusted, so the live night posts his preferred rate.
  const board = opportunityBoard(live(), { day: 3, hour: 21 });
  const vault = [...board.open, ...board.active].find((offer) => offer.venueId === 'the-vault');
  assert.ok(vault, 'The Vault is on tonight’s board');
  assert.equal(vault.relationshipBonus, 0.1, 'the board reads the live standing');
  assert.equal(vault.pay, 352, 'the preferred rate is applied at roll time');
  assert.equal(vault.hostStanding, 'Trusted');
  assert.equal(vault.day, NIGHT, 'and it is stamped with the live night');
});
