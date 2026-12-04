/**
 * Character Studio 2026 — identity switch.
 *
 * The studio once built the identity picker into `sourceRow` and never mounted
 * it, so Face, Body and Hair were three tabs telling the player to switch to a
 * body the UI never offered. These tests exercise the real sidebar builder and
 * the real identity resolution — no regexes over the studio's source, so a
 * refactor cannot make them pass while the picker is unreachable.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { applyAvatarToSave, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { PLAYER_IDENTITY_OPTIONS, resolvePlayerIdentity } from '../src/world/game/identity-library.js';
import {
  SIDEBAR_SECTIONS,
  applyIdentity,
  buildSidebarSections,
  canEditRig,
  identitySection,
} from '../src/world/ui/studio-sidebar.js';

/** Minimal stand-in for the project's `h`, so the sidebar can be built without a DOM. */
const h = (tag, attrs = {}, ...children) => ({
  tag,
  attrs,
  children: children.flat(Infinity).filter((child) => child !== null && child !== undefined),
});

const SECTIONS = Object.fromEntries(
  SIDEBAR_SECTIONS.map((id) => [id, { section: id }]),
);

test('the sidebar mounts an identity section between the name and the tabs', () => {
  const nodes = buildSidebarSections(h, SECTIONS);
  assert.equal(nodes.length, SIDEBAR_SECTIONS.length);
  assert.equal(nodes[0], SECTIONS.name);
  assert.equal(nodes[1], SECTIONS.identity, 'identity must sit directly under the name field');
  assert.equal(nodes[2], SECTIONS.categories);
});

test('the identity section contains the picker row that was previously dropped', () => {
  const row = { picker: true };
  const note = { note: true };
  const section = identitySection(h, { sourceRow: row, sourceNote: note });
  assert.equal(section.attrs.class, 'w-studio-source');
  assert.ok(section.children.includes(row), 'the picker row is not inside the mounted section');
  assert.ok(section.children.includes(note));
});

test('a sidebar without the identity section refuses to build', () => {
  const withoutIdentity = { ...SECTIONS };
  delete withoutIdentity.identity;
  assert.throws(
    () => buildSidebarSections(h, withoutIdentity),
    /missing: identity/,
    'the builder should fail loudly when the switch is removed',
  );
});

test('an identity section without a picker row refuses to build', () => {
  assert.throws(() => identitySection(h, {}), /no row to mount/);
});

test('choosing an identity sets the body source the controls gate on', () => {
  const licensed = applyIdentity({ name: 'Buffy' }, 'casual-man-cc0', PLAYER_IDENTITY_OPTIONS);
  assert.equal(licensed.identityId, 'casual-man-cc0');
  assert.equal(licensed.bodySource, 'licensed');
  assert.equal(licensed.name, 'Buffy', 'switching identity must not drop other fields');

  const procedural = applyIdentity({}, 'studio-2026', PLAYER_IDENTITY_OPTIONS);
  assert.equal(procedural.identityId, 'studio-2026');
  assert.equal(procedural.bodySource, 'procedural');
});

test('an unknown identity is refused instead of silently substituted', () => {
  assert.throws(() => applyIdentity({}, 'not-a-body', PLAYER_IDENTITY_OPTIONS), /unknown identity/);
});

test('face, body and hair unlock only on the procedural body', () => {
  assert.equal(canEditRig(resolvePlayerIdentity({ identityId: 'studio-2026' })), true);
  assert.equal(canEditRig(resolvePlayerIdentity({ identityId: 'casual-man-cc0' })), false);
  assert.equal(canEditRig(resolvePlayerIdentity({ identityId: 'quaternius-male' })), false);
  assert.equal(canEditRig(null), false);
});

test('a Casual Man save still resolves to the licensed body', () => {
  const identity = resolvePlayerIdentity({ ...defaultAvatarConfig(), identityId: 'casual-man-cc0' });
  assert.equal(identity.id, 'casual-man-cc0');
  assert.notEqual(identity.kind, 'procedural', 'an existing save must not silently become the procedural body');
});

test('switching identity preserves the career', () => {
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
