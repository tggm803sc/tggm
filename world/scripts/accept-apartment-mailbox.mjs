import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { collectKeys, signLease } from '../src/world/life/apartments.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url = process.argv[2] || 'http://127.0.0.1:4291/world.html';
const out = resolve(process.env.TGG_EVIDENCE_DIR || 'artifacts/apartment-mailbox');
const touch = process.env.TGG_MAILBOX_INPUT === 'touch';
const input = touch ? 'emulated touch' : 'keyboard';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
try {
  const page = await browser.newPage(touch
    ? { viewport:{width:390,height:844},hasTouch:true,isMobile:true }
    : { viewport:{width:1280,height:720} });
  page.setDefaultTimeout(55000);
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const activate = target => touch ? target.tap() : target.click();
  const button = name => page.getByRole('button',{name}).first();
  const click = name => activate(button(name));
  const prompt = text => page.waitForFunction(part => (document.querySelector('.w-prompt-label')?.textContent || '')
    .toLowerCase().includes(part), text, {timeout:25000});
  const interact = () => touch ? page.locator('.w-touch-btn.interact').tap() : page.keyboard.press('KeyE');
  const gameReady = () => page.waitForFunction(() => Boolean(window.__TGG_WORLD__),null,{timeout:90000});
  const snapshot = () => page.evaluate(() => {
    const {save} = window.__TGG_WORLD__;
    return {
      storage:localStorage.getItem('tgg-world:saves:v1'),
      cash:save.profile.cash, apartment:save.world.life?.apartment ?? null,
      car:save.world.garage, progress:save.progress,
    };
  });
  async function approachMailbox() {
    const move = async () => prompt('check mailbox 2b');
    if (touch) {
      const box = await page.locator('.w-stick').boundingBox();
      const x = box.x+box.width/2, y = box.y+box.height/2;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
      try {
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x,y:y-28}]});
        await move();
      } finally { await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); }
    } else {
      await page.keyboard.down('KeyW');
      try { await move(); } finally { await page.keyboard.up('KeyW'); }
    }
  }
  const steps = [];
  async function check(name, message) {
    const before = await snapshot();
    await prompt('check mailbox 2b');
    await interact();
    const toast = page.locator('.w-toast:not(.hidden)').filter({hasText:message});
    await toast.waitFor();
    assert.deepEqual(await snapshot(), before, 'mailbox interaction cannot alter the career or stored bytes');
    await page.screenshot({path:resolve(out,input.replace(' ','-')+'-'+name+'.png'),timeout:25000});
    steps.push(name);
    console.log('PASS '+input+' '+name);
  }
  // Create each fixture via the game's life/save APIs, then open normally
  // through Continue. No browser-global debug teleport, save, or lease calls.
  const career = createCareerSave({ profile:{ id:'qa-mailbox', name:'2B Mailbox QA',
    careerId:'producer', cash:2000 }, now:1 }).save;
  const leased = signLease(career,{unitId:'2b',firstKey:true,at:2});
  assert.ok(leased.ok);
  const keyed = collectKeys(leased.save,3);
  assert.ok(keyed.ok);
  async function continueFixture(save) {
    const placed = withWorldPosition(save, {
      version:1, sceneId:'scene-apartments', mode:'foot',
      player:{x:-12.15,y:0,z:-10.2,heading:Math.PI}, vehicle:null,
    });
    // An already-open game saves on unload. Seed this newer disposable
    // revision through the normal writer so the old page cannot restore its
    // stale fixture when the browser reloads.
    const current = await page.evaluate(key => localStorage.getItem(key),SAVE_KEY);
    const memory = new Map([[SAVE_KEY,current]]);
    const written = writeSave(placed,{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},{force:true});
    assert.ok(written.ok);
    await page.evaluate(([key,value]) => localStorage.setItem(key,value),[SAVE_KEY,memory.get(SAVE_KEY)]);
    await page.reload({waitUntil:'domcontentloaded',timeout:35000});
    await click(/^continue(?:\s|$)/i);
    await gameReady();
    const continuePose = await page.evaluate(() => window.__TGG_WORLD__.session.debugPose().player);
    assert.ok(Math.hypot(continuePose.x + 12.15, continuePose.z + 10.2) < 0.4, 'real Continue restored lobby pose: ' + JSON.stringify(continuePose));
  }

  await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});
  for (const [name, fixture, message] of [
    ['continue-non-tenant', career, 'Reserved for the 2B leaseholder.'],
    ['continue-lease-without-key', leased.save, 'Collect your keys at the leasing office.'],
    ['continue-keys-held', keyed.save, 'You have the mailbox key.'],
  ]) {
    await continueFixture(fixture);
    await approachMailbox();
    await check(name,message);
  }
  const receipt = { result:'PASS', input, stepped:steps, writesFromMailbox:0,
    staged:['exact normal-save lobby position','guest, keyless and keyed fixtures from game APIs'],
    unverified:['physical Android','The-Studio','full drive to 721 East'] };
  await writeFile(resolve(out,input.replace(' ','-')+'-receipt.json'), JSON.stringify(receipt,null,2));
  console.log(JSON.stringify(receipt));
} finally { await browser.close(); }
