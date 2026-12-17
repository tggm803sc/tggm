import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createCareerSave, readSaveSlots, SAVE_KEY, writeSave } from '../src/world/save.js';
import { applyMogulAction } from '../src/world/mogul-empire.js';
import { ownedGear } from '../src/world/life/producer.js';
import { readApartment } from '../src/world/life/apartments.js';
import { applyStorefrontAction, readStorefronts } from '../src/world/storefront-empire.js';
import {
  applyDynastyAction, clearDynastyActiveSave, dynastyMogulStatus, dynastyView,
  DYNASTY_ACTIVE_KEY, DYNASTY_LESSONS, DYNASTY_PROTEGES, loadDynastyActiveSave,
} from '../src/world/act3-dynasty.js';

function newStorage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, val) => data.set(key, String(val)),
    removeItem: key => data.delete(key),
  };
}

function original(now = 101) {
  const { profile } = createPlayerProfile({ avatar: defaultAvatarConfig({ name: 'Jordan' }),
    careerId: 'producer', backgroundId: 'graft', now });
  const { save } = createCareerSave({ profile, now });
  return save;
}

function earned(now = 101) {
  let save = original(now);
  save.profile.reputation = 12; // Career rep earned elsewhere.
  const artistId = 'echo-vale';
  const atHour = (day, hour, atStudioDesk = false) => ({ day, hour, at: now, atStudioDesk });
  function play(action, options, context) {
    const result = applyMogulAction(save, action, options, context);
    assert.ok(result.ok, result.reason);
    save = result.save;
  }
  play('scout', { artistId }, atHour(1, 18));
  play('sign', { artistId }, atHour(1, 18));
  play('reserve-studio', { artistId, day: 1, hour: 19 }, atHour(1, 18));
  play('master-session', { id: save.world.mogul.agenda[0].id }, atHour(1, 19, true));
  play('book-tour', { artistId, venueId: 'the-crown', day: 2 }, atHour(1, 21));
  play('settle-tour', { id: save.world.mogul.agenda[1].id }, atHour(2, 23));
  return save;
}

test('Mogul status is earned through real authored Label actions, not a display flag', () => {
  let save = original();
  save.profile.reputation = 99;
  save.world.story.flags.mogul = true;
  assert.equal(dynastyMogulStatus(save).earned, false);
  save = earned();
  assert.deepEqual(dynastyMogulStatus(save), { earned: true, mastered: true, arena: true, reputation: 22 });
  assert.equal(dynastyMogulStatus({ ...save, profile: { ...save.profile, reputation: 17 } }).earned, false);
  const bad = structuredClone(save);
  bad.world.mogul.agenda[1].paid.id = 'different-booking';
  assert.equal(dynastyMogulStatus(bad).arena, false);
});

test('confirmed New Game+ forks a real Chester slot without touching the source or copying earned cash', () => {
  const storage = newStorage();
  const parent = earned();
  parent.profile.cash = 87654;
  parent.progress.missionsCompleted.push('m1-01-deadline-gate-9');
  parent.world.story.flags.old = true;
  parent.world.day = 8;
  parent.world.garage.vehicles.push({ id: 'sports-coupe', paint: '#8f6423', tuning: { ecu: 'touring-ecu' } });
  parent.world.garage.activeVehicleId = 'sports-coupe';
  parent.world.life = {
    apartment: { lease: { unitId: '2b', nextDueDay: 22, paidTotal: 4300 }, keys: true, studio: true,
      movedIn: ['studio', 'neighbors'], rentPaid: [2], rentReceipts: [{ id: 'past' }], met: ['darius-cole'], furnitureRoom: { items: [{ id: 'desk' }] } },
    producer: { gear: ['laptop', 'midi', 'monitors'], beats: [{ id: 'retired' }], xp: 3000 },
    studioFurniture: { room: { items: [{ id: 'mixer' }] } },
    storefronts: { properties: { 'paper-lantern': { business: 'studio', purchaseDay: 1, paidThrough: 8, lifetime: 930, room: { items: [{ id: 'couch' }] } } } },
  };
  parent.releases = [{ id: 'old-album' }];
  parent.world.act3Stream = { oldRoyalty: 40000 };
  const originalStored = writeSave(parent, storage).save;
  const snapshot = JSON.stringify(readSaveSlots(storage).saves[0]);
  const premature = applyDynastyAction(originalStored, 'start', { protegeId: 'sol-rivers' }, { storage });
  assert.equal(premature.ok, false);
  assert.equal(readSaveSlots(storage).saves.length, 1);
  const created = applyDynastyAction(originalStored, 'start', { protegeId: 'sol-rivers', confirm: true }, { storage, now: 5000 });
  assert.equal(created.ok, true, created.reason);
  const { save } = created;
  assert.equal(save.slot, 'slot-2');
  assert.notEqual(save.profile.id, originalStored.profile.id);
  assert.equal(save.profile.name, 'Sol Rivers');
  assert.equal(save.profile.cash, 1100);
  assert.equal(save.world.entry.stage, 'chester');
  assert.equal(save.world.entry.origin.zip, '29706');
  assert.equal(save.world.garage.activeVehicleId, 'sports-coupe');
  assert.equal(save.world.garage.vehicles.at(-1).tuning.ecu, 'touring-ecu');
  assert.deepEqual(ownedGear(save).map(row => row.id), ['laptop', 'midi', 'monitors']);
  assert.deepEqual(save.world.life.producer.beats, []);
  assert.deepEqual(save.progress.missionsCompleted, []);
  assert.deepEqual(save.releases, []);
  assert.equal(save.world.mogul, undefined);
  assert.equal(save.world.act3Stream, undefined);
  assert.equal(readApartment(save).lease.unitId, '2b');
  assert.equal(readApartment(save).lease.nextDueDay, 15);
  assert.equal(readApartment(save).lease.paidTotal, 0);
  assert.equal(readApartment(save).keys, true);
  assert.equal(readApartment(save).studio, true);
  assert.deepEqual(readApartment(save).rentReceipts, []);
  assert.deepEqual(readApartment(save).met, []);
  assert.deepEqual(readApartment(save).furnitureRoom.items, [{ id: 'desk' }]);
  assert.deepEqual(save.world.life.studioFurniture.room.items, [{ id: 'mixer' }]);
  assert.deepEqual(readStorefronts(save)['paper-lantern'], {
    business: 'studio', purchaseDay: 1, paidThrough: 1, lifetime: 0, room: { items: [{ id: 'couch' }] },
  });
  assert.equal(applyStorefrontAction(save, 'collect', {}, { day: 1 }).ok, false, 'old rental income must not be claimable');
  const collected = applyStorefrontAction(save, 'collect', {}, { day: 2, now: 5001 });
  assert.equal(collected.amount, 155, 'new timeline earns once, on its own day');
  assert.equal(applyStorefrontAction(collected.save, 'collect', {}, { day: 2 }).ok, false);
  assert.equal(JSON.stringify(readSaveSlots(storage).saves[0]), snapshot);
  // Mutating inherited loadout does not alter the source save object either.
  save.world.garage.vehicles[1].tuning.ecu = 'changed';
  assert.equal(originalStored.world.garage.vehicles[1].tuning.ecu, 'touring-ecu');
  assert.equal(loadDynastyActiveSave(storage).save.slot, 'slot-2');
  assert.equal(dynastyView(originalStored, { storage }).link.name, 'Sol Rivers');
  assert.ok(!applyDynastyAction(originalStored, 'start', { protegeId: 'miles-ward', confirm: true }, { storage }).ok);
});

test('mentorship advances in ordered Chester sessions; switching preserves both exact slot documents', () => {
  const storage = newStorage();
  const parent = writeSave(earned(), storage).save;
  const choice = { protegeId: 'imani-cross', confirm: true };
  const chosen = applyDynastyAction(parent, 'start', choice, { storage, now: 2222 });
  assert.equal(chosen.ok, true, chosen.reason);
  let save = chosen.save;
  const first = DYNASTY_LESSONS[0];
  assert.equal(applyDynastyAction(save, 'mentor', { lessonId: first.id, choice: first.answer }, { storage, sceneId: 'scene-district' }).ok, false);
  assert.equal(applyDynastyAction(save, 'mentor', { lessonId: 'the-room', choice: 'headline' }, { storage, sceneId: 'scene-neighborhood' }).ok, false);
  assert.equal(applyDynastyAction(save, 'mentor', { lessonId: first.id, choice: 'rush' }, { storage, sceneId: 'scene-neighborhood' }).ok, false);
  const startCash = save.profile.cash;
  for (const lesson of DYNASTY_LESSONS) {
    const result = applyDynastyAction(save, 'mentor', { lessonId: lesson.id, choice: lesson.answer }, { storage, sceneId: 'scene-neighborhood', now: 4000 });
    assert.equal(result.ok, true, result.reason);
    save = writeSave(result.save, storage).save;
  }
  assert.equal(save.world.dynasty.graduatedAt, 4000);
  assert.equal(save.profile.xp, 120);
  assert.equal(save.profile.cash, startCash);
  assert.equal(loadDynastyActiveSave(storage).save.world.dynasty.completed.length, 3);
  assert.equal(applyDynastyAction(save, 'mentor', { lessonId: 'the-room', choice: 'headline' }, { storage, sceneId: 'scene-neighborhood' }).ok, false);
  const bytes = storage.getItem(SAVE_KEY);
  const returned = applyDynastyAction(save, 'switch', {}, { storage });
  assert.equal(returned.save.slot, 'slot-1');
  assert.deepEqual(returned.save, parent);
  assert.equal(loadDynastyActiveSave(storage).save.slot, 'slot-1');
  assert.equal(storage.getItem(SAVE_KEY), bytes);
  const resumed = applyDynastyAction(returned.save, 'switch', {}, { storage });
  assert.equal(resumed.save.profile.name, 'Imani Cross');
  assert.equal(resumed.save.world.dynasty.completed.length, 3);
});

test('full, stale or corrupt slots fail closed, and an occupied slot is not replaced', () => {
  const storage = newStorage();
  const parent = writeSave(earned(), storage).save;
  const older = parent;
  const fresh = writeSave(parent, storage).save;
  const input = { protegeId: DYNASTY_PROTEGES[2].id, confirm: true };
  assert.equal(applyDynastyAction(older, 'start', input, { storage }).ok, false);
  const occupied = writeSave({ ...original(201), slot: 'slot-2' }, storage).save;
  const third = applyDynastyAction(fresh, 'start', input, { storage });
  assert.equal(third.save.slot, 'slot-3');
  assert.deepEqual(readSaveSlots(storage).saves[1], occupied);
  const byteForByte = storage.getItem(SAVE_KEY);
  assert.equal(applyDynastyAction(fresh, 'start', input, { storage }).ok, false);
  assert.equal(storage.getItem(SAVE_KEY), byteForByte);
  const full = newStorage();
  const fullParent = writeSave(earned(), full).save;
  writeSave({ ...original(201), slot: 'slot-2' }, full);
  writeSave({ ...original(501), slot: 'slot-3' }, full);
  assert.match(applyDynastyAction(fullParent, 'start', input, { storage: full }).reason, /No unused career slot/);
  full.setItem(DYNASTY_ACTIVE_KEY, '{broken');
  assert.equal(loadDynastyActiveSave(full).save.slot, 'slot-1');
  assert.equal(clearDynastyActiveSave(full), true);
  full.setItem(SAVE_KEY, '{broken');
  assert.equal(applyDynastyAction(fullParent, 'start', input, { storage: full }).ok, false);
  assert.equal(full.getItem(SAVE_KEY), '{broken');
});
