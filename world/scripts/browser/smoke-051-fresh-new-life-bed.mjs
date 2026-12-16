import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, out, mode = 'candidate'] = process.argv.slice(2);
assert.ok(url && out && ['baseline','candidate'].includes(mode), 'Usage: <localhost world.html> <evidence dir> [baseline|candidate]');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const prompt = page => page.waitForFunction(() => /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || ''));
const snap = page => page.evaluate(() => {
  const {session, save} = window.__TGG_WORLD__;
  return {body:session.debugBody(), pose:session.debugPose(), cinematic:session.cinematicActive,
    wake:save.world.entry.movingDay.done.filter(id => id === 'wake').length};
});
const ready = page => page.waitForFunction(() => {
  const w=window.__TGG_WORLD__;
  return w?.session?.debugPose().scene === 'scene-family-home' &&
    w.session.debugBody().visibleSkinnedMeshes > 0;
},null,{timeout:90000});
const standing = s => Math.abs(s.body.rx) < 0.01 && Math.abs(s.body.y) < 0.04 && !s.cinematic;
const lying = s => s.body.rx < -1.5 && s.body.bounds.min[1] >= 0.74 && s.body.bounds.min[1] < 0.88;

async function fresh(page) {
  const tap = (loc) => loc.first().tap();
  const next = () => tap(page.getByRole('button',{name:/^continue$/i}));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await tap(page.getByRole('button',{name:/^start a new life/i}));
  await page.getByLabel('Character name').first().fill('Wake Mobile QA');
  await next();
  await tap(page.locator('.w-card-choice'));
  await next(); await next();
  await tap(page.locator('.w-card-choice').filter({hasText:'Music Producer'}));
  await next();
  await tap(page.getByRole('button',{name:/^start career$/i}));
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await tap(page.locator('.w-menu-entry:not(.is-disabled)'));
  await ready(page);
  await prompt(page);
}

async function mobile() {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  page.setDefaultTimeout(65000);
  return page;
}


try {
 const page=await mobile(); const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await fresh(page);
 const first=await snap(page);
 assert.equal(first.wake,0);
 const photo=mode==='baseline'?'baseline-standing.png':'candidate-lying.png';
 await page.screenshot({path:join(out,photo)});
 const held=await snap(page);
 console.log('START '+mode+' '+JSON.stringify(held));
 if(mode==='baseline')assert.ok(standing(held));
 else {
   assert.equal(held.body.openingBed,'lying');assert.ok(lying(held));assert.equal(held.wake,0);
   assert.ok(held.body.bounds.max[2]-held.body.bounds.min[2]>held.body.bounds.max[1]-held.body.bounds.min[1]);
   await page.evaluate(()=>{ const observe=()=>{ const w=window.__TGG_WORLD__,b=w.session.debugBody();
     if(b.openingBed==='rising'&&b.rx> -1.48&&b.rx< -.15)window.riseEvidence={pitch:b.rx,wake:w.save.world.entry.movingDay.done.filter(x=>x==='wake').length};
     if(!window.riseEvidence)requestAnimationFrame(observe);}; requestAnimationFrame(observe); });
 }
 await page.locator('.w-touch-btn.interact').tap();
 await page.waitForFunction(()=>{const w=window.__TGG_WORLD__,b=w.session.debugBody();return w.save.world.entry.movingDay.done.includes('wake') && b.visible && Math.abs(b.rx)<.01 && !b.openingBed},null,{timeout:35000});
 const after=await snap(page);
 assert.equal(after.wake,1);assert.ok(standing(after));
 assert.equal(after.pose.player.x,first.pose.player.x);assert.equal(after.pose.player.z,first.pose.player.z);
 if(mode==='candidate'){
   const rise=await page.evaluate(()=>window.riseEvidence??null); assert.ok(rise); console.log('RISE '+JSON.stringify(rise));
   await page.screenshot({path:join(out,'candidate-standing.png')});
   await page.reload({waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:/^continue(?:\\s|$)/i}).first().tap();
   await ready(page);
   const resumed=await snap(page);
   assert.ok(standing(resumed));assert.equal(resumed.wake,1);assert.equal(resumed.body.openingBed,null);
   console.log('CONTINUE '+JSON.stringify(resumed));
 }
 assert.deepEqual(errors,[]);
 console.log('AFTER '+mode+' '+JSON.stringify(after));
} finally {await browser.close();}
