/** One disposable approach to the Chester exit; after staging, real browser input only. */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const url=new URL(process.argv[2] || 'http://127.0.0.1:42020/world.html');
assert.match(url.href,/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
const out=process.env.TGG_EVIDENCE_DIR || 'artifacts/q020-missed-exit';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:800,height:500},serviceWorkers:'block'});
await page.route('**/*', route => new URL(route.request().url()).origin===url.origin ? route.continue() : route.abort());
const base=url.href;
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const drive=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
const scene=async()=>(await pose()).scene;
const prompt=()=>page.locator('.w-prompt-label').textContent();
const nav=()=>page.evaluate(()=>window.__TGG_WORLD__.session.guidance());
const down=async(key,predicate)=>{
  await page.keyboard.down(key);
  try {
    const deadline=Date.now()+60000;
    while(Date.now()<deadline){
      if(await predicate())return;
      await page.waitForTimeout(90);
    }
    throw new Error('Drive checkpoint not reached: '+JSON.stringify({car:await drive(),nav:await nav()}));
  }finally{await page.keyboard.up(key);}
};
async function createLife() {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Route QA');
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().dispatchEvent('click',{button:0});
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  if ((await pose()).scene !== "scene-family-home") throw new Error("New Life did not reach family home");
}

async function waitForSeatedDriver(label) {
  const deadline = Date.now() + 60000;
  let nextLog = Date.now() + 6000;
  let last;
  while (Date.now() < deadline) {
    last = await drive();
    if (last.canDrive && last.seat === 'driver') return last;
    if (Date.now() >= nextLog) {
      console.log('DRIVER WAIT', label, JSON.stringify({ vehicle: last, scene: await scene(), prompt: await prompt() }));
      nextLog = Date.now() + 6000;
    }
    await page.waitForTimeout(200);
  }
  throw new Error(label + ' failed to seat the driver: ' + JSON.stringify({ vehicle: last, scene: await scene(), prompt: await prompt() }));
}


try {
  await createLife();
  await page.evaluate(()=>{
    const {session:s,save}=window.__TGG_WORLD__;
    delete save.world.entry.starterGaragePending;
    s.syncSave(save);
    s.setJourney('chester');
    s.enterScene('scene-corridor');
    s.debugEnterVehicle('driver');
    s.debugDrive({x:29.4,z:168,speed:0,heading:Math.PI});
  });
  await waitForSeatedDriver('chester-exit');
  const before=await nav();
  assert.match(before.instruction,/Exit 78/);
  await down('w',async()=> (await drive()).z<=119);
  const missed=await nav();
  const missedPose=await drive();
  assert.equal(await scene(),'scene-corridor');
  assert.match(missed.instruction,/^Missed Exit 78/);
  assert.equal(missed.remaining,null);
  assert.deepEqual(missed.route,[]);
  assert.match(await prompt(),/^Missed Exit 78/);
  assert.doesNotMatch(await prompt(),/— to Chester/);
  await page.screenshot({path:join(out,'q020-missed-exit.png')});
  console.log('Q020 missed',JSON.stringify({missed,missedPose}));
  await down('s',async()=> (await drive()).z>=133);
  const recovered=await nav();
  const recoveredPose=await drive();
  assert.equal(await scene(),'scene-corridor');
  assert.doesNotMatch(recovered.instruction,/^Missed Exit 78/);
  assert.ok(recovered.route.length>=2);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:join(out,'q020-back-at-ramp-mouth.png')});
  await writeFile(join(out,'receipt.json'),JSON.stringify({before,missed,missedPose,recovered,recoveredPose,errors},null,2));
  console.log('Q020 PASS '+JSON.stringify({missedPose,recoveredPose}));
} finally { await browser.close(); }
