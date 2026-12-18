import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { uiScaleFor } from '../src/world/display.js';

const url = new URL(process.argv[2]);
assert.equal(url.protocol, 'http:');
assert.equal(url.hostname, '127.0.0.1');
url.searchParams.set('qa', 'family-house');
const qaKey = 'tgg-world:qa:family-house:saves:v1';
const ordinary = 'ordinary-save-sentinel';
const viewports = [
  { label: 'TV', width: 1920, height: 1080, display: 'tv', touch: false },
  { label: 'Desktop', width: 1280, height: 720, display: 'desktop', touch: false },
  { label: 'Mobile', width: 390, height: 844, display: 'mobile', touch: true },
];
const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROME,
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  for (const view of viewports) {
    const {save} = createCareerSave({ profile:{ id:'clock-hud-qa', name:'Jordan', careerId:'producer', cash:1000 },stage:'chester' });
    const staged = withWorldPosition({ ...save,
      settings:{ ...save.settings, sound:false, profile:'mobile-low', displayProfile:'mobile', reducedMotion:true },
      world:{ ...save.world, day:3, hour:6.28, entry:{ ...save.world.entry, starterGaragePending:false } },
    }, { version:1,sceneId:'scene-neighborhood', mode:'foot',player:{x:21,y:0,z:10,heading:0},vehicle:null,seatId:null });
    const storage = new Map();
    assert.ok(writeSave(staged, { getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v) }).ok);
    const context = await browser.newContext({ viewport:view.touch ? {width:view.width,height:view.height} : {width:840,height:520},
      isMobile:view.touch,hasTouch:view.touch,deviceScaleFactor:view.touch?1:.65,
      reducedMotion:'reduce',serviceWorkers:'block',storageState:{ cookies:[],origins:[{
        origin:url.origin,localStorage:[{name:qaKey,value:storage.get(SAVE_KEY)},{name:SAVE_KEY,value:ordinary}],
      }] },
    });
    try {
      await context.route('**/*', route => {
        const target = new URL(route.request().url());
        return target.origin === url.origin || ['blob:','data:'].includes(target.protocol)
          ? route.continue() : route.abort();
      });
      await context.routeWebSocket('**/*', socket => socket.close());
      await context.addInitScript(() => { window.__TGG_GEO__ = false; });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (/WebGLProgram|VALIDATE_STATUS|context lost/i.test(message.text())) errors.push(message.text()); });
      page.setDefaultTimeout(70000);
      const resume = async () => {
        await page.goto(url.href,{ waitUntil:'domcontentloaded' });
        const button=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
        await button.waitFor();
        if (view.touch) await button.tap(); else await button.click();
        await page.waitForFunction(() => window.__TGG_WORLD__?.session?.sceneName === 'neighborhood', null, {polling:130});
        console.log(view.label, 'Chester scene loaded');
        await page.evaluate(() => {
          const session = window.__TGG_WORLD__.session;
          session.skipCinematic();
          session.applyProfile('mobile-low');
        });
        await page.locator('#world-loading').waitFor({state:'hidden'});
        await page.setViewportSize({width:view.width,height:view.height});
        // The software renderer stays low; test the actual HUD CSS for each
        // display profile without requesting that profile's expensive GPU tier.
        await page.evaluate(({display,scale}) => {
          document.body.dataset.worldDisplay = display;
          document.documentElement.style.setProperty('--w-ui-scale', String(scale));
        }, {display:view.display,scale:uiScaleFor(view.display)});
      };
      const pill = page.getByRole('group',{ name:'In-game clock',exact:true });
      console.log(view.label, 'opening stored Chester career');
      await resume();
      await pill.waitFor();
      assert.match(await pill.textContent(), /AM · DAWN/);
      const oldMinute = await pill.locator('time').getAttribute('datetime');
      await page.waitForFunction(old => document.querySelector('.w-city-clock time')?.dateTime !== old, oldMinute);
      const frame = await pill.evaluate(el => {
        const r=el.getBoundingClientRect();
        const overlaps=[];
        for (const other of document.querySelectorAll('.w-career-hud-rail,.w-hud-buttons,.w-objective-head,.w-objective-list,.w-decorate-house')) {
          const o=other.getBoundingClientRect();
          if(o.width&&o.height&&r.left<o.right&&r.right>o.left&&r.top<o.bottom&&r.bottom>o.top) overlaps.push(other.className);
        }
        return { inFrame:r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,overlaps };
      });
      assert.deepEqual(frame, { inFrame:true, overlaps:[] });
      console.log(view.label, 'live clock updated without overlap');
      // Control changes occur while the phone is open; the real city clock is
      // paused by the existing UX. This catches any hidden jump/reward skip.
      await page.getByRole('button',{name:/^Phone(?:,|$)/i}).first().click();
      await page.getByRole('button',{ name:'Clock',exact:true }).first().click();
      const app = page.getByRole('region',{name:'World clock'});
      const choice = app.getByRole('combobox',{name:'Sky preview'});
      const clock = () => page.evaluate(() => window.__TGG_WORLD__.session.clock());
      const visual = () => page.evaluate(() => {
        const {skyPreview,visualHour} = window.__TGG_WORLD__.session.debugState;
        return {skyPreview,visualHour};
      });
      const before = await clock();
      for(const [id,hour] of [['dawn',6.25],['noon',12],['sunset',18.5],['night',22]]){
        await choice.selectOption(id);
        await page.waitForFunction(id => window.__TGG_WORLD__.session.debugState.skyPreview===id,id);
        assert.deepEqual(await visual(),{skyPreview:id,visualHour:hour});
        assert.deepEqual(await clock(),before);
      }
      await choice.selectOption('live');
      const live = await visual();
      assert.equal(live.skyPreview, 'live');
      assert.ok(Math.abs(live.visualHour - before.hour) < 1e-9);
      console.log(view.label, 'phone presets verified');
      await page.getByRole('button',{name:'Close phone',exact:true}).click();
      await page.getByRole('button',{ name:'Pause',exact:true }).click();
      await page.getByRole('button',{ name:/Settings.*Display/ }).click();
      const settings=page.getByRole('dialog',{name:'Settings and accessibility'});
      const settingsBefore = await clock();
      await settings.getByRole('radiogroup',{ name:'Sky preview' }).getByRole('radio',{name:'Sunset',exact:true}).click();
      assert.deepEqual(await visual(),{skyPreview:'sunset',visualHour:18.5});
      assert.deepEqual(await clock(),settingsBefore);
      assert.equal(await page.evaluate(key => localStorage.getItem(key),SAVE_KEY),ordinary);
      if(view.label==='Desktop'){
        await resume();
        assert.deepEqual(await visual(),{skyPreview:'sunset',visualHour:18.5});
        assert.equal((await clock()).day,before.day);
      }
      assert.deepEqual(errors,[]);
      console.log(view.label, 'PASS: live minute, clear HUD, Clock and Settings previews, untouched career clock');
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
