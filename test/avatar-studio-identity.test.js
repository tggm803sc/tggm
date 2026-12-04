/**
 * Character Studio 2026 — identity switch regression.
 *
 * The studio rendered Face, Body and Hair as tabs that said "switch identity
 * to access them", while the identity picker (`sourceRow`) was built and then
 * never mounted. Every player on the licensed Casual Man body hit three dead
 * tabs, and no test noticed because the picker's renderer was tested nowhere.
 *
 * The first test is deliberately structural: the bug was a missing mount, and
 * a model-only test would have passed while the defect shipped. The rest check
 * the behaviour that mount unlocks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { applyAvatarToSave, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { resolvePlayerIdentity } from '../src/world/game/identity-library.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const studioSource = readFileSync(path.join(here, '../src/world/ui/avatar-studio.js'), 'utf8');

test('the identity picker is mounted inside the studio sidebar', () => {
  const sidebarStart = studioSource.indexOf("class: 'w-studio-sidebar'");
  assert.ok(sidebarStart > 0, 'the studio sidebar was renamed; update this test with it');
  const sidebar = studioSource.slice(sidebarStart, studioSource.indexOf('w-studio-actions-row', sidebarStart));
  assert.match(
    sidebar,
    /sourceRow/,
    'sourceRow is built but never mounted in the sidebar, so no player can switch identity',
  );
  assert.match(sidebar, /w-studio-source/, 'the identity block has no container of its own');
});

test('the picker is rendered during studio init', () => {
  const calls = studioSource.match(/renderSource\(\)/g) || [];
  assert.ok(calls.length >= 2, `renderSource is defined but never called (${calls.length} occurrence)`);
});

test('choosing an identity updates the body source the controls gate on', () => {
  assert.match(studioSource, /preview\.identityId = id;/);
  assert.match(studioSource, /preview\.bodySource = next\.kind === 'procedural' \? 'procedural' : 'licensed';/);
});

test('Face, Body and Hair unlock only on the procedural body', () => {
  const gated = studioSource.match(/identity\.kind === 'procedural'/g) || [];
  assert.ok(gated.length >= 3, `expected the three control gates, found ${gated.length}`);
});

test('a Casual Man save still resolves to the licensed body', () => {
  const identity = resolvePlayerIdentity({ ...defaultAvatarConfig(), identityId: 'casual-man-cc0' });
  assert.equal(identity.id, 'casual-man-cc0');
  assert.notEqual(identity.kind, 'procedural', 'an existing save must not silently become the procedural body');
});

test('the Studio 2026 identity resolves to the procedural body', () => {
  const identity = resolvePlayerIdentity({ ...defaultAvatarConfig(), identityId: 'studio-2026' });
  assert.equal(identity.kind, 'procedural');
});

test('switching identity keeps the career and never silently rewrites it', () => {
  const save = {
    profile: {
      name: 'Buffy',
      cash: 1100,
      reputation: 12,
      xp: 340,
      avatar: { ...defaultAvatarConfig(), identityId: 'casual-man-cc0', name: 'Buffy' },
    },
    missions: { active: 'ch1-arrival', completed: ['intro'] },
    releases: [{ id: 'first-single', state: 'released' }],
  };
  const result = applyAvatarToSave(save, {
    ...save.profile.avatar,
    identityId: 'studio-2026',
    bodySource: 'procedural',
    hair: 'braids',
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.save.profile.cash, 1100);
  assert.equal(result.save.profile.reputation, 12);
  assert.deepEqual(result.save.missions, save.missions);
  assert.deepEqual(result.save.releases, save.releases);
  assert.equal(result.save.profile.avatar.identityId, 'studio-2026');
  assert.equal(result.save.profile.avatar.hair, 'braids');
});

test('cancel path leaves the stored avatar untouched', () => {
  // The studio edits a shallow copy and only writes on Save, so an abandoned
  // switch cannot replace a player's saved identity.
  assert.match(studioSource, /const preview = \{ \.\.\.defaultAvatarConfig\(\), \.\.\.\(avatar \|\| \{\}\) \};/);
});
