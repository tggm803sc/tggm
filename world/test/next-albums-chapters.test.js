import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../src/world/story/next-albums-playable.json' with { type: 'json' };
import {
  applyNextAlbums, nextAlbumsBoard, nextAlbumsCanInteract, nextAlbumsScene,
  nextAlbumsUnlocked, NEXT_ALBUMS_DARK_DAYS_IDS,
} from '../src/world/story/next-albums-chapters.js';

const at = 125;
const missionIds = manifest.chapters.flatMap(chapter => chapter.missions.map(mission => mission.id));
const receipts = Object.fromEntries(NEXT_ALBUMS_DARK_DAYS_IDS.map(missionId => [missionId, { missionId }]));
const create = (cash = 200, unlocks = receipts) => ({
  profile: { id: 'jordan', cash, reputation: 0, xp: 32 },
  progress: { flags: ['original-quest'], xp: 32 },
  world: { darkDays: { receipts: unlocks }, career: { xp: 9 }, cooking: { meals: 1 } },
});
const reload = value => JSON.parse(JSON.stringify(value));
const track = (save, id, ctx = { inMission: false }) => applyNextAlbums(save, 'track', { id }, ctx, at);
const select = (save, id, override) => applyNextAlbums(save, 'select', { id }, {
  inMission: false, onFoot: true, reachable: true, sceneId: nextAlbumsScene(save)?.target.sceneId, ...override,
}, at);
const pass = reply => {
  assert.equal(reply.ok, true, reply.reason);
  return reload(reply.save);
};
function finish(save, id, second = false) {
  save = pass(track(save, id));
  save = pass(select(save, nextAlbumsScene(save).options[0].id));
  save = pass(select(save, nextAlbumsScene(save).options[second ? 1 : 0].id));
  const expected = nextAlbumsScene(save).branch;
  assert.equal(expected.stages.length, 2);
  const cash = save.profile.cash;
  save = pass(select(save, expected.stages[0][0]));
  assert.equal(save.profile.cash, cash);
  save = pass(select(save, expected.stages[1][0]));
  assert.equal(save.profile.cash, cash - (expected.cost ?? 0));
  assert.equal(nextAlbumsBoard(save).rows.find(row => row.id === id).receipt.effect.id, expected.effect[0]);
  return save;
}

test('requires every exact Dark Days receipt; extras, seven entries, or flags do not substitute', () => {
  const partial = { ...receipts, 'fake-extra': { missionId: 'fake-extra' } };
  delete partial.goals;
  const save = create(200, partial);
  save.progress.flags.push('goals', 'dark-days-complete');
  assert.equal(nextAlbumsUnlocked(save), false);
  assert.equal(nextAlbumsScene(save), null);
  assert.ok(nextAlbumsBoard(save).rows.every(row => row.state === 'locked'));
  assert.equal(track(save, 'dark-spirits').ok, false);
  assert.equal(nextAlbumsUnlocked(create(200, { ...receipts, goals: { missionId: 'uncorrelated' } })), false);
  assert.equal(nextAlbumsUnlocked(create()), true);
});

test('one title-inspired draft has six ordered missions, native venues, and two distinct multi-stage hooks each', () => {
  assert.equal(manifest.source, 'provisional-title-inspired-gameplay');
  assert.deepEqual(manifest.chapters.flatMap(chapter => chapter.missions.map(mission => mission.title)), [
    'Dark Spirits', 'Demons Never Die', 'Turn Your Demons 2 Diamonds', 'Superstar Status', 'Star & Money', 'Family Ties 2',
  ]);
  assert.equal(new Set(missionIds).size, 6);
  let save = create();
  const initial = nextAlbumsBoard(save);
  assert.equal(initial.total, 6);
  assert.equal(initial.completed, 0);
  assert.equal(track(save, 'superstar-status').ok, false);
  for (const id of missionIds) {
    save = finish(save, id);
    assert.equal(track(save, id).ok, false);
  }
  assert.equal(nextAlbumsBoard(save).completed, 6);
  assert.ok(nextAlbumsBoard(save).rows.every(row => row.state === 'complete'));
  assert.equal(nextAlbumsScene(save), null);
});

test('opposite paths persist their own consequences, which are shown in the next chapter verse', () => {
  let first = create();
  let second = create();
  for (const id of missionIds) {
    first = finish(first, id);
    second = finish(second, id, true);
    const progress1 = nextAlbumsBoard(first).rows.find(row => row.id === id).receipt;
    const progress2 = nextAlbumsBoard(second).rows.find(row => row.id === id).receipt;
    assert.notEqual(progress1.choice, progress2.choice);
    assert.notEqual(progress1.place, progress2.place);
    assert.notEqual(progress1.effect.id, progress2.effect.id);
  }
  assert.notEqual(first.profile.cash, second.profile.cash);
  let carry = finish(create(), 'dark-spirits', true);
  carry = pass(track(carry, 'demons-never-die'));
  assert.match(nextAlbumsScene(carry).line, /Carried forward: Listening room notes/);
});

test('only an on-foot nearby native point opens a cue, and stale or out-of-order cues cannot settle', () => {
  const saved = create();
  assert.equal(track(saved, 'dark-spirits', { inMission: true }).ok, false);
  let save = pass(track(saved, 'dark-spirits'));
  const point = nextAlbumsScene(save);
  assert.equal(point.target.sceneId, 'scene-venue-studio-808');
  assert.equal(nextAlbumsCanInteract(point, { sceneId: point.target.sceneId, inMission: false, onFoot: true, reachable: false }), false);
  for (const options of [{sceneId: 'scene-family-home'}, {onFoot: false}, {inMission: true}, {reachable: false}]) {
    assert.equal(select(save, 'mark-intro', options).ok, false);
  }
  assert.equal(select(save, 'file-take').ok, false);
  save = pass(select(save, 'mark-intro'));
  save = pass(select(save, 'keep-raw'));
  assert.equal(nextAlbumsScene(save).target.point.radius, 1.1);
  assert.equal(select(save, 'file-take').ok, false);
  save = pass(select(save, 'leaving-space'));
  assert.equal(select(save, 'leaving-space').ok, false);
  save = pass(select(save, 'file-take'));
  const copy = reload(save);
  assert.equal(select(save, 'file-take').ok, false);
  assert.deepEqual(save, copy);
  assert.deepEqual(save.world.career, saved.world.career);
  assert.deepEqual(save.world.cooking, saved.world.cooking);
  assert.deepEqual(save.world.darkDays, saved.world.darkDays);
  assert.deepEqual(save.progress.flags, saved.progress.flags);
});

test('a booking preserves the price across Continue, cannot overdraw or farm, and can be reconsidered before payment', () => {
  const prep = cash => {
    let save = finish(create(cash), 'dark-spirits');
    save = pass(track(save, 'demons-never-die'));
    save = pass(select(save, 'note-idea'));
    save = pass(select(save, 'booth-reset'));
    return pass(select(save, 'mark-revision'));
  };
  let save = prep(29);
  assert.equal(nextAlbumsBoard(save).scene.affordable, false);
  assert.equal(select(save, 'book-revision').ok, false);
  assert.equal(save.profile.cash, 29);
  save = pass(select(save, 'reconsider-hook'));
  save = pass(select(save, 'home-reset'));
  save = pass(select(save, 'sort-notes'));
  save = pass(select(save, 'save-home-plan'));
  assert.equal(save.profile.cash, 29);
  const funded = prep(30);
  assert.equal(nextAlbumsBoard(funded).scene.affordable, true);
  const booked = pass(select(funded, 'book-revision'));
  assert.equal(booked.profile.cash, 0);
  assert.equal(booked.world.nextAlbums.receipts['demons-never-die'].paid, 30);
  assert.equal(select(booked, 'book-revision').ok, false);
  assert.equal(track(booked, 'demons-never-die').ok, false);
});
