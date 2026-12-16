import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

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
    .toLowerCase().includes(part), text);
  const interact = () => touch ? page.locator('.w-touch-btn.interact').tap() : page.keyboard.press('KeyE');
  const stage = (x,z,heading=0) => page.evaluate(([x,z,heading]) =>
    window.__TGG_WORLD__.session.enterScene('scene-apartments',{spawn:{x,z,heading}}), [x,z,heading]);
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
    await stage(-12.15,-10.2,Math.PI);
    await page.waitForFunction(() => window.__TGG_WORLD__.session.debugPose().player.z > -10.4);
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
    await page.screenshot({path:resolve(out,input.replace(' ','-')+'-'+name+'.png')});
    steps.push(name);
  }
  const reload = async () => {
    await page.reload({waitUntil:'domcontentloaded'});
    await click(/^continue(?:\s|$)/i);
    await gameReady();
  };

  await page.goto(url,{waitUntil:'domcontentloaded'});
  await click(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('2B Mailbox QA');
  await click(/^continue$/i);
  await activate(page.locator('.w-card-choice').first());
  await click(/^continue$/i);
  await click(/^continue$/i);
  await activate(page.locator('.w-card-choice').filter({hasText:'Music Producer'}));
  await click(/^continue$/i);
  await click(/^start career$/i);
  await activate(page.locator('.w-menu-entry:not(.is-disabled)').first());
  await gameReady();

  await approachMailbox();
  await check('non-tenant', 'Reserved for the 2B leaseholder.');

  // Stage only the location. The existing office must write the actual lease and keys.
  await stage(5.2,-9.9);
  await prompt('speak to the leasing office');
  await interact();
  await page.waitForFunction(() => window.__TGG_WORLD__.save.world.life?.apartment?.keys === true);
  assert.equal((await snapshot()).apartment.lease.unitId,'2b');

  await approachMailbox();
  await check('keys-held','You have the mailbox key.');
  await reload();
  await approachMailbox();
  await check('continue-keys-held','You have the mailbox key.');

  // The office normally signs and hands over keys together. Seed just that one
  // existing flag in the disposable saved slot, then exercise normal Continue.
  await page.evaluate(() => {
    const key = 'tgg-world:saves:v1';
    const envelope = JSON.parse(localStorage.getItem(key));
    if (envelope.slots.length !== 1 || envelope.slots[0].profile.name !== '2B Mailbox QA' ||
        envelope.slots[0].world.life.apartment.lease.unitId !== '2b') throw new Error('Wrong fixture');
    envelope.slots[0].world.life.apartment.keys = false;
    localStorage.setItem(key, JSON.stringify(envelope));
  });
  await reload();
  await approachMailbox();
  await check('continue-lease-without-key','Collect your keys at the leasing office.');
  const receipt = { result:'PASS', input, stepped:steps, writesFromMailbox:0,
    staged:['disposable apartment arrival','office location','keyless persisted fixture'],
    unverified:['physical Android','The-Studio','full drive to 721 East'] };
  await writeFile(resolve(out,input.replace(' ','-')+'-receipt.json'), JSON.stringify(receipt,null,2));
  console.log(JSON.stringify(receipt));
} finally { await browser.close(); }
