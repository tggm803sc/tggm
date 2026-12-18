/** Real Chromium proof from a disposable loopback Continue save. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { readActivities, writeActivities } from '../src/world/life/city-activities.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address, out = '../.proof/evidence', only] = process.argv.slice(2);
const url = new URL(address);
assert.equal(url.protocol, 'http:');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname), 'Use only a disposable localhost QA build.');
assert.ok(!only || ['desktop','tv','touch','wide-touch'].includes(only));
await mkdir(out, { recursive: true });
const untouched = 'the original career must stay untouched';
const fixtures = [
  ['desktop', 1280, 720, false], ['tv', 1920, 1080, false],
  ['touch', 390, 844, true], ['wide-touch', 900, 510, true],
];
const browser = await chromium.launch({ executablePath:process.env.TGG_CHROME, args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
] });

try {
  for (const [name, width, height, mobile] of fixtures) {
    if (only && only !== name) continue;
    const wantsTouch = mobile && width < 900;
    const career = skipMovingDay(createCareerSave({ profile:{ id:'console-hud-qa', name:'Jordan', careerId:'producer', cash:1250 } }).save).save;
    const sample = writeActivities(career, { stats:{ ...readActivities(career).stats, hunger:0, energy:28, hygiene:72, social:46, inspiration:95 } }, 'hud-qa');
    // Explicitly enable the old touch toggle even on fine-pointer fixtures.
    // It must not restore circles to a desktop or TV HUD.
    sample.settings = { ...sample.settings, sound:false, touchControls:true, displayProfile:name === 'tv' ? 'tv' : 'performance' };
    const save = withWorldPosition(sample, { version:1, sceneId:'scene-family-home', mode:'foot',
      player:{x:-6.72,z:2.43,y:0,heading:Math.PI}, vehicle:null, seatId:null });
    const store = new Map();
    assert.ok(writeSave(save, { getItem:k=>store.get(k)??null, setItem:(k,v)=>store.set(k,v) }).ok);
    const context = await browser.newContext({ viewport:{width,height}, isMobile:name === 'touch', hasTouch:mobile,
      serviceWorkers:'block', storageState:{ cookies:[], origins:[{ origin:url.origin, localStorage:[
        { name:'tgg-world:qa:family-house:saves:v1', value:store.get(SAVE_KEY) },
        { name:'tgg-world:saves:v1', value:untouched },
      ] }] } });
    try {
      const errors = [];
      const page = await context.newPage();
      page.setDefaultTimeout(65000);
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        window.__TGG_GEO__ = false;
        const pad = { index:0, connected:false, mapping:'standard', id:'Xbox console HUD fixture', axes:[0,0,0,0],
          buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false})) };
        window.__hudQaPad = pad;
        Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pad.connected?[pad]:[null]});
      });
      await page.goto(url.href, { waitUntil:'domcontentloaded' });
      await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().press('Enter');
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-family-home');
      await page.evaluate(()=>{ window.__TGG_WORLD__.session.applyProfile('mobile-low'); window.__TGG_WORLD__.session.skipCinematic?.(); });
      const hud = page.locator('.w-hud');
      const rings = hud.locator('.w-needs-row');
      await rings.first().waitFor({state:'visible'});
      assert.equal(await rings.count(), 5);
      const geometry = await hud.evaluate(hud => {
        const box = el => el.getBoundingClientRect();
        const stats = box(hud.querySelector('.w-stats'));
        const needs = box(hud.querySelector('.w-needs'));
        const boxes = [...hud.querySelectorAll('.w-needs-row')].map(box);
        return { stacked:needs.top>=stats.bottom && Math.abs(needs.right-stats.right)<=1,
          line:boxes.every(rect=>Math.abs(rect.top-boxes[0].top)<1),
          compact:needs.width<260&&needs.height<45,
          noParagraphs:!hud.querySelector('.w-needs p,.w-needs-heading,.w-needs-value'),
          noOverlap:[...hud.querySelectorAll('.w-hud-buttons button,.w-decorate-house,.w-spectrum-status')].every(el=>{
            const b=box(el);
            return !b.width||!b.height||getComputedStyle(el).visibility==='hidden'||
              needs.right<=b.left||b.right<=needs.left||needs.bottom<=b.top||b.bottom<=needs.top;
          }),
          values:[...hud.querySelectorAll('.w-needs meter')].map(m=>[m.getAttribute('aria-label'),m.value]) };
      });
      assert.ok(geometry.stacked&&geometry.line&&geometry.compact&&geometry.noParagraphs&&geometry.noOverlap,
        JSON.stringify({name,geometry}));
      assert.deepEqual(geometry.values,[['Hunger',0],['Energy',28],['Hygiene',72],['Social',46],['Inspiration',95]]);
      const touch = hud.locator('.w-touch-controls');
      await touch.waitFor({state:wantsTouch?'visible':'hidden'});
      if (name === 'wide-touch') {
        assert.ok(await page.evaluate(()=>matchMedia('(pointer: coarse)').matches && innerWidth===900));
        assert.ok(!await hud.evaluate(el=>el.classList.contains('w-hud--touch')));
        await page.setViewportSize({width:899,height});
        await touch.waitFor({state:'visible'});
        await page.setViewportSize({width,height});
        await touch.waitFor({state:'hidden'});
      }
      if (wantsTouch) {
        await page.evaluate(()=>window.__hudQaPad.connected=true);
        await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
        await touch.waitFor({state:'hidden'});
        assert.ok(!await hud.evaluate(el=>el.classList.contains('w-hud--touch')));
        await page.evaluate(()=>window.__hudQaPad.connected=false);
        await page.waitForFunction(()=>!document.body.classList.contains('w-controller'));
        await touch.waitFor({state:'visible'});
        assert.ok(await hud.getByRole('button',{name:'ACT',exact:true}).isVisible());
      }
      assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')), untouched);
      assert.deepEqual(errors,[]);
      await page.screenshot({path:join(out,`console-hud-${name}.png`)});
      console.log(`CONSOLE_HUD_${name.toUpperCase()}_PASS ${width}x${height}`);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
