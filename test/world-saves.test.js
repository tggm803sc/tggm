import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SLOT_LIMIT,
  createCareerSave,
  deleteSave,
  loadSave,
  readSaveSlots,
  writeSave,
} from '../src/world/save.js';

function memoryStore() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function career(careerId, name, slot) {
  const created = createCareerSave({
    profile: {
      id: `p-${careerId}`,
      name,
      careerId,
      careerLabel: careerId,
      districtId: 'runway',
      cash: 1000,
      reputation: 10,
      xp: 0,
    },
  });
  assert.ok(created.ok, JSON.stringify(created));
  return { ...created.save, slot };
}

test('two careers keep their own slot, money, progress and story flags', () => {
  const storage = memoryStore();
  const producer = career('producer', 'Buffy', 'slot-1');
  const artist = career('artist', 'Encore Test', 'slot-2');
  artist.world.story.flags['vault-encore'] = true;
  artist.world.career = {
    careerId: 'artist',
    xp: 8,
    gigs: 1,
    lastWorkDay: null,
    sideDay: { 'vault-encore-slot': 1 },
    history: [],
  };
  assert.ok(writeSave(producer, storage).ok);
  assert.ok(writeSave(artist, storage).ok);

  const loadedProducer = loadSave('slot-1', storage).save;
  assert.equal(loadedProducer.profile.careerId, 'producer');
  assert.deepEqual(loadedProducer.world.story.flags, {}, 'the artist flag does not leak into the producer');
  assert.equal(loadedProducer.world.career.xp, 0);

  const loadedArtist = loadSave('slot-2', storage).save;
  assert.equal(loadedArtist.profile.careerId, 'artist');
  assert.equal(loadedArtist.world.story.flags['vault-encore'], true);
  assert.equal(loadedArtist.world.career.sideDay['vault-encore-slot'], 1);
  assert.equal(loadedArtist.world.career.xp, 8);

  // Paying the producer must not rewrite the artist slot.
  const paid = { ...loadedProducer, profile: { ...loadedProducer.profile, cash: 2000 } };
  assert.ok(writeSave(paid, storage).ok);
  assert.equal(loadSave('slot-1', storage).save.profile.cash, 2000);
  assert.equal(loadSave('slot-2', storage).save.profile.cash, 1000);
  assert.equal(readSaveSlots(storage).saves.length, 2);
});

test('deleting one career leaves the other slot untouched', () => {
  const storage = memoryStore();
  assert.ok(writeSave(career('producer', 'Buffy', 'slot-1'), storage).ok);
  assert.ok(writeSave(career('artist', 'Encore Test', 'slot-2'), storage).ok);

  const deleted = deleteSave('slot-1', storage);
  assert.ok(deleted.ok);
  assert.equal(deleted.saves.length, 1);
  assert.equal(loadSave('slot-2', storage).save.profile.careerId, 'artist');
  assert.deepEqual(readSaveSlots(storage).errors, []);
});

test('a stale tab cannot overwrite newer progress in slot-1', () => {
  const storage = memoryStore();
  const loaded = career('producer', 'Buffy', 'slot-1');
  assert.ok(writeSave(loaded, storage).ok);
  assert.equal(loadSave('slot-1', storage).save.revision, 1, 'the first write stamps revision 1');
  const staleTab = { ...loaded };

  const newer = loadSave('slot-1', storage).save;
  const paid = { ...newer, profile: { ...newer.profile, cash: 3000 } };
  assert.ok(writeSave(paid, storage).ok);
  assert.equal(loadSave('slot-1', storage).save.revision, 2);

  const refused = writeSave(staleTab, storage);
  assert.equal(refused.ok, false);
  assert.equal(refused.stale, true);
  assert.equal(loadSave('slot-1', storage).save.profile.cash, 3000, 'the newer career is intact');
  assert.equal(readSaveSlots(storage).saves.length, 1, 'the stale write changed no slot');

  // Starting a new career over slot-1 is deliberate, not a stale write.
  const replacement = { ...staleTab, profile: { ...staleTab.profile, cash: 4000 } };
  assert.ok(writeSave(replacement, storage, { force: true }).ok);
  const after = loadSave('slot-1', storage).save;
  assert.equal(after.profile.cash, 4000);
  assert.equal(after.revision, 3);
});

test('a rewritten save keeps writing after its own write', () => {
  const storage = memoryStore();
  const save = career('producer', 'Buffy', 'slot-1');
  const first = writeSave(save, storage);
  assert.ok(first.ok);
  save.revision = first.save.revision;
  const second = writeSave({ ...save, profile: { ...save.profile, cash: 2000 } }, storage);
  assert.ok(second.ok, 'the tab’s own earlier save is not stale');
  assert.equal(loadSave('slot-1', storage).save.profile.cash, 2000);
});

test('the save file keeps at most SLOT_LIMIT careers and never drops the first slots', () => {
  const storage = memoryStore();
  const slots = ['slot-1', 'slot-2', 'slot-3', 'slot-4'].map((slot, index) =>
    career(index % 2 ? 'artist' : 'producer', `Career ${index + 1}`, slot),
  );
  slots.forEach((save) => assert.ok(writeSave(save, storage).ok));

  const { saves } = readSaveSlots(storage);
  assert.equal(saves.length, SLOT_LIMIT);
  assert.deepEqual(saves.map((save) => save.slot), ['slot-1', 'slot-2', 'slot-3']);
  assert.equal(saves[0].profile.name, 'Career 1');
});
