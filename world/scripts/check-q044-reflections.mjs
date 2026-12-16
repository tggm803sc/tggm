/** Read-only visual QA against a locally served World build and a disposable career. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [target, out] = process.argv.slice(2);
assert.match(target || '', /^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out, 'evidence directory required');
const world = new URL(target);
await mkdir(out, {recursive:true});
const browser = await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:1120,height:740},serviceWorkers:'block'});
  page.setDefaultTimeout(65000);
  const errors=[];
  page.on('pageerror', error=>errors.push(error.message));
  await page.route('**/*',route=>new URL(route.request().url()).origin===world.origin ? route.continue() : route.abort());
  await page.goto(world.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Q044 Reflection QA');
  const next=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next(); await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await next();
  await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState?.sceneId==='scene-family-home',null,{timeout:90000});

  const evidence=[];
  async function capture(id,scene,pose,mode) {
    const stage=await page.evaluate(({scene,pose,mode})=>{
      const w=window.__TGG_WORLD__, s=w.session;
      if(s.debugState.sceneId!==scene) s.enterScene(scene);
      if(scene==='scene-corridor'){
        s.debugSetVan(29.4,165,Math.PI);
        s.debugTeleport(33.6,164,Math.PI);
      }else s.debugTeleport(-5.3,4.1,0);
      const ranges={dry:{rainMax:.035,wetMax:.10},wet:{rainMin:.25,wetMin:.65}};
      let weather=null,day=null;
      for(let d=1;d<=120;d++){
        s.debugSetDay(d); s.debugSetHour(16);
        const now=s.debugState.weather;
        const r=ranges[mode];
        if((!r || ((r.rainMax==null || now.rain<=r.rainMax) &&
             (r.wetMax==null || now.wetness<=r.wetMax) &&
             (r.rainMin==null || now.rain>=r.rainMin) &&
             (r.wetMin==null || now.wetness>=r.wetMin))) && now){weather=now;day=d;break;}
      }
      if(!weather)throw new Error('No deterministic weather control for '+mode);
      return {scene:s.debugState.sceneId,day,weather,camera:s.debugObserve(pose)};
    },{scene,pose,mode});
    assert.equal(stage.scene,scene);
    await page.evaluate(()=>new Promise(resolve=>{
      let n=0;const step=()=>++n>=8?resolve():requestAnimationFrame(step);requestAnimationFrame(step);
    }));
    const live=await page.evaluate(()=>{
      const w=window.__TGG_WORLD__;
      return {pose:w.pose(),graphics:w.graphics(),weather:w.session.debugState.weather,
        canvas:[...document.querySelectorAll('canvas')].map(c=>[c.width,c.height])};
    });
    assert.equal(live.pose.scene,scene);
    assert.ok(live.canvas.some(([w,h])=>w>300 && h>220),'game must have a real-sized canvas');
    const image=id+'.png';
    await page.screenshot({path:join(out,image),timeout:35000});
    const result={id,image,...stage,...live};
    evidence.push(result);
    console.log('Q044 FRAME '+JSON.stringify({id,scene,day:stage.day,weather:live.weather,camera:live.pose.camera,canvas:live.canvas}));
    return result;
  }

  const road={x:33.2,y:2.08,z:160.0,tx:27.1,ty:.65,tz:170.1};
  const floor={x:-5.3,y:1.65,z:4.1,tx:-3.45,ty:.20,tz:6.6};
  const wood=await capture('chester-living-floor','scene-family-home',floor,'dry');
  const dry=await capture('horizon-and-road-dry','scene-corridor',road,'dry');
  const wet=await capture('horizon-and-road-wet','scene-corridor',road,'wet');
  assert.deepEqual(dry.camera,wet.camera,'road and car shots must use the exact same camera');
  assert.ok(dry.weather.wetness<=.10&&wet.weather.wetness>=.65,'actual scene wetness must separate the captures');
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'q044-evidence.json'),JSON.stringify({
    stage:'matched frames, inspection still required',visualOnly:true,physicalDevice:false,reflectionsVerified:false,
    source:process.env.TGG_CAPTURE_SHA || null,browser:browser.version(),frames:[wood,dry,wet]
  },null,2)+'\n');
}finally{await browser.close();}
