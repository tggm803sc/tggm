import assert from 'node:assert/strict';

const key = 'tgg-world:qa:act3-batch-c:saves:v1';

export async function exerciseDynasty({ page, openPhone, resume, stage, seed, character, ready }) {
  const ui = page.locator('[data-act3-dynasty]');
  const mentor = (action) => ui.locator(`[data-dynasty-action="mentor-${action}"]`);
  const careerStore = () => page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)).slots, key);
  const current = () => page.evaluate(() => {
    const { save, session } = window.__TGG_WORLD__;
    return { save, inChester: session.digitalMindsetContext().inChester, onFoot: session.digitalMindsetContext().onFoot };
  });
  await openPhone('dynasty');
  await ui.getByText('TGG Mogul · legacy locked').waitFor();
  assert.equal(await ui.getByRole('button', { name: 'Start New Game+ in Chester' }).count(), 0);

  await seed({
    profile: { cash: 2100, reputation: 24 },
    world: {
      day: 8,
      mogul: {
        roster: [{ id: 'echo-vale', status: 'signed' }],
        releases: [{ id: 'echo-vale', title: 'Afterimage', artist: 'Echo Vale', motif: 'glass', source: 'label' }],
        agenda: [{ id: 'arena', kind: 'tour', space: 'the-crown', artistId: 'echo-vale',
          start: 44, end: 47, status: 'settled', paid: { id: 'arena', cash: 675 } }],
      },
      garage: { activeVehicleId: 'family-sedan', vehicles: [
        { id: 'family-sedan', name: 'Meridian Horizon', paint: null, condition: 100, fuel: 92 },
        { id: 'sports-coupe', name: 'Vortex GT', paint: '#8f6423', condition: 75, fuel: 53, tuning: { ecu: 'touring-ecu' } },
      ] },
      life: {
        apartment: { lease: { unitId: '2b', number: '2B', floor: 2, monthly: 860, nextDueDay: 27, paidTotal: 860 },
          keys: true, studio: true, movedIn: ['boxes', 'studio'], rentPaid: [1], rentReceipts: [{ id: 'past' }] },
        storefronts: { properties: { 'paper-lantern': { business: 'studio', purchaseDay: 1, paidThrough: 7, lifetime: 930 } } },
        producer: { gear: ['laptop', 'mic'], beats: [{ id: 'earlier-demo' }], xp: 1300 },
      },
    },
    progress: { missionsCompleted: ['m1-01-deadline-gate-9'] },
  });
  // Stage only the scene boundary; all downstream handoff/mentorship calls
  // come from the same in-phone buttons a player uses.
  await stage({ scene: 'scene-neighborhood' });
  await openPhone('dynasty');
  await ui.getByText('TGG Mogul · legacy unlocked').waitFor();
  const start = ui.getByRole('button', { name: 'Start New Game+ in Chester' });
  assert.equal(await start.isDisabled(), true, 'an unlocked gate is not permission to fork');
  await ui.getByLabel('Protégé').selectOption('sol-rivers');
  await ui.getByLabel('Confirm a separate New Game+ slot').check();
  await start.click();
  await ready('Sol Rivers');
  await page.waitForFunction(() => {
    const view = window.__TGG_WORLD__?.session?.digitalMindsetContext();
    return view?.inChester && view?.onFoot;
  });

  let { save, inChester } = await current();
  assert.ok(inChester);
  assert.equal(save.slot, 'slot-2');
  assert.equal(save.world.entry.origin.zip, '29706');
  assert.notEqual(save.profile.cash, 2100);
  assert.equal(save.world.life.apartment.lease.unitId, '2b');
  assert.equal(save.world.life.apartment.keys, true);
  assert.deepEqual(save.world.life.apartment.rentReceipts, []);
  assert.equal(save.world.life.storefronts.properties['paper-lantern'].business, 'studio');
  assert.equal(save.world.life.storefronts.properties['paper-lantern'].lifetime, 0);
  assert.equal(save.world.garage.vehicles.find(x => x.id === 'sports-coupe').paint, '#8f6423');
  assert.ok(save.world.life.producer.gear.includes('mic'));
  assert.deepEqual(save.world.life.producer.beats, []);
  assert.deepEqual(save.progress.missionsCompleted, []);
  assert.equal(save.world.mogul, undefined);

  const immutableOriginal = (await careerStore()).find(s => s.slot === 'slot-1');
  assert.equal(immutableOriginal.profile.name, character);
  assert.equal(immutableOriginal.profile.cash, 2100);
  assert.ok(immutableOriginal.world.mogul.agenda[0].paid);
  await openPhone('dynasty');
  await ui.getByText('Playing as Sol Rivers').waitFor();
  await ui.getByText('2 properties or leases · 2 vehicles · 2 pieces of studio gear').waitFor();
  await mentor('rush').click();
  assert.deepEqual((await current()).save.world.dynasty.completed, [], 'a wrong mentorship choice cannot advance');
  await mentor('listen').click();
  await ui.getByText('Know the credits').waitFor();
  await resume('Sol Rivers');
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.digitalMindsetContext().inChester);
  assert.deepEqual((await current()).save.world.dynasty.completed, ['the-demo']);
  await openPhone('dynasty');
  await mentor('credit').click();
  await mentor('headline').click();
  await ui.getByText('29706 mentorship complete').waitFor();
  assert.equal((await current()).save.profile.xp, 120);
  assert.deepEqual((await careerStore()).find(s => s.slot === 'slot-1'), immutableOriginal);

  await ui.getByRole('button', { name: 'Return to original career' }).click();
  await ready(character);
  ({ save } = await current());
  assert.equal(save.slot, 'slot-1');
  assert.ok(save.world.mogul.agenda[0].paid);
  assert.equal(save.world.dynasty, undefined);
  assert.equal(save.profile.cash, 2100);
  await resume(character);
  await openPhone('dynasty');
  await ui.getByRole('button', { name: 'Resume protégé career' }).click();
  await ready('Sol Rivers');
  ({ save } = await current());
  assert.equal(save.slot, 'slot-2');
  assert.equal(save.world.dynasty.completed.length, 3);
  assert.equal(save.profile.xp, 120);
  return 'Dynasty: locked until earned Mogul; confirmed separate slot, actual Chester 29706, carried lease/storefront/car/gear, ordered mentorship + ordinary Continue, protected original and resumed protégé.';
}
