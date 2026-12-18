/**
 * The performance budget has to be one object the player-facing debug hooks and
 * the adaptive path both read, not a second opinion computed beside the render
 * audit. These tests boot a real session on the headless engine and check the
 * wiring: `debugState().budget` exists, it carries the five measured counters,
 * and its render counters are the same ones `debugRenderAudit()` reports.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCrowd } from '../src/world/game/crowd-figures.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();
after(() => dom.restore());

function careerSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Abel Cross' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  return created.save;
}

test('debugState carries the measured budget', () => {
  const { session } = createHeadlessSession({
    dom,
    save: careerSave(),
    callbacks: { onExit() {} },
  });
  session.start('free-roam');

  const state = session.debugState;
  const budget = state.budget;
  assert.ok(budget, 'debugState exposes the budget object');
  assert.deepEqual(
    Object.keys(budget.measured).sort(),
    ['actors', 'drawCalls', 'mixers', 'textures', 'triangles'],
    'every counter the adaptive path reads is present',
  );
  Object.values(budget.measured).forEach((value) => {
    assert.equal(Number.isFinite(value), true, 'counters are numbers, never NaN');
  });
  assert.equal(budget.profile, 'mobile', 'the budget names the profile it was measured on');
  assert.equal(budget.status, 'warming', 'a headless session has no measured window yet');
  assert.equal(budget.baseline, null, 'and no baseline to be over');
});

test('the budget and the render audit report the same renderer counters', () => {
  const { session } = createHeadlessSession({
    dom,
    save: careerSave(),
    callbacks: { onExit() {} },
  });
  session.start('free-roam');

  const budget = session.debugState.budget;
  const audit = session.debugRenderAudit();
  assert.equal(budget.measured.drawCalls, audit.calls, 'draw calls come from one source');
  assert.equal(budget.measured.triangles, audit.triangles);
  assert.equal(budget.measured.textures, audit.textures);
});

test('the session registers the actors and mixers it actually drives', () => {
  const { session } = createHeadlessSession({
    dom,
    save: careerSave(),
    callbacks: { onExit() {} },
  });
  session.start('free-roam');

  const state = session.debugState;
  // The NPC hosts are among the actors, and a figure that plays a clip owns a
  // mixer: both counts come from the systems, never from a guess.
  assert.ok(state.budget.measured.actors >= state.npcs, `actors (${state.budget.measured.actors}) cover the ${state.npcs} NPC hosts`);
  assert.ok(state.budget.measured.mixers >= 0);
  assert.ok(state.budget.measured.mixers <= state.budget.measured.actors, 'no figure is counted twice');
});

test('street crowd facial features are opaque 3D geometry in one instanced draw', () => {
  const crowd = createCrowd({ count: 4 });
  try {
    const faces = crowd.meshes.filter((mesh) => mesh.name === 'crowd-sculpted-features');
    assert.equal(faces.length, 1);
    const face = faces[0];
    assert.equal(face.isInstancedMesh, true);
    assert.equal(face.material.transparent, false);
    assert.equal(face.material.map, null);
    assert.equal(face.material.vertexColors, true);
    face.geometry.computeBoundingBox();
    assert.ok(face.geometry.boundingBox.max.z > face.geometry.boundingBox.min.z);
    crowd.setVisible(4);
    assert.equal(face.count, 4);
  } finally {
    for (const mesh of crowd.meshes) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
});

test('the opening mission renders Tariq through the Studio character rig', () => {
  const { session, engine } = createHeadlessSession({ dom, save: careerSave(), callbacks: { onExit() {} } });
  try {
    session.start('m1-01-deadline-gate-9');
    const namedCast = engine.scene.children.filter((node) => node.userData.castCharacterId === 'tariq-vaughn');
    assert.equal(namedCast.length, 1);
    assert.ok(namedCast[0].userData.rig.studio.face);
    assert.equal(namedCast[0].name, 'studio-character-male-hoodie');
  } finally {
    session.destroy();
  }
});
