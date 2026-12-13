import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, out, mode = 'candidate'] = process.argv.slice(2);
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

async function mobile(reducedMotion='no-preference', record = false) {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion,...(record ? {recordVideo:{dir:join(out,'raw'),size:{width:390,height:844}}} : {})});
  page.setDefaultTimeout(65000);
  return page;
}

try {
  const page=await mobile('no-preference', mode === 'candidate');
  const errors=[];
  page.on('pageerror',error => errors.push(error.message));
  await fresh(page);
  const initial=await snap(page);
  assert.equal(initial.wake,0);
  await page.screenshot({path:join(out,mode === 'baseline'?'baseline-standing.png':'01-before-act-lying.png')});
  if (mode === 'baseline') {
    assert.ok(standing(initial),'official baseline reproduces visible standing while wake is still incomplete');
    console.log('MOBILE_WAKE_BASELINE',JSON.stringify(initial));
  } else {
    console.log('MOBILE_WAKE_PRE_ACT',JSON.stringify(initial));
    assert.ok(lying(initial),'fresh visible licensed player is horizontal on the real mattress');
    await page.evaluate(() => {
      const expires = performance.now() + 30000;
      function observe() {
        const w=window.__TGG_WORLD__;
        if (w.session.cinematicActive) {
          const body=w.session.debugBody();
          if (body.rx > -1.47 && body.rx < -0.25) {
            window.__wakeRiseSample = { body, pose:w.session.debugPose(),
              wake:w.save.world.entry.movingDay.done.filter(id=>id==='wake').length };
            return;
          }
        }
        if (performance.now() < expires) requestAnimationFrame(observe);
      }
      requestAnimationFrame(observe);
    });
    await page.locator('.w-touch-btn.interact').tap();
    await page.waitForFunction(() => Boolean(window.__wakeRiseSample));
    console.log('MOBILE_WAKE_RISE',JSON.stringify(await page.evaluate(() => window.__wakeRiseSample)));
    // A compositor screenshot may land a frame later than the state sample.
    // Retain the continuous unseeked recording for exact visual rise stills.
    await page.waitForFunction(() => !window.__TGG_WORLD__.session.cinematicActive);
    await page.waitForFunction(() => !/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || ''));
    const after=await snap(page);
    await page.screenshot({path:join(out,'03-after-act-standing.png')});
    assert.ok(standing(after));
    assert.equal(after.wake,1);
    assert.equal(after.pose.player.x,initial.pose.player.x);
    assert.equal(after.pose.player.z,initial.pose.player.z);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().tap();
    await ready(page);
    const resumed=await snap(page);
    assert.ok(standing(resumed) && resumed.wake === 1,'Continue never restages bed');
    assert.deepEqual(errors,[]);
    await page.screenshot({path:join(out,'04-continue-standing.png')});
    console.log('MOBILE_WAKE_AFTER',JSON.stringify({after,resumed,actualFresh:true,actualAct:true,stagedCamera:false}));
    const video=page.video();
    await page.close();
    await video.saveAs(join(out,'02-actual-rise.webm'));
    await video.delete();

    const reduced=await mobile('reduce');
    await fresh(reduced);
    const lowStart=await snap(reduced);
    assert.ok(lying(lowStart) && lowStart.wake === 0);
    await reduced.locator('.w-touch-btn.interact').tap();
    await reduced.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'));
    const lowEnd=await snap(reduced);
    assert.ok(standing(lowEnd) && lowEnd.wake === 1);
    await reduced.screenshot({path:join(out,'05-reduced-motion-standing.png')});
    console.log('MOBILE_WAKE_REDUCED',JSON.stringify(lowEnd));
  }
} finally { await browser.close(); }
