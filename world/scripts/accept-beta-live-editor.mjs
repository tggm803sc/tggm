import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const address = process.argv[2] || 'http://127.0.0.1:4187/game-studio/index.html';
const browser = await chromium.launch({
  args: ['--single-process', '--no-zygote', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 820 } });
page.setDefaultTimeout(45000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(() => {
  if (window !== window.top) return;
  const feed = window.__tggQASceneFeed = { blocked: false, dropped: 0, seen: 0, confirmedInputs: [] };
  // Observe only authoritative game replies from the actual disposable iframe.
  // Register before the room listener so the test can interrupt scene heartbeats.
  window.addEventListener('message', event => {
    const frame = document.querySelector('iframe[title="TGG World beta gameplay"]');
    const src=frame?.getAttribute('src');
    if(!src || event.source!==frame.contentWindow || event.origin!==location.origin ||
        event.data?.scope!=='tgg-beta-room-v1' ||
        event.data.token!==new URL(src,location.href).searchParams.get('beta-room'))return;
    if(event.data.kind==='input'&&event.data.armed===true)feed.confirmedInputs.push(event.data.key);
    if(event.data.kind!=='scene')return;
    if(!feed.blocked){feed.seen++;return;}
    feed.dropped++;
    event.stopImmediatePropagation();
  }, true);
});
try {
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'beta-room-must-not-touch'));
  await page.getByRole('button', { name: 'Open disposable game' }).click();
  const game = page.frameLocator('iframe[title="TGG World beta gameplay"]');
  await game.getByRole('button', { name: /^start a new life/i }).evaluate(x => x.click());
  const click = name => game.getByRole('button', { name }).first().evaluate(x => x.click());
  await game.getByLabel('Character name').fill('Beta Room QA');
  await click(/^continue$/i);
  await game.locator('.w-card-choice').first().evaluate(x => x.click());
  await click(/^continue$/i);
  await click(/^continue$/i);
  await game.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).evaluate(x => x.click());
  await click(/^continue$/i);
  await click(/^start career$/i);
  await game.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await game.locator('.w-menu-entry:not(.is-disabled)').first().evaluate(x => x.click());

  await game.locator('body').evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-corridor'));
  const before = await game.locator('body').evaluate(() => ({url:location.href, pos:window.__TGG_WORLD__.session.betaReadout(), save:localStorage.getItem('tgg-world:saves:v1')}));
  const approval = page.getByRole('checkbox', { name:'Auto-approve game control for this room' });
  const stop = page.getByRole('button', { name:'Take back controls' });
  const guides = page.locator('[data-exit-guides]');
  await page.getByText(/^Your controls · scene-corridor/).waitFor();
  assert.equal(await guides.evaluate(el => el.inert), true, 'live editor tools wait for an approved handoff');
  await page.getByRole('button', { name:'Hand over game controls' }).click();
  await page.getByText(/^Handoff active \(Studio controls only\) · scene-corridor/).waitFor();
  assert.equal(await guides.evaluate(el => el.inert), false);
  await page.getByRole('button', {name:'Compare with haze'}).click();
  await page.getByText('Haze comparison applied live.', {exact:true}).waitFor();
  await page.getByRole('button', {name:'Show clearer signs'}).click();
  await page.getByText('Clearer signs applied live.', {exact:true}).waitFor();
  for (const [button, message] of [
    ['Taller roadside pines', 'Roadside pines changed live.'],
    ['Cooler streetlamps', 'Streetlamps changed live.'],
    ['Brick-colored store', 'Store facade changed live.'],
    ['Free-flow traffic', 'Free-flow traffic applied.'],
    ['Busy traffic', 'Busy traffic applied.'],
    ['Original traffic', 'Original traffic restored.'],
    ['Reset live edits', 'Original graphics restored.'],
  ]) {
    await page.getByRole('button', {name:button}).click();
    await page.getByText(message, {exact:true}).waitFor();
  }
  await page.getByText('Building & road layout', {exact:true}).click();
  const tile = page.getByRole('button', {name:'Drag storefront onto the map'});
  const placementMap = page.getByRole('group',{name:'Studio Builder placement map'});
  // Keep the source and destination in the same viewport throughout a native
  // HTML drag. Chromium can require a second move inside the drop target.
  await placementMap.scrollIntoViewIfNeeded();
  const source = await tile.boundingBox();
  const target = await placementMap.boundingBox();
  assert.ok(source && target, 'visible storefront tile and placement map');
  const dx = target.x + target.width * .5;
  const dy = target.y + target.height * .4;
  assert.ok(source.y + source.height / 2 >= 0 && dy < 820, 'drag path fits the test viewport');
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(dx - 8, dy, {steps:12});
  await page.mouse.move(dx, dy, {steps:3});
  await page.mouse.up();
  await page.getByText('Building placed in preview.', {exact:true}).waitFor();
  await page.locator('[data-model-marker]:visible').waitFor();
  await page.getByRole('button', {name:'Place or move building'}).click();
  await page.getByText('Building placed in preview.', {exact:true}).waitFor();
  await page.getByRole('button', {name:'Preview road sketch'}).click();
  await page.getByText('Road sketch updated in preview.', {exact:true}).waitFor();
  await page.getByLabel('Scene version name').fill('Rock Hill QA');
  await page.getByRole('button', {name:'Save scene version'}).click();
  await page.getByText('Scene version saved on this browser.', {exact:true}).waitFor();
  await page.getByRole('button', {name:'Clear layout preview'}).click();
  await page.getByText('Layout preview cleared.', {exact:true}).waitFor();
  await page.getByLabel('Saved scene versions').selectOption({label:'Rock Hill QA'});
  await page.getByRole('button', {name:'Load scene version'}).click();
  await page.getByText('Scene version restored in preview.', {exact:true}).waitFor();
  await page.getByRole('button', {name:'Build Rock Hill starter layout'}).click();
  await page.getByText('Rock Hill starter layout built.', {exact:true}).waitFor();
  await page.getByLabel('Building X', {exact:true}).fill('-75');
  await page.getByText('Layout updated automatically.', {exact:true}).waitFor();
  await page.getByRole('button', {name:'Clear layout preview'}).click();
  await page.getByText('Layout preview cleared.', {exact:true}).waitFor();
  await page.getByRole('button', {name:'Restore latest automatic copy'}).click();
  await page.getByText('Automatic layout copy restored.', {exact:true}).waitFor();
  assert.equal(await page.getByLabel('Building X', {exact:true}).inputValue(), '-75');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tgg-world:qa:builder:layout-versions:v1')));
  assert.ok(JSON.stringify(saved).includes('Rock Hill QA'));
  const after = await game.locator('body').evaluate(() => ({url:location.href, pos:window.__TGG_WORLD__.session.betaReadout(), save:localStorage.getItem('tgg-world:saves:v1')}));
  assert.equal(after.pos.scene,'scene-corridor');
  assert.deepEqual(after,before);
  assert.equal(await approval.isChecked(), false);
  await stop.click();
  assert.equal(await approval.isChecked(), false);
  // A new heartbeat from the actual game must not silently re-arm after stop.
  await page.getByText(/^Your controls · scene-corridor/).waitFor();
  assert.equal(await stop.isDisabled(), true);
  assert.equal(await page.getByRole('button', { name:'Forward', exact:true }).isDisabled(), true);
  assert.equal(await guides.evaluate(el => el.inert), true);
  await approval.check();
  await page.getByText(/^Handoff active \(Studio controls only\) · scene-corridor/).waitFor();
  const toggleSceneFeed = async blocked => {
    await page.evaluate(blocked => {
      const feed = window.__tggQASceneFeed;
      feed.dropped = 0;
      feed.blocked = blocked;
    }, blocked);
    if (blocked) {
      await page.waitForFunction(() => window.__tggQASceneFeed.dropped > 0, null, {timeout:10000});
    }
  };
  const forward=page.getByRole('button',{name:'Forward',exact:true});
  const keyboard=page.getByRole('button',{name:'Focus TGG Keyboard'});
  const mousePad=page.getByRole('button',{name:'TGG Mouse drag pad'});
  const noInput=async()=>{
    await page.getByText(/^Your controls · scene-corridor/).waitFor();
    assert.equal(await approval.isChecked(),false,'feed loss clears auto-approval');
    for(const control of [forward,keyboard,mousePad])assert.equal(await control.isDisabled(),true);
    const state=await page.evaluate(()=>({seen:window.__tggQASceneFeed.seen,inputs:window.__tggQASceneFeed.confirmedInputs.length}));
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(prior=>window.__tggQASceneFeed.seen>prior,state.seen);
    assert.equal(await page.evaluate(()=>window.__tggQASceneFeed.confirmedInputs.length),state.inputs,'view-only sends no action accepted by the game');
  };
  await toggleSceneFeed(true);
  await page.getByText('Game feed paused · waiting to reconnect', {exact:true}).waitFor();
  for(const control of [forward,keyboard,mousePad])assert.equal(await control.isDisabled(),true);
  await toggleSceneFeed(false);
  await noInput();
  await page.getByRole('button',{name:'Hand over game controls'}).click();
  await page.getByText(/^Handoff active \(Studio controls only\) · scene-corridor/).waitFor();
  assert.equal(await keyboard.isEnabled(),true);
  assert.equal(await mousePad.isEnabled(),true);
  const beforeAction=await page.evaluate(()=>window.__tggQASceneFeed.confirmedInputs.length);
  const getFoot=()=>game.locator('body').evaluate(()=>window.__TGG_WORLD__.session.debugFoot());
  await page.waitForFunction(()=>document.querySelector('iframe[title="TGG World beta gameplay"]')
    .contentWindow.__TGG_WORLD__.session.debugFoot().grounded);
  const start=await getFoot();
  await keyboard.focus();
  await page.keyboard.down('ArrowUp');
  try {
    await page.waitForFunction(prior=>window.__tggQASceneFeed.confirmedInputs.slice(prior).includes('w'),beforeAction);
    await page.waitForFunction(prior=>{
      const foot=document.querySelector('iframe[title="TGG World beta gameplay"]').contentWindow.__TGG_WORLD__.session.debugFoot();
      return foot.grounded&&Math.hypot(foot.x-prior.x,foot.z-prior.z)>.12;
    },start,{timeout:7_000});
    await stop.click();
  }finally{await page.keyboard.up('ArrowUp');}

  const heartbeat=async()=>{
    const previous=await page.evaluate(()=>window.__tggQASceneFeed.seen);
    await page.waitForFunction(prior=>window.__tggQASceneFeed.seen>prior,previous);
  };
  await noInput();
  const settled=await getFoot();
  await heartbeat();
  const afterTakeBack=await getFoot();
  assert.ok(settled.grounded&&afterTakeBack.grounded);
  assert.ok(Math.hypot(afterTakeBack.x-settled.x,afterTakeBack.z-settled.z)<=.02,'grounded character stays stopped after Take Back');
  console.log('PASS: allowed keyboard input moved the actual game character; after Take Back the grounded pose stayed stationary.');

  await page.getByRole('button',{name:'Hand over game controls'}).click();
  await page.getByText(/^Handoff active \(Studio controls only\) · scene-corridor/).waitFor();
  await toggleSceneFeed(true);
  await page.getByText('Game feed paused · waiting to reconnect', {exact:true}).waitFor();
  await toggleSceneFeed(false);
  await noInput();
  assert.equal(await game.locator('body').evaluate(() => location.href),before.url);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),before.save);
  console.log('PASS: both real scene reconnects remained view-only; only a fresh game-confirmed handoff allowed the game to acknowledge an allowlisted keyboard action.');
  await page.getByRole('button', { name:'End test session' }).click();
  assert.equal(await page.locator('[data-beta-auto-grant]').evaluate(x => x.checked), false);
  assert.equal(await page.getByRole('button', { name:'Open disposable game' }).isEnabled(), true);
  console.log('PASS: game-only auto-approval is opt-in and clears on Take Back or End Test Session.');
  assert.deepEqual(errors,[]);
  console.log('PASS: real embedded game acknowledged all live editor tools, reset, and layout-version restore; scene, URL and live-save sentinel unchanged.');
} finally { await browser.close(); }
