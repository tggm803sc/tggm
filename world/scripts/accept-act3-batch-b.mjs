import assert from 'node:assert/strict';
import { withAct3Game, QA_SAVE_KEY } from './act3-batch-b-browser-helpers.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EXOTIC_SHOWROOM } from '../src/world/game/exotic-showroom.js';
import { ACT3_CREW_CURBS } from '../src/world/act3-crew.js';

const entry = process.argv[2] || 'http://127.0.0.1:43839/world.html';
const career = page => page.evaluate(() => window.__TGG_WORLD__.save);
async function showroom({ page, button, tap, stage, resume }) {
  // Seed only fictional credits in this isolated QA career. Every transaction
  // under test still runs through the same confirm screens as a real player.
  await page.addInitScript(key => {
    if (sessionStorage.getItem('qa-showroom-funded')) return;
    const store = JSON.parse(localStorage.getItem(key) || 'null');
    if (!store?.slots?.[0]) return;
    store.slots[0].profile.cash = 175000;
    localStorage.setItem(key, JSON.stringify(store));
    sessionStorage.setItem('qa-showroom-funded', '1');
  }, QA_SAVE_KEY);
  await resume();
  const { x, z, sceneId, name } = EXOTIC_SHOWROOM;
  await stage(sceneId, x, z + 2.4, Math.PI);
  const marker = page.locator('.w-prompt-label').filter({ hasText: name });
  try { await marker.waitFor({ state: 'attached', timeout: 20000 });
    await page.waitForFunction(name => document.querySelector('.w-prompt:not(.hidden) .w-prompt-label')?.textContent.includes(name), name); }
  catch (error) {
    console.error('Showroom approach', await page.evaluate(() => ({
      pose: window.__TGG_WORLD__.session.debugPose(),
      prompt: document.querySelector('.w-prompt-label')?.textContent,
    })));
    throw error;
  }
  await page.keyboard.press('e', { delay: 120 });
  const dealer = page.getByRole('dialog', { name });
  await dealer.waitFor();
  const before = (await career(page)).profile.cash;
  assert.equal(before, 175000, 'Disposable dealer credits survived Continue.');
  await tap(button('Review purchase · Aster R', dealer));
  await tap(button('Confirm purchase', dealer));
  await page.waitForFunction(before => window.__TGG_WORLD__?.save?.profile?.cash === before - 48000, before);
  await tap(button('Wrap Studio', dealer));
  const finish = dealer.getByLabel('Wrap finish');
  const colors = dealer.getByLabel('Paint colour');
  await finish.selectOption('metallic');
  await colors.fill('#3d82b4');
  await tap(button('Review wrap', dealer));
  await tap(button('Confirm wrap', dealer));
  const tune = dealer.getByLabel('Drift setup');
  const tuneOptions = await tune.locator('option').evaluateAll(options => options.map(option => option.value));
  await tune.selectOption(tuneOptions.filter(Boolean).at(-1));
  await tap(button('Review tune', dealer));
  await tap(button('Confirm tune', dealer));
  await tap(button('Pink slips', dealer));
  await dealer.getByText(/Aster R/).first().waitFor();
  await tap(button('Close showroom', dealer));
  const garage = (await career(page)).world.garage;
  const purchased = garage.vehicles.find(item => item.paint === '#3d82b4');
  assert.equal(purchased?.wrap?.finish, 'metallic');
  assert.ok(purchased?.tuning?.drift && purchased.tuning.drift !== 'street');
  await resume();
  const restored = (await career(page)).world.garage;
  assert.deepEqual(restored.vehicles, garage.vehicles, 'Title, custom finish, and drift setup survive Continue.');
  console.log('PASS Uptown Exotics: purchase, metallic wrap, drift setup, stored title and Continue');
}

async function crew({ page, button, tap, stage, resume, phone }) {
  const selectPanel = async () => (await phone('Crew')).getByRole('region', { name: 'Tour crew' });
  const checkScene = id => page.waitForFunction(id => window.__TGG_WORLD__?.session?.debugPose()?.scene === id, id);
  const crewState = async () => (await career(page)).world.act3Crew;
  const { player, sceneId } = ACT3_CREW_CURBS.charlotte;
  await stage(sceneId, player.x, player.z, player.heading);
  let panel = await selectPanel();
  for (const title of ['Producer', 'Hype Man', 'Security']) {
    await tap(button('Recruit ' + title, panel));
    await button('Release ' + title, panel).waitFor();
  }
  await tap(button('Board · Charlotte to CLT', panel));
  await panel.getByRole('region', { name: 'Tour bus cabin' }).locator('[data-occupied=true]').last().waitFor();
  assert.equal(await panel.locator('[data-occupied=true]').count(), 4);
  await tap(button('Ride to next stop', panel));
  await page.waitForFunction(() => window.__TGG_WORLD__.save.world.act3Crew.ride.stop === 1);
  await resume();
  assert.equal((await crewState()).ride.stop, 1);
  panel = await selectPanel();
  assert.equal(await panel.locator('[data-occupied=true]').count(), 4);
  await tap(button('Ride to next stop', panel));
  await checkScene(ACT3_CREW_CURBS.clt.sceneId);
  panel = await selectPanel();
  await tap(button('Leave coach at arrival', panel));
  await button('Board · CLT to Studio 808', panel).waitFor();
  await tap(button('Board · CLT to Studio 808', panel));
  await tap(button('Ride to next stop', panel));
  await page.waitForFunction(() => window.__TGG_WORLD__.save.world.act3Crew.ride.stop === 1);
  await tap(button('Ride to next stop', panel));
  await checkScene(sceneId);
  panel = await selectPanel();
  await tap(button('Leave coach at arrival', panel));
  await tap(button('Close phone'));
  assert.equal((await crewState()).ride, null);

  await stage('scene-neighborhood', 54, 19.4, 0);
  const cypherPrompt = page.locator('.w-prompt-label').filter({ hasText: 'Chester Park Cypher' });
  await cypherPrompt.waitFor();
  await page.keyboard.press('e', { delay: 140 });
  const cypher = page.getByRole('dialog', { name: 'Chester Street Cypher' });
  await cypher.getByText(/Hype Man|Mic Monty/).waitFor();
  await cypher.getByText(/Security|Reese Gate/).waitFor();
  await tap(button('Leave cypher', cypher));

  await stage('scene-venue-studio-808', 0, -6.2, Math.PI);
  panel = await selectPanel();
  await tap(button('Start crew studio mission', panel));
  await page.waitForFunction(() => window.__TGG_WORLD__.save.world.act3Crew.studio.ready);
  await tap(button('Close phone'));
  // Supported entry opens the exact same recording console as the desk action.
  await page.evaluate(() => { void window.__TGG_WORLD__.studio(); });
  const desk = page.getByRole('dialog', { name: 'TGG Studio console' });
  await desk.waitFor();
  await tap(button('Record a vocal take', desk));
  await desk.getByRole('button', { name: /Stop.*(record|vocal)/i }).first().waitFor();
  await page.waitForTimeout(1300); // let the browser's synthetic mic produce samples
  await tap(button(/Stop.*(record|vocal)/i, desk));
  await desk.getByText(/Take recorded/).waitFor();
  await tap(button('Save session', desk));
  await desk.getByText(/Producer-reviewed quality: 82\/100/).waitFor();
  assert.equal((await crewState()).studio.lastQuality, 82);
  assert.equal((await crewState()).studio.ready, false);
  await resume();
  assert.equal((await crewState()).studio.lastQuality, 82);
  assert.deepEqual((await crewState()).roster, ['producer', 'hype', 'security']);
  console.log('PASS Crew: all three recruits, four seats, coach round trip, cypher support, Studio 808 quality and Continue');
}

const only = process.env.TGG_ACT3_QA_LANE;
if (!only || only === 'showroom') await withAct3Game(entry, showroom);
if (!only || only === 'crew') await withAct3Game(entry, crew, { fakeMicrophone: true });
if (!only || only === 'tour' || ['london', 'lagos'].includes(only)) {
  for (const [city, input, flight] of [['london', 'keyboard', 'commercial'], ['lagos', 'touch', 'charter']]) {
    if (['london', 'lagos'].includes(only) && city !== only) continue;
    const tour = spawnSync(process.execPath, [fileURLToPath(new URL('./check-world-tour.mjs', import.meta.url)), entry], {
      stdio: 'inherit',
      env: { ...process.env, TGG_TOUR_HUB: city, TGG_STADIUM_PROOF: input, TGG_TOUR_TEST_FLIGHT: flight, TGG_ASSERT_ACT3_QA: '1' },
    });
    if (tour.error) throw tour.error;
    assert.equal(tour.status, 0, city + ' full tour did not pass');
  }
}
