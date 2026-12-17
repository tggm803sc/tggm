import assert from 'node:assert/strict';
import { FESTIVAL_INPUTS, FESTIVAL_SONGS } from '../src/world/act3-festival.js';

export async function exerciseFestival({ page, openPhone, resume, seed }) {
  await openPhone('festival');
  assert.equal(await page.locator('[data-fest-open]').isEnabled(), false, 'A fresh career cannot headline without signed acts.');
  await seed({ world: { mogul: {
    roster: [
      { id: 'echo-vale', status: 'signed' },
      { id: 'marlo-flint', status: 'signed' },
      { id: 'june-circuit', status: 'scouted' },
    ],
  } } });
  await openPhone('festival');
  const baseline = await page.evaluate(() => ({ ...window.__TGG_WORLD__.save.profile }));
  const phone = page.getByRole('dialog', { name: 'Phone', exact: true });
  await phone.locator('select[data-fest-city]').selectOption('hollywood');
  await phone.locator('select[data-fest-artist="echo-vale"]').selectOption('foundry');
  await phone.locator('select[data-fest-artist="marlo-flint"]').selectOption('skyline');
  assert.equal(await phone.locator('[data-fest-artist="june-circuit"]').count(), 0, 'A scouted but unsigned artist is not bookable.');
  await phone.locator('select[data-fest-light]').selectOption('amber-gold');
  await phone.locator('select[data-fest-pyro]').selectOption('fountain');
  const render = phone.locator('.fest-preview');
  assert.equal(await render.getAttribute('data-fest-city'), 'hollywood');
  assert.equal(await render.getAttribute('data-fest-light'), 'amber-gold');
  assert.equal(await render.getAttribute('data-fest-effect'), 'fountain');
  await phone.locator('[data-fest-save]').click();
  await phone.locator('[data-fest-open]').click();
  const dialog = page.locator('dialog[data-fest-finale]');
  await dialog.waitFor({ state: 'visible' });
  await dialog.locator('[data-fest-assist]').check();
  async function perform(song, keyboard = false) {
    await dialog.locator('[data-fest-start]').click();
    for (const input of song.cues) {
      const prompt = dialog.locator('[data-fest-prompt][data-phase="live"]');
      await page.waitForFunction(input => document.querySelector('dialog[data-fest-finale] [data-phase="live"]')?.dataset.input === input, input);
      if (keyboard) await page.keyboard.press(FESTIVAL_INPUTS.find(row => row.id === input).key);
      else await dialog.locator(`[data-fest-response="${input}"]`).click();
      await prompt.waitFor({ state: 'hidden' });
    }
  }
  await perform(FESTIVAL_SONGS[0], true);
  await page.waitForFunction(() => window.__TGG_WORLD__.save.world.act3Festival?.active?.songs.length === 1);
  assert.match(await dialog.locator('[data-fest-start]').innerText(), /Start song 2/);
  await dialog.locator('[data-fest-close]').click();
  await dialog.waitFor({ state: 'hidden' });
  await resume();
  await openPhone('festival');
  assert.match(await phone.locator('[data-fest-open]').innerText(), /Resume/);
  await phone.locator('[data-fest-open]').click();
  await dialog.waitFor();
  await dialog.locator('[data-fest-assist]').check();
  assert.match(await dialog.locator('[data-fest-start]').innerText(), /Start song 2/);
  await perform(FESTIVAL_SONGS[1]);
  await perform(FESTIVAL_SONGS[2]);
  await dialog.locator('[data-fest-final-receipt]').waitFor();
  assert.match(await dialog.locator('[data-fest-final-receipt]').innerText(), /3 songs · 12\/12 cues · 100%/);
  await dialog.locator('[data-fest-close]').click();
  await resume();
  await openPhone('festival');
  const receipt = phone.locator('[data-fest-city-receipt="hollywood"]');
  await receipt.waitFor();
  assert.match(await receipt.innerText(), /3 songs · 12\/12 cues · 100%/);
  const result = await page.evaluate(() => {
    const { profile, world } = window.__TGG_WORLD__.save;
    return { profile, festival: world.act3Festival };
  });
  assert.equal(result.festival.active, null);
  assert.equal(result.festival.receipts.hollywood.songs.length, 3);
  assert.deepEqual(result.festival.receipts.hollywood.plan.lineup,
    [{ artistId: 'echo-vale', stageId: 'foundry' }, { artistId: 'marlo-flint', stageId: 'skyline' }]);
  assert.equal(result.profile.cash, baseline.cash);
  assert.equal(result.profile.reputation, baseline.reputation + 6);
  assert.equal(result.profile.xp, baseline.xp + 105);
  return 'Festival: two signed opening acts, custom Hollywood rig, three-song 12/12 finale, ordinary Continue between songs and after settlement, one reward.';
}
