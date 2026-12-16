import { localQaLaunchMode, protectLocalQaPage, stopLocalQaBrowser } from './local-qa-browser-guard.mjs';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
// Staged placement isolates checkout; purchase and save/reload use real game controls.
const base = process.argv[2] || 'http://127.0.0.1:4195/world.html';
const evidence = process.env.TGG_EVIDENCE_DIR || 'artifacts/chester-market-review';
await mkdir(evidence, {recursive:true});
const browser=await chromium.launch({...localQaLaunchMode(),args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
stopLocalQaBrowser(browser);
const touch = process.env.TGG_CHECKOUT_INPUT !== 'keyboard';
const viewport = touch ? {width:390,height:844} : {width:1280,height:720};
const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,...(process.env.TGG_QA_LOCAL_BATCH === '1' ? {serviceWorkers:'block'} : {})});
try {
  await protectLocalQaPage(page, base);
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Market QA');
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__),null,{timeout:90000});
  // QA placement isolates the actual shop. Buying and all checks use game UI/state.
  const cash=await page.evaluate(()=>{const w=window.__TGG_WORLD__;w.session.enterScene('scene-neighborhood',{spawn:{x:18,z:21.15,heading:0}});w.session.debugSetHour(12);return w.save.profile.cash;});
  await page.waitForFunction(()=>/shop at the checkout/i.test(document.querySelector('.w-prompt-label')?.textContent),null,{timeout:45000});
  const open = async () => {
    if (touch) await page.locator('.w-touch-btn.interact').tap();
    else await page.keyboard.press('KeyE');
  };
  await open();
  const dialog=page.getByRole('dialog',{name:'Chester Market'});
  const item=page.getByRole('button',{name:/Market sandwich.*8/i});
  await item.waitFor({state:'visible',timeout:45000});
  const sheet=await dialog.locator('.w-dialogue-stage').boundingBox();
  assert(sheet.width >= 250 && sheet.width <= 370 && sheet.height < viewport.height * .55, 'checkout obscures too much of the world');
  await dialog.getByText(/^Wallet /).waitFor({state:'visible'});
  await page.screenshot({path:join(evidence,touch ? 'chester-checkout-touch.png' : 'chester-checkout-keyboard.png')});
  if (touch) await item.tap();
  else {
    await page.keyboard.press('Shift+Tab');
    await page.waitForFunction(()=>document.activeElement?.textContent?.includes('Leave the counter'));
    await page.keyboard.press('Tab');
    await page.waitForFunction(()=>document.activeElement?.textContent?.includes('Market sandwich'));
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),cash);
    await open();
    await item.waitFor({state:'visible'});
    await page.keyboard.press('Enter');
  }
  await page.waitForFunction(c=>window.__TGG_WORLD__.save.profile.cash===c-8,cash,{timeout:45000});
  const stored=await page.evaluate(()=>window.__TGG_WORLD__.save.world.life.chesterGroceries);
  assert.equal(stored['market-sandwich'],1);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(c=>window.__TGG_WORLD__?.save?.profile?.cash===c-8 &&
    window.__TGG_WORLD__?.save?.world?.life?.chesterGroceries?.['market-sandwich']===1,cash,{timeout:45000});
  console.log(JSON.stringify({evidence:'QA placement, actual checkout and normal Continue after reload',input:touch ? 'emulated touch' : 'keyboard',charged:8,held:stored['market-sandwich'],persisted:true}));
} finally { await browser.close(); }
