import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIP_CATALOG, RETARGET_PROFILES, REVIEW_GATES, createShot, validateShot, approveShot, summarizeProduction, validateClipMetadata } from '../src/domain.js';
test('catalog mirrors the eight existing procedural TGG clips', () => {
  assert.deepEqual(CLIP_CATALOG.map((clip) => clip.id), ['idle','walk','run','wave','dance','cheer','jump','stretch']);
  assert.ok(CLIP_CATALOG.every((clip) => validateClipMetadata(clip).ok));
  assert.equal(CLIP_CATALOG.find((clip) => clip.id === 'jump').loop, false);
});
test('known retarget profiles match the existing TGG retarget module', () => {
  assert.deepEqual(RETARGET_PROFILES.map((profile) => profile.id), ['tgg','mixamo','unreal','blender']);
});
test('shot creation requires a title and character', () => {
  assert.throws(() => createShot({ name: 'Only a name' }), /required/);
  assert.throws(() => createShot({ character: 'Player' }), /required/);
  const shot = createShot({ name: 'Drive-in', character: 'Player', priority: 'Critical' }, () => 'shot-test');
  assert.equal(shot.id, 'shot-test'); assert.equal(shot.priority, 'Critical'); assert.equal(shot.status, 'In progress');
});
test('approval fails closed while any review gate or evidence is missing', () => {
  const shot = createShot({ name: 'Studio take', character: 'Maya' }, () => 'shot-review');
  assert.equal(validateShot(shot).ok, false); assert.equal(approveShot(shot).ok, false);
  shot.gates = Object.fromEntries(REVIEW_GATES.map((gate) => [gate.id, true]));
  assert.equal(approveShot(shot).ok, false, 'runtime/review evidence is mandatory');
  shot.evidence = { reviewCapture: 'review/take-01.png', runtimeBuild: 'build-123', performanceReport: 'evidence/performance.json', sourceCommit: 'abc1234' };
  const approved = approveShot(shot, '2026-12-05T00:00:00.000Z');
  assert.equal(approved.ok, true); assert.equal(approved.shot.status, 'Approved');
  assert.equal(approved.shot.approvedAt, '2026-12-05T00:00:00.000Z');
});
test('readiness is based on approved shots, not queue size', () => {
  const a = createShot({ name: 'A', character: 'Player' }, () => 'a');
  const b = createShot({ name: 'B', character: 'Maya' }, () => 'b'); b.status = 'Approved';
  assert.deepEqual(summarizeProduction([a,b]), { total: 2, active: 1, needsReview: 0, approved: 1, readiness: 50 });
  assert.equal(summarizeProduction([]).readiness, 0);
});
test('clip metadata rejects invalid duration and implicit loop state', () => {
  assert.equal(validateClipMetadata({ id: 'bad id', label: '', duration: 0, loop: null }).ok, false);
});

test('animation department and workspace map has stable coverage', async () => {
  const { ANIMATION_DEPARTMENTS, ANIMATION_WORKSPACES } = await import('../src/domain.js');
  assert.equal(ANIMATION_DEPARTMENTS.length, 12);
  assert.equal(ANIMATION_WORKSPACES.length, 10);
  assert.ok(ANIMATION_WORKSPACES.some((item) => item.id === 'mocap-review' && item.status === 'planned'));
  assert.ok(ANIMATION_WORKSPACES.some((item) => item.id === 'shot-sequence-planner' && item.status === 'active'));
});
