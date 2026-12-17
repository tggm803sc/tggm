import assert from 'node:assert/strict';

export async function exerciseRaces({ page, openPhone, resume }) {
  const runtime = () => page.evaluate(() => {
    const save = window.__TGG_WORLD__.save;
    return { cash: save.profile.cash, name: save.profile.name, progress: save.progress,
      garage: save.world.garage, midnight: save.world.midnightRivals || null };
  });
  const enter = async () => {
    await openPhone('garage');
    await page.getByRole('button', { name: 'Open Exit 78 time trial' }).click();
    const dialog = page.getByRole('dialog', { name: 'I-77 / Exit 78' });
    await dialog.waitFor();
    await dialog.locator('canvas').waitFor();
    await dialog.getByText('Midnight Rivals · Pink Slip & Beat Slip').click();
    return dialog;
  };
  const review = async (dialog, kind, rival, stake) => {
    await dialog.getByLabel('Rival boss').selectOption(rival);
    await dialog.getByLabel('Wager type').selectOption(kind);
    await dialog.getByLabel('Eligible stake').selectOption(stake);
    await dialog.getByRole('button', { name: 'Review wager' }).click();
    const allow = dialog.getByRole('button', { name: 'Back up career & stage wager' });
    assert.equal(await allow.isEnabled(), false);
    return allow;
  };
  const stage = async (dialog, allow) => {
    await dialog.getByLabel('I understand the in-game stake and the result.').check();
    await allow.click();
    await dialog.getByText(/Career backup verified/).waitFor();
  };
  const startRolling = async (dialog) => {
    await page.keyboard.press('h');
    await dialog.getByText('Roll forward first · Then flash headlights').waitFor();
    await page.keyboard.down('ArrowUp');
    await dialog.getByText('Rolling pace · Flash headlights now').waitFor();
    await page.keyboard.press('h');
    await dialog.getByText(/Race .+ All three checkpoints/).waitFor();
  };
  // Seed an eligible painted spare in this disposable New Life, without
  // issuing a purchase or any of the race/settlement actions under test.
  await page.evaluate(() => window.__TGG_WORLD__.save.world.garage.vehicles.push({
    id: 'sports-coupe', name: 'Purple Test Vortex', plate: 'TEST', paint: '#8855bb', fuel: 92, condition: 100,
  }));
  const before = await runtime();
  assert.equal(before.midnight, null);
  let dialog = await enter();
  let allow = await review(dialog, 'stem', 'noir', 'jordan-midnight');
  await dialog.getByText(/Stake: Midnight Desk/).waitFor();
  await dialog.getByRole('button', { name: 'Cancel wager', exact: true }).click();
  assert.equal((await runtime()).midnight, null);
  allow = await review(dialog, 'stem', 'noir', 'jordan-midnight');
  await stage(dialog, allow);
  await startRolling(dialog);
  await dialog.getByText('Rival beaten. The prize was saved and your stake stayed yours.').waitFor();
  await page.keyboard.up('ArrowUp');
  await dialog.getByRole('button', { name: 'Return to Practice Trial' }).click();
  await dialog.getByText('Midnight Rivals · Pink Slip & Beat Slip').click();
  await dialog.getByRole('button', { name: 'Download latest pre-wager backup' }).waitFor();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download latest pre-wager backup' }).click();
  assert.equal((await download).suggestedFilename(), 'TGG-World-midnight-career-backup.json');

  allow = await review(dialog, 'car', 'relay', 'sports-coupe');
  await dialog.getByText(/Stake: Purple Test Vortex/).waitFor();
  await stage(dialog, allow);
  await startRolling(dialog);
  await page.keyboard.up('ArrowUp');
  await dialog.getByRole('button', { name: 'Back to Garage' }).click();
  await dialog.getByText(/Press Forfeit & leave to give up Purple Test Vortex/).waitFor();
  assert.ok((await runtime()).garage.vehicles.some(({ id }) => id === 'sports-coupe'));
  await dialog.getByRole('button', { name: 'Forfeit & leave' }).click();
  await dialog.waitFor({ state: 'hidden' });
  const after = await runtime();
  assert.deepEqual(after.midnight.results.map(({ outcome }) => outcome), ['won', 'lost']);
  assert.deepEqual(after.midnight.stems, ['jordan-midnight', 'noir-afterhours']);
  assert.ok(!after.garage.vehicles.some(({ id }) => id === 'sports-coupe'));
  assert.equal(after.garage.activeVehicleId, before.garage.activeVehicleId);
  assert.equal(after.cash, before.cash);
  assert.deepEqual(after.progress, before.progress);
  // Back up the pre-loss career separately from the persisted post-loss save.
  const backup = await page.evaluate(() => Object.keys(localStorage)
    .filter((key) => key.includes(':midnight-pre-wager:'))
    .map((key) => JSON.parse(localStorage.getItem(key)))
    .find(({ save }) => save.profile.name === window.__TGG_WORLD__.save.profile.name));
  assert.ok(backup.save.world.garage.vehicles.some(({ id }) => id === 'sports-coupe'));
  assert.equal(backup.save.world.midnightRivals.results.length, 1);
  await resume();
  const continued = await runtime();
  assert.deepEqual(continued.midnight, after.midnight);
  assert.deepEqual(continued.garage, after.garage);
  return 'BATCH_B_RIVAL_PASS rendered Exit 78 rolling flash, three gates, Beat Slip win, Pink Slip confirmed forfeit, cancel, backup download, Continue';
}
