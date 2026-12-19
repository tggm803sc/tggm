/** Matched native World renderer frames from isolated baseline and candidate. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [baseline, candidate, out] = process.argv.slice(2);
const roots = [baseline, candidate].map(value => new URL(value));
const vehicleId = process.env.TGG_PROOF_VEHICLE || 'family-sedan';
assert.ok(['family-sedan','suv'].includes(vehicleId), 'Use a built-in proof vehicle');
const tag = vehicleId === 'suv' ? 'summit' : 'horizon';
for (const root of roots) assert.equal(root.protocol + '//' + root.hostname, 'http://127.0.0.1');
await mkdir(out, {recursive: true});
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME && {executablePath: process.env.TGG_CHROME}),
  args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const summary = {};
try {
  for (const [index, root] of roots.entries()) {
    const label = index ? 'candidate' : 'baseline';
    const context = await browser.newContext({ viewport: {width:1000,height:665}, serviceWorkers:'block' });
    try {
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.origin === root.origin || ['data:','blob:'].includes(url.protocol) ? route.continue() : route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(90_000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(root.href, {waitUntil:'domcontentloaded'});
      const choose = name => page.getByRole('button',{name}).first().click();
      await choose(/^start a new life/i);
      await page.getByLabel('Character name').first().fill(tag+' wheel QA');
      await choose(/^continue$/i);
      await page.locator('.w-card-choice').first().click();
      await choose(/^continue$/i);
      await choose(/^continue$/i);
      await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
      await choose(/^continue$/i);
      await choose(/^start career$/i);
      await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Horizon'}).first().click();
      await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session));
      await page.evaluate(vehicle => {
        const {session} = window.__TGG_WORLD__;
        session.applyDisplayProfile('mobile-low',{silent:true});
        session.enterScene('scene-corridor');
        if (vehicle !== 'family-sedan') session.debugSetVehicleType(vehicle);
        session.debugEnterVehicle('driver');
        session.debugDrive({x:9.8,z:192,heading:0,speed:0});
      },vehicleId);
      await page.waitForFunction(() => window.__TGG_WORLD__.session.sceneName === 'corridor' &&
        window.__TGG_WORLD__.session.debugDriveState().canDrive);
      const read = () => page.evaluate(() => {
        const s = window.__TGG_WORLD__.session;
        const {sceneId,vehicle,van,instruments,perf,camera} = s.debugState;
        return {sceneId,vehicle,van,instruments,perf,camera,motion:s.vehicleMotion()};
      });
      const frames = {};
      for (const [period,hour] of [['day',15],['night',23]]) {
        const vantage = await page.evaluate(hour => {
          const s = window.__TGG_WORLD__.session;
          s.debugSetHour(hour);
          return s.debugObserve({x:12.27,y:1.21,z:195.16,tx:10.28,ty:0.70,tz:192.86});
        },hour);
        await page.evaluate(() => new Promise(resolve => {let n = 0;const step=()=>++n===5?resolve():requestAnimationFrame(step);requestAnimationFrame(step);}));
        const exposed = await read();
        assert.equal(exposed.sceneId,'scene-corridor');
        assert.equal(exposed.vehicle,vehicleId);
        assert.ok(Math.abs(exposed.van.x-9.8)<.02 && Math.abs(exposed.van.z-192)<.02);
        assert.ok(exposed.perf.drawCalls > 10);
        frames[period] = {...exposed,vantage};
        await page.screenshot({path:join(out,label+'-'+tag+'-'+period+'.png')});
      }
      if (index) {
        await page.evaluate(() => window.__TGG_WORLD__.session.debugSetVehicleCamera('cockpit'));
        const idle = await read();
        await page.keyboard.down('w');
        try { await page.waitForFunction(() => {
          const s=window.__TGG_WORLD__.session;
          return s.debugState.van.z>193 && s.debugState.instruments.speedKmh>=8 && s.vehicleMotion().spin>0.5;
        }); } finally { await page.keyboard.up('w'); }
        const drive = await read();
        assert.ok(drive.motion.spin > idle.motion.spin);
        await page.screenshot({path:join(out,'candidate-'+tag+'-drive.png')});
        await page.keyboard.down('s');
        try { await page.waitForFunction(() => {
          const state=window.__TGG_WORLD__.session.debugState;
          return state.instruments?.direction==='R' && state.van.speed<-.55;
        }); } finally { await page.keyboard.up('s'); }
        const reverse = await read();
        await page.screenshot({path:join(out,'candidate-'+tag+'-reverse.png')});
        frames.motion = {idle,drive,reverse};
      }
      assert.deepEqual(errors,[]);
      summary[label] = frames;
      console.log(label,'native '+tag+' stills captured');
    } finally { await context.close(); }
  }
  for (const period of ['day','night']) assert.deepEqual(summary.baseline[period].vantage,summary.candidate[period].vantage);
  await writeFile(join(out,tag+'-browser-receipt.json'),JSON.stringify(summary,null,2));
  console.log('TGG_'+tag.toUpperCase()+'_NATIVE_PROOF_PASS');
} finally { await browser.close(); }
