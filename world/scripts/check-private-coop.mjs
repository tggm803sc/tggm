import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const [base, output]=process.argv.slice(2);
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const opt={viewport:{width:460,height:320}};
const host=await browser.newPage(opt), guest=await browser.newPage(opt);
for(const page of [host,guest])page.setDefaultTimeout(80000);
const record=(name,value)=>console.log(name,JSON.stringify(value));
const fail=(name,value)=>{throw Error(name+' '+value);};
async function createLife(page) {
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
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  const start = await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  record('life:start', { scene: start.scene, position: start.player, cash: await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash) });
  if (start.scene !== 'scene-family-home') fail('life:start', `expected family home, got ${start.scene}`);
}
try {
 await createLife(host);
 await createLife(guest);
 for(const page of [host,guest]){
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible()){await skip.click();await skip.waitFor({state:'hidden'});}
  await page.waitForFunction(()=>/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent??''),null,{timeout:60000});
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'),null,{timeout:60000});
  await page.locator('.w-coop-panel summary').click();
 }
 await host.getByRole('button',{name:'Create room'}).click();
 await host.waitForFunction(()=>document.querySelector('.w-coop-panel input').value.length===32,null,{timeout:15000});
 const code=await host.getByRole('textbox',{name:'Invite code'}).inputValue();
 await guest.getByRole('textbox',{name:'Invite code'}).fill(code);
 await guest.getByRole('button',{name:'Join room'}).click();
 const ghosts=page=>page.evaluate(()=>window.__TGG_WORLD__.session.debugCoopGuests());
 for(const page of [host,guest])await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCoopGuests().length===1,null,{timeout:40000});
 const start=(await ghosts(host))[0].x;
 await guest.locator('.w-coop-panel summary').click();
 await guest.locator('.w-game canvas').first().focus();
 await guest.keyboard.down('w');
 try{ await host.waitForFunction(x=>window.__TGG_WORLD__.session.debugCoopGuests()[0]?.x > x+0.65,start,{timeout:35000});}
 finally{await guest.keyboard.up('w');}
 const end=(await ghosts(host))[0].x;
 await host.screenshot({path:output});
 assert.ok(end>start+0.65,'keyboard movement reached the other real 3D game client');
 await guest.locator('.w-coop-panel summary').click();
 await guest.getByRole('button',{name:'Leave room'}).click();
 await host.waitForFunction(()=>window.__TGG_WORLD__.session.debugCoopGuests().length===0,null,{timeout:20000});
 record('TWO CLIENTS PASS',{start,end,leaveCleared:true});
} finally { await browser.close(); }
