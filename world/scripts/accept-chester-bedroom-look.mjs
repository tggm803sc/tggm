import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
const out=process.env.TGG_GRAPHICS_PROOF || 'artifacts/chester-bedroom-look';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const proofs=[];
try{
 for(const [name,port] of [['before',4184],['after',4185]]){
  const ctx=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
  const page=await ctx.newPage();
  page.setDefaultTimeout(30000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+'/world.html?mission-preview=digital-mindset',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>localStorage.setItem('tgg-world:saves:v1','bedroom-proof-do-not-touch'));
  const tap=name=>page.getByRole('button',{name}).first().click();
  await tap(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Jordan');
  await tap(/^continue$/i);await page.locator('.w-card-choice').first().click();
  await tap(/^continue$/i);await tap(/^continue$/i);
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await tap(/^continue$/i);await tap(/^start career$/i);
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugScene().sceneId==='scene-family-home',null,{timeout:90000});
  const prompt=page.locator('.w-prompt-label');
  await prompt.filter({hasText:/get out of bed/i}).waitFor();
  await page.keyboard.press('e');
  // Completion is recorded before the old bed proximity label disappears.
  await page.waitForFunction(()=>{
   const game=window.__TGG_WORLD__;
   return game?.save?.world?.entry?.movingDay?.done.includes('wake') &&
     game.session.debugPose().mode==='foot' && Math.abs(game.session.debugBody()?.rx ?? Infinity)<0.1;
  },null,{timeout:45000});
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.debugSetHour(11);s.debugObserve({x:-6.7,y:1.45,z:-2.44,tx:-5.01,ty:1.44,tz:-5.85});});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await page.screenshot({path:out+'/'+name+'.png',timeout:45000});
  const beforeCash=await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
  // Stage only the kitchen approach to isolate the original breakfast action.
  // This assertion is not a continuous physical walk from bedroom to kitchen.
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.debugObserve({});s.debugTeleport(7.2,3,0);});
  await prompt.filter({hasText:/breakfast|kitchen table/i}).waitFor();
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('breakfast'));
  const final=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,
    regular:localStorage.getItem('tgg-world:saves:v1'),scene:window.__TGG_WORLD__.session.debugScene().sceneId}));
  assert.equal(final.cash,beforeCash);
  assert.equal(final.regular,'bedroom-proof-do-not-touch');
  assert.equal(final.scene,'scene-family-home');
  assert.deepEqual(errors,[]);
  proofs.push({name,gotOutOfBed:true,breakfast:true,cash:final.cash,regularSaveUnchanged:true});
  console.log('PASS '+name+': wake, matched bedroom view, and original breakfast at the kitchen table (fixture stages approach)');
  await ctx.close();
 }
 await writeFile(out+'/result.json',JSON.stringify(proofs,null,2));
}finally{await browser.close();}
