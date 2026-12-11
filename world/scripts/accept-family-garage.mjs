/** Garage-specific browser QA: starts staged at the marked approach, then
 * uses actual controls for the gate, parking, normal exit and reverse trip.
 * TGG_GARAGE_BASELINE=1 instead captures #400’s staged garage for comparison.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const base=process.argv[2] || 'http://127.0.0.1:4210/world.html';
const out=process.env.TGG_EVIDENCE_DIR || 'artifacts/garage-driving';
const touch=process.env.TGG_INPUT==='touch';
const baseline=process.env.TGG_GARAGE_BASELINE==='1';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:640,height:420},hasTouch:touch,isMobile:touch});
const cdp = await page.context().newCDPSession(page);
const held = new Set();
let previousPoints = [];

async function updateTouch() {
  const points = [];
  const x = (Number(held.has('d')) - Number(held.has('a')));
  const y = (Number(held.has('s')) - Number(held.has('w')));
  if (x || y) {
    const rect = await page.locator('.w-stick').boundingBox();
    const reach = rect.width * 0.42 / Math.hypot(x, y);
    points.push({ id: 1, x: rect.x + rect.width / 2 + x * reach, y: rect.y + rect.height / 2 + y * reach });
  }
  if (held.has('Space')) {
    const rect = await page.locator('.w-touch-btn.brake').boundingBox();
    points.push({ id: 2, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
  }
  if (!points.length && !previousPoints.length) return;
  const type = !points.length ? 'touchEnd' : !previousPoints.length ? 'touchStart' : 'touchMove';
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  previousPoints = points;
}
const controls = touch ? {
  async down(key) { held.add(key); await updateTouch(); },
  async up(key) { held.delete(key); await updateTouch(); },
  async press(key) {
    if (key === 'e') { await page.locator('.w-touch-btn.interact').tap(); return; }
    if (key === 'p') {
      const close = page.getByRole('button', { name: 'Close phone' });
      await (await close.isVisible() ? close : page.getByRole('button', { name: /^Phone(?:,|$)/ })).tap();
    }
  },
} : page.keyboard;
page.setDefaultTimeout(60000);
const write=(name)=>page.screenshot({path:join(out,name+'.png')});
const query=(fn)=>page.evaluate(fn);
const pose=()=>query(()=>window.__TGG_WORLD__.session.debugPose());
const drive=()=>query(()=>window.__TGG_WORLD__.session.debugDriveState());
const worldWhen=(condition,arg)=>page.waitForFunction(condition,arg,{timeout:60000});
const waitDrive=()=>worldWhen(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
const ax=baseline?12.68:12.2;
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Garage QA');
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
  await page.evaluate(({baseline,x})=>{
    const s=window.__TGG_WORLD__.session;
    s.enterScene(baseline?'scene-family-home':'scene-neighborhood');
    s.debugEnterVehicle('driver');
    s.debugDrive({x,z:baseline?4.36:13.8,heading:Math.PI});
  },{baseline,x:ax});
  await waitDrive();
  if (!baseline) {
    await write((touch?'touch':'keyboard')+'-street-approach');
    let heldForward=false;
    let entered=false;
    const until=Date.now()+90000;
    try {
      while (Date.now()<until) {
        const d=await drive();
        if (!entered && (await pose()).scene==='scene-family-home') {
          assert(d.canDrive && d.speed>0 && d.x>12 && d.x<12.5);
          entered=true;
        }
        if (entered && d.z<=4.05) break;
        // Feather accelerator through the two narrow doors; a wide-open
        // analog stick coasts too deep before a rendered brake frame.
        const want=d.speed<3.1;
        if (want!==heldForward) {
          await controls[want?'down':'up']('w');
          heldForward=want;
        }
        await page.waitForTimeout(50);
      }
    } finally {if (heldForward) await controls.up('w');}
    assert(entered,'the real driveway crossing never fired');
    await controls.down('Space');
    try {await worldWhen(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<0.08);}
    finally {await controls.up('Space');}
    assert.equal((await pose()).scene,'scene-family-home');
    const parked=await drive();
    assert(parked.z>=1.65 && parked.z<=4.5,'car must stop in the garage: '+JSON.stringify(parked));
    await write((touch?'touch':'keyboard')+'-parked');
  }
  await controls.press('e');
  await worldWhen(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
  const onFoot=await pose();
  await write(baseline?'before-400-staged-garage':(touch?'touch':'keyboard')+'-clear-exit');
  if (!baseline) {
    assert(onFoot.player.x<14.25 && onFoot.player.x>9.6,'player must stay inside after vehicle exit');
    await controls.press('e');
    await waitDrive();
    await controls.down('s');
    try {await worldWhen(()=>window.__TGG_WORLD__.session.sceneName==='neighborhood');}
    finally {await controls.up('s');}
    const state=await drive();
    assert(state.canDrive && state.speed<0,'reverse and driver should survive crossing');
    await write((touch?'touch':'keyboard')+'-back-on-main');
    console.log(JSON.stringify({input:touch?'emulated touch':'keyboard',stagedOnlyAtApproach:true,onFoot:onFoot.player,reverse:state}));
  } else {
    console.log(JSON.stringify({baseline:true,stagedPark:true,exit:onFoot.player}));
  }
} finally { await browser.close(); }
