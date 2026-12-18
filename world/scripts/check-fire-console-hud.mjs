/** Drive a real car from an isolated I-77 restore in each display class. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address, out = '../.proof/fire-hud', only] = process.argv.slice(2);
const url = new URL(address);
assert.ok(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname));
const fixtures = [
  ['desktop', 1280, 720, false], ['tv', 1920, 1080, false], ['portrait', 390, 844, true],
  ['landscape', 844, 390, true],
];
assert.ok(!only || fixtures.some(([name]) => name === only));
await mkdir(out, { recursive: true });
const chromiumArgs = ['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ executablePath: process.env.TGG_CHROME, args: chromiumArgs });
const overlap = (a,b) => Math.min(a.right,b.right) - Math.max(a.left,b.left) > 1 &&
  Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > 1;
const sentry = 'normal career untouched';

try {
  for (const [name, width, height, mobile] of fixtures) {
    if (only && only !== name) continue;
    const raw = createCareerSave({profile:{id:'fire-console-qa',name:'Jordan',careerId:'music-producer',cash:2600},
      stage:'chester',vehicleId:'family-sedan'}).save;
    raw.world.entry.starterGaragePending = false;
    raw.settings = {...raw.settings,displayProfile:name === 'tv' ? 'auto' : 'performance',profile:'mobile',touchControls:true,sound:false};
    const pose = { x: 9.8, z: 192, heading: 0 };
    const save = withWorldPosition(raw,{version:1,sceneId:'scene-corridor',mode:'vehicle',player:{...pose,y:0},
      vehicle:{...pose,id:'family-sedan'},seatId:'driver'});
    const store = new Map();
    assert.ok(writeSave(save,{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}).ok);
    const context = await browser.newContext({ viewport:{width,height}, hasTouch:mobile, isMobile:mobile, serviceWorkers:'block' });
    await context.addInitScript(({data, sentry}) => {
      window.__TGG_GEO__ = false;
      if (!localStorage.getItem('tgg-world:qa:family-house:saves:v1'))
        localStorage.setItem('tgg-world:qa:family-house:saves:v1',data);
      localStorage.setItem('tgg-world:saves:v1',sentry);
      const pad = { index:0,connected:false,mapping:'standard',id:'Xbox HUD fixture',axes:[0,0,0,0],
        buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false})) };
      window.__fireHudPad = pad;
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pad.connected?[pad]:[null]});
    }, { data:store.get(SAVE_KEY), sentry });
    try {
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
      page.setDefaultTimeout(23000);
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().press('Enter', {timeout:60000});
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState()?.canDrive, null, { timeout: 60000 });
      await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
      console.log(`FIRE_HUD_${name.toUpperCase()}_CAR_READY`);
      const hud = page.locator('.w-fire-hud');
      const prompt = hud.locator('.w-fire-road-right .w-prompt');
      await prompt.waitFor({state:'visible'});
      assert.equal(await hud.locator('.w-needs-row:visible').count(), 5);
      assert.ok(await hud.locator('.w-fire-top-left .w-objective-title').isVisible());
      assert.ok(await hud.locator('.w-fire-bottom-right .w-drive-speed').isVisible());
      assert.equal(await hud.locator('.w-touch-controls').isVisible(), mobile);
      if (name === 'tv') assert.equal(await page.locator('body').getAttribute('data-world-display'),'tv');

      const radio = page.getByRole('dialog',{name:'World Radio',exact:true});
      const activate = button => mobile ? button.tap({force:true}) : button.click();
      await activate(hud.getByRole('button',{name:/World Radio/}));
      await activate(radio.getByRole('button',{name:/808 velvet/i}));
      await activate(radio.getByRole('button',{name:'Close World Radio',exact:true}));
      await hud.getByRole('button',{name:/World Radio.*808 Velvet/}).waitFor();

      const motion = await page.evaluate(async () => {
        const world = window.__TGG_WORLD__;
        world.hud.showToast('Drift combo · 120', 12);
        const expected = {mph:'52',gear:'D4',fuel:'Fuel 73%',boost:1.5};
        world.hud.updateDrivingData({speed:23.4,fuel:73,street:{charge:1.5,boosting:true},direction:'D'});
        const value = sel => document.querySelector(sel)?.textContent;
        return { expected, actual:{mph:value('.w-drive-speed'),gear:value('.w-drive-gear'),fuel:value('.w-drive-fuel'),
          boost:document.querySelector('.w-drive-nitrous meter')?.value} };
      });
      assert.deepEqual(motion.actual, motion.expected);

      const layout = await hud.evaluate(el => {
        const rect = node => {
          const {left,right,top,bottom,width,height} = node.getBoundingClientRect();
          return {left,right,top,bottom,width,height, name:[...node.classList][0]};
        };
        const visible = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
        const select = selector => [...el.querySelectorAll(selector)].filter(visible).map(rect);
        const elements = select('.w-objective-head,.w-objective.active,.w-fire-road-left > *,.w-stats,.w-needs,.w-hud-buttons > button,.w-minimap-wrap,.w-prompt,.w-drive-telemetry');
        return {w:innerWidth,h:innerHeight,elements,touch:select('.w-stick,.w-touch-btn'),radar:rect(el.querySelector('.w-radar-face'))};
      });
      assert.ok(Math.abs(layout.radar.width-layout.radar.height)<1);
      for (const item of layout.elements) {
        assert.ok(item.left>=-1&&item.top>=-1&&item.right<=layout.w+1&&item.bottom<=layout.h+1,
          `${name}: off screen ${JSON.stringify(item)}`);
        assert.ok(item.right<=layout.w*.5 || item.left>=layout.w*.5, `${name}: crossed center ${JSON.stringify(item)}`);
        for (const touch of layout.touch) assert.ok(!overlap(touch,item), `${name}: touch overlap ${JSON.stringify([touch,item])}`);
      }
      for (let i=0;i<layout.elements.length;i++) for (let j=i+1;j<layout.elements.length;j++)
        assert.ok(!overlap(layout.elements[i],layout.elements[j]), `${name}: HUD overlap ${JSON.stringify([layout.elements[i],layout.elements[j]])}`);
      await page.screenshot({path:join(out,`fire-hud-${name}.png`)});
      console.log(`FIRE_HUD_${name.toUpperCase()}_CORNERS_PASS ${width}x${height}`);
      if (mobile) {
        await page.evaluate(()=>window.__fireHudPad.connected=true);
        await hud.locator('.w-touch-controls').waitFor({state:'hidden'});
        await page.evaluate(()=>window.__fireHudPad.connected=false);
        await hud.locator('.w-touch-controls').waitFor({state:'visible'});
      } else {
        await hud.getByRole('button',{name:'Enter full-screen driving camera view'}).click();
        await hud.locator('.w-minimap-wrap:visible').waitFor();
        await hud.locator('.w-drive-telemetry:visible').waitFor();
        await hud.getByRole('button',{name:'Exit full-screen driving camera view'}).click();
      }
      await activate(prompt.filter({hasText:/get out/i}));
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
      assert.equal(await hud.locator('.w-center-stack > .w-prompt').count(),1);
      assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),sentry);
      assert.deepEqual(errors,[]);
      console.log(`FIRE_HUD_${name.toUpperCase()}_PASS ${width}x${height}`);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
