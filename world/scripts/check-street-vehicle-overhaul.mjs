/** Real keyboard and virtual-phone controls on a disposable World career.
 * One staged starting pose isolates the gestures; continuous opening routes
 * are covered separately by the existing no-teleport acceptance scripts. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';

const url = new URL(process.argv[2]);
assert.ok(url.protocol === 'http:' && ['127.0.0.1','localhost'].includes(url.hostname));
const out = process.argv[3];
if (out) await mkdir(out,{recursive:true});
const browser = await chromium.launch({ executablePath: process.env.TGG_CHROME || undefined,
  args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  for (const mobile of process.argv[4] === 'portrait' ? [true] : [false,true]) {
    const mode = mobile ? 'portrait' : 'desktop';
    const context = await browser.newContext({ viewport: mobile ? {width:390,height:844} : {width:760,height:490},
      isMobile:mobile,hasTouch:mobile,reducedMotion:mobile?'reduce':'no-preference',serviceWorkers:'block' });
    const { save } = createCareerSave({ stage:'corridor', profile:{
      id:'street-'+mode,name:'Street QA',careerId:'music-producer',cash:900,avatar:defaultAvatarConfig(),
    }});
    save.world.entry.starterGaragePending = false;
    save.world.hour = 21;
    save.settings = {...save.settings,displayProfile:mobile?'mobile':'desktop',
      profile:mobile?'mobile-low':'pc-high',touchControls:mobile,reducedMotion:mobile,realisticLighting:true};
    save.world.position = {version:1,sceneId:'scene-corridor',mode:'vehicle',
      player:{x:2.6,z:144,y:0,heading:0}, vehicle:{id:'family-sedan',x:2.6,z:144,y:0,heading:0},seatId:'driver'};
    const local = new Map();
    const result = writeSave(save,{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)});
    assert.ok(result.ok,result.message);
    await context.addInitScript(({key,value})=>{if(!localStorage.getItem(key))localStorage.setItem(key,value);},
      {key:SAVE_KEY,value:local.get(SAVE_KEY)});
    const page = await context.newPage();
    page.setDefaultTimeout(105000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    const wait = fn=>page.waitForFunction(fn,null,{timeout:105000});
    const drive = ()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
    try {
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      const proceed=page.getByRole('button',{name:/^Continue\b/i}).first();
      // Use the same stable menu activation for both fixtures; the actual
      // driving gestures below use keyboard and raw multi-touch respectively.
      await proceed.press('Enter',{noWaitAfter:true});
      await wait(()=>window.__TGG_WORLD__?.session?.debugDriveState().canDrive);
      await page.locator('#world-loading').waitFor({state:'detached'});
      assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.sceneName),'corridor');
      console.log('STREET_DRIVER_READY',mode,JSON.stringify(await drive()));
      if(mobile) {
        const button = page.getByRole('button',{name:'Hold nitrous boost',exact:true});
        await button.waitFor();
        const {x,y,width,height}=await button.boundingBox();
        const cdp=await context.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2}]});
        await wait(()=>window.__TGG_WORLD__.session.debugDriveState().street?.boosting===true);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      } else {
        await page.keyboard.down('w');
        await page.keyboard.down('Shift');
        await wait(()=>window.__TGG_WORLD__.session.debugDriveState().street?.boosting===true);
        await page.keyboard.up('Shift');
        await wait(()=>window.__TGG_WORLD__.session.debugDriveState().speed>=9);
        const before=await drive();
        await page.keyboard.down('Space');
        await page.keyboard.down('d');
        await wait(()=>window.__TGG_WORLD__.session.debugDriveState().street?.drift>.18);
        const inDrift=await drive();
        assert.ok(Math.abs(inDrift.street.slip)>0.01);
        assert.ok(Math.hypot(inDrift.x-before.x,inDrift.z-before.z)<9);
        await page.keyboard.up('d');
        await page.keyboard.up('Space');
        await page.keyboard.up('w');
      }
      const driven = await drive();
      assert.ok(driven.street?.charge<2.3,'driving used some boost charge');
      await wait(()=>window.__TGG_WORLD__.session.debugDriveState().street?.boosting===false);
      if(out) await page.screenshot({path:`${out}/street-${mode}.png`});
      assert.deepEqual(errors,[]);
      console.log('STREET_VEHICLE_PROOF',mode,JSON.stringify(driven));
    } catch (error) {
      const state = await page.evaluate(() => ({
        scene:window.__TGG_WORLD__?.session?.sceneName, drive:window.__TGG_WORLD__?.session?.debugDriveState(),
        status:document.querySelector('#world-loading')?.dataset.stage ?? null,
        body:document.body.innerText.slice(0,350),
      })).catch(()=>null);
      console.error('STREET_VEHICLE_FAILURE',mode,JSON.stringify({state,errors}));
      if(out) await page.screenshot({path:`${out}/failure-${mode}.png`}).catch(()=>{});
      throw error;
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
