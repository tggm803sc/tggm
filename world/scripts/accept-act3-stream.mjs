import assert from 'node:assert/strict';

export async function exerciseStream({ page, openPhone, resume, stage, seed }) {
  const panel = page.locator('[data-act3-stream]');
  const listeners = panel.locator('[data-stream-listeners]');
  const viewers = panel.locator('[data-stream-viewers]');
  const liveCounts = () => Promise.all([listeners.textContent(), viewers.textContent()]);
  const enterApp = async () => {
    await openPhone('home');
    await page.getByRole('button', { name:'TGG Stream', exact:true }).click();
    await panel.getByRole('heading', { name:'TGG Stream', exact:true }).waitFor();
  };
  const track = (id, title, day, rate) => ({ id, title, status:'released', percent:100,
    release:{ day, channel:rate === 100 ? 'independent' : 'northside', rate }, revenue:{ gross:0, paid:0, days:0 } });
  const wallet = () => page.evaluate(() => window.__TGG_WORLD__.save.profile.cash);
  const feature = () => page.evaluate(() => window.__TGG_WORLD__.save.world.act3Stream);

  // Read through the actual launcher on a fresh world before fixture setup.
  await enterApp();
  assert.deepEqual(await liveCounts(), ['0 listening now', '0 watching now']);
  await panel.getByText('Release a track from Records to promote it.').waitFor();
  await page.getByRole('button', { name:'Close phone', exact:true }).click();

  // An accomplished career is a reproducible prerequisite, not a simulated
  // result. The player still navigates, promotes, and crosses midnight.
  const master1 = track('master-one', 'Concrete Choir', 1, 100);
  const master2 = track('master-two', 'Later Night', 190, 50);
  const clip = { id:'director-stream-test', title:'Porch Storyboard', durationMs:5600 };
  await seed({ world:{
    day:224, hour:20,
    music: { tracks:[master1, master2, { id:'master-private', title:'Vault Only', status:'unreleased' }], count:3 },
    act2Gram:{ clips:[clip] },
    act3Stream:{ settledWeek:31, lifetimePaid:0, boosts:[], firstSeen:[{ clipId:clip.id, day:221 }], ledger:[] },
  } });
  await enterApp();
  await panel.getByRole('region', { name:'Plaque milestones' }).getByText('Concrete Choir · Diamond', { exact:true }).waitFor();
  await panel.getByRole('region', { name:'Plaque milestones' }).getByText('Later Night · Platinum', { exact:true }).waitFor();
  assert.equal(await panel.getByText('Vault Only', { exact:true }).count(), 0);
  await panel.getByRole('region', { name:'Video charts' }).getByText(/Porch Storyboard/).waitFor();
  const oldCounts = await liveCounts();
  assert.ok(oldCounts.every(text => Number(text.split(' ')[0].replaceAll(',', '')) > 0));
  await page.waitForFunction(before => document.querySelector('[data-stream-listeners]')?.textContent !== before, oldCounts[0], { polling:250, timeout:35_000 });
  assert.equal((await feature()).settledWeek, 31, 'Live metrics never settle payouts.');

  const moneyBefore = await wallet();
  await panel.getByLabel('Released track', { exact:true }).selectOption(master1.id);
  await panel.getByLabel('Published Gram clip', { exact:true }).selectOption(clip.id);
  await panel.getByRole('button', { name:'Promote on TGG Gram', exact:true }).click();
  await panel.getByText('Concrete Choir · Boost live through day 226', { exact:true }).waitFor();
  assert.equal((await feature()).boosts.length, 1);
  assert.equal(await wallet(), moneyBefore, 'Promotion uses the clip, not the wallet.');
  assert.equal(await panel.getByRole('button', { name:'Promote on TGG Gram', exact:true }).count(), 0, 'One boost per clip.');

  await page.getByRole('button', { name:'Close phone', exact:true }).click();
  await stage({ hour:23.92 });
  // Let normal game-time carry the career into the next city week, rather than
  // setting the day or constructing the receipt in browser setup.
  await page.waitForFunction(() => window.__TGG_WORLD__?.save?.world?.act3Stream?.settledWeek === 32, undefined, { timeout:45_000 });
  const paid = await feature();
  const cashAfter = await wallet();
  assert.equal(paid.ledger.length, 1);
  assert.equal(paid.ledger[0].week, 32);
  assert.ok(paid.ledger[0].credits > 0);
  assert.ok(cashAfter >= moneyBefore + paid.ledger[0].credits);

  await resume();
  await enterApp();
  const weekly = panel.getByRole('region', { name:'Weekly payouts' });
  await weekly.getByText(new RegExp('Week 32 · \\+' + paid.ledger[0].credits + ' career credits')).waitFor();
  await panel.getByText('Concrete Choir · Boost live through day 226', { exact:true }).waitFor();
  await weekly.getByRole('button', { name:'Check weekly payout', exact:true }).click();
  await weekly.getByRole('status').getByText('No new weekly streaming payout is due.', { exact:true }).waitFor();
  assert.equal(await wallet(), cashAfter, 'Continue and checking the already-paid week do not pay twice.');
  assert.deepEqual((await feature()).ledger, paid.ledger);
  return { stream:{ realPhoneLauncher:true, noCatalogueState:true, musicAndVideoCharts:true, liveCounts:true,
    plaques:['Diamond','Platinum'], gramBoostPersistent:true, weeklyCityWeek:32, paidCredits:paid.ledger[0].credits, replayPaidTwice:false } };
}
