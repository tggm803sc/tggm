/** Full Photo Mode entry and PNG capture against disposable career storage. */
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry, out, only] = process.argv.slice(2);
const url = new URL(entry);
assert.equal(url.protocol, 'http:');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
assert.equal(process.env.VITE_TGG_FAMILY_HOUSE_QA, '1', 'Use isolated QA storage.');
if (out) await mkdir(out, { recursive:true });
const browser = await chromium.launch({ executablePath:process.env.TGG_CHROME || undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  for (const mobile of only === 'portrait' ? [true] : only === 'desktop' ? [false] : [false,true]) {
    const kind = mobile ? 'portrait' : 'desktop';
    const context = await browser.newContext({
      viewport:mobile ? { width:390,height:844 } : { width:1024,height:680 },
      isMobile:mobile, hasTouch:mobile, acceptDownloads:true, serviceWorkers:'block',
    });
    try {
      const raw = createCareerSave({ profile:{ id:'photo-qa', name:'Photo QA', careerId:'music-producer', cash:3000 } }).save;
      raw.world.entry = { ...raw.world.entry, stage:'chester', starterGaragePending:false };
      raw.settings = { ...raw.settings, displayProfile:mobile?'mobile':'desktop', touchControls:mobile, profile:'mobile-low', sound:false };
      const save = withWorldPosition(raw, {
        version:1,sceneId:'scene-family-home',mode:'foot',player:{x:-1,z:4.55,y:0,heading:Math.PI},vehicle:null,seatId:null,
      });
      const store = new Map();
      assert.ok(writeSave(save,{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}).ok);
      await context.addInitScript(({ record }) => {
        localStorage.setItem('tgg-world:saves:v1','original save sentinel');
        if (!localStorage.getItem('tgg-world:qa:family-house:saves:v1')) {
          localStorage.setItem('tgg-world:qa:family-house:saves:v1',record);
        }
      }, { record:store.get(SAVE_KEY) });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));
      page.setDefaultTimeout(100000);
      const action = btn => mobile ? btn.tap() : btn.click();
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await action(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
      console.log('PHOTO_WORLD_CONTINUE',kind);
      await page.locator('#world-loading').waitFor({state:'detached'});
      const initial = await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
      const pause = page.getByRole('dialog',{name:'Paused',exact:true});
      if (mobile) await action(page.getByRole('button',{name:'Pause',exact:true}).first());
      else await page.keyboard.press('Escape');
      await pause.waitFor();
      await action(pause.locator('.tgg-pause-item').filter({hasText:'Photo mode'}).first());
      const photo = page.getByRole('dialog',{name:'Photo Mode',exact:true});
      await photo.waitFor();
      console.log('PHOTO_PAUSE_ENTRY',kind);
      await action(photo.locator('summary'));
      assert.equal(await photo.getByRole('checkbox',{name:'Depth of field'}).isDisabled(),true);
      assert.match(await photo.locator('.w-photo-lens-status').textContent(), /Photos stay sharp/);
      const startCamera = await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().camera);
      await action(photo.getByRole('button',{name:'Orbit right'}));
      await page.waitForFunction(start=>{
        const camera = window.__TGG_WORLD__.session.debugPose().camera;
        return Math.hypot(camera.x-start.x,camera.z-start.z) > .08;
      },startCamera);
      await action(photo.getByRole('button',{name:'Zoom in'}));
      await action(photo.getByRole('button',{name:'Blue Hour'}));
      assert.equal(await photo.getByRole('button',{name:'Blue Hour'}).getAttribute('aria-pressed'),'true');
      assert.equal(await photo.locator('[data-action="capture"]').isVisible(),true);
      assert.equal(await photo.evaluate(el=>el.scrollWidth <= window.innerWidth+1),true);
      if (out) await page.screenshot({path:`${out}/${kind}-photo-mode.png`,animations:'disabled'});
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        action(photo.locator('[data-action="capture"]')),
      ]);
      assert.match(download.suggestedFilename(), /^tgg-world-.+\.png$/);
      const png = await readFile(await download.path());
      assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      assert.ok(png.length > 5000, 'A very small PNG is a blank or placeholder capture');
      const colors = await page.evaluate(async (data)=>{
        const image = new Image();
        image.src = 'data:image/png;base64,'+data;
        await image.decode();
        const mini = document.createElement('canvas'); mini.width=16; mini.height=16;
        const ctx = mini.getContext('2d'); ctx.drawImage(image,0,0,16,16);
        const colorBytes = ctx.getImageData(0,0,16,16).data;
        return new Set(Array.from({length:256},(_,i)=> colorBytes[i*4] + ':' + colorBytes[i*4+1] + ':' + colorBytes[i*4+2])).size;
      },png.toString('base64'));
      assert.ok(colors > 18,'The captured photograph must contain real scene pixels.');
      if (out) await download.saveAs(`${out}/${kind}-photo.png`);
      if (mobile) await action(photo.locator('[data-action="exit"]'));
      else await page.keyboard.press('Escape');
      await photo.waitFor({state:'detached'});
      assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.photoMode),false);
      const end = await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
      assert.equal(end.scene,initial.scene);
      assert.deepEqual(end.player,initial.player);
      assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'original save sentinel');
      assert.deepEqual(errors,[]);
      console.log('PHOTO_MODE_PASS',kind,JSON.stringify({colors,pngBytes:png.length,scene:end.scene}));
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
