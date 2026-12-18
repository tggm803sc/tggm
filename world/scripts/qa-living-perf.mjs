/** Matched Mobile Low renderer measurements and staged sightlines, not a physical-device or driving proof. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [url, prefix, out, mode] = process.argv.slice(2);
const visualOnly = mode === "visual";
assert(url && prefix && out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.TGG_CHROMIUM_BIN || undefined, args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const expectedOrigin=new URL(url).origin;
  assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
  const seed=createCareerSave({profile:{id:'living-qa',name:'Jordan QA',cash:80,careerId:'producer'}}).save;
  const save={...seed,world:{...seed.world,entry:{...seed.world.entry,stage:'chester',starterGaragePending:false}}};
  const pose={version:1,sceneId:'scene-neighborhood',mode:'foot',
    player:{x:5,y:.06,z:10,heading:0},vehicle:{id:'family-sedan',x:13,z:4,heading:0},seatId:null};
  const memory=new Map();
  assert.ok(writeSave(withWorldPosition(save,pose),{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}).ok);
  const marker='regular career untouched';
  const page=await browser.newPage({viewport:{width:854,height:480},deviceScaleFactor:1,hasTouch:true,reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:expectedOrigin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},
      {name:SAVE_KEY,value:marker}
    ]}]}});
  page.setDefaultTimeout(55000);
  const errors=[];
  page.on('pageerror', error=>errors.push(error.message));
  page.on('console', message=>{
    if(/webglprogram|shader error/i.test(message.text()))errors.push(message.text());
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-neighborhood');
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible())await skip.dispatchEvent('click');
  const shots = visualOnly ? [
    {name:'studio-glazing',scene:'scene-venue-studio-808',spawn:{x:6.4,z:2.7},hour:15.4,
      pose:{x:6.4,y:1.72,z:6.18,tx:6.4,ty:1.45,tz:15}},
    {name:'diner-glazing',scene:'scene-venue-meridian-diner',spawn:{x:6.4,z:2.7},hour:15.4,
      pose:{x:6.4,y:1.72,z:6.18,tx:6.4,ty:1.45,tz:15}},
    {name:'i77-horizon',scene:'scene-corridor',spawn:{x:2.6,z:833.5},hour:18.25,
      pose:{x:2.6,y:2.08,z:835,tx:7,ty:6,tz:884}},
  ] : [
    { name:'chester-window', scene:'scene-family-home', spawn:{x:1.2,z:4.6}, hour:17.4,
      pose:{x:1.2,y:1.55,z:4.6,tx:2.7,ty:1.7,tz:15} },
    { name:'chester-outside', scene:'scene-neighborhood', spawn:{x:5,z:10}, hour:17.4,
      pose:{x:5,y:1.67,z:10,tx:13,ty:1.9,tz:27} },
    { name:'studio-window', scene:'scene-venue-studio-808', spawn:{x:6.4,z:4.2}, hour:17.4,
      pose:{x:6.4,y:1.52,z:4.2,tx:6.3,ty:1.6,tz:15} },
    { name:'i77-dusk', scene:'scene-corridor', spawn:{x:2.6,z:835}, hour:18.25,
      pose:{x:2.6,y:2.08,z:835,tx:7,ty:6,tz:884} },
    { name:'i77-night', scene:'scene-corridor', spawn:{x:2.6,z:835}, hour:21.2,
      pose:{x:2.6,y:2.08,z:835,tx:7,ty:6,tz:884} },
  ];
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low', {silent:true})), 'mobile-low');
  const nextFrames = (page, total) => page.evaluate((total)=>new Promise(resolve=>{
    let count=0; const step=()=> ++count===total ? resolve() : requestAnimationFrame(step);requestAnimationFrame(step);
  }),total);
  const results=[];
  for(const {name,scene,spawn,hour,pose} of shots){
    await page.evaluate(({scene,spawn,hour,pose})=>{
      const s=window.__TGG_WORLD__.session;
      s.enterScene(scene,{spawn:{y:.06,heading:0,speed:0,...spawn}});
      s.debugSetHour(hour);
      s.debugObserve(pose);
    }, {scene,spawn,hour,pose});
    await page.waitForFunction(scene=>window.__TGG_WORLD__.perf()?.scene===scene,scene);
    await page.waitForTimeout(1200);
    if (visualOnly) {
      await nextFrames(page,6);
      await page.evaluate(()=>window.__TGG_WORLD__.session.debugResetFrames());
      await page.waitForFunction(()=>window.__TGG_WORLD__.perf()?.frames>=12);
      const {pacing,perf}=await page.evaluate(()=>({pacing:window.__TGG_WORLD__.perf(),
        perf:window.__TGG_WORLD__.session.graphics().render}));
      results.push({name,scene,spawn,pose,hour,drawCalls:perf.calls,triangles:perf.triangles,...pacing});
      await page.screenshot({path:join(out,prefix+'-'+name+'-a.png')});
      if(scene.startsWith('scene-venue-')){
        await nextFrames(page,6);
        await page.screenshot({path:join(out,prefix+'-'+name+'-b.png')});
      }
      console.log("captured",name);
      continue;
    }
    await nextFrames(page,16);
    await page.evaluate(()=>window.__TGG_WORLD__.session.debugResetFrames());
    await nextFrames(page,36);
    console.log("measuring",name);
    const {perf,pacing}=await page.evaluate(()=>({
      perf:window.__TGG_WORLD__.session.graphics().render,
      pacing:window.__TGG_WORLD__.perf()
    }));
    assert.ok(pacing.frames>=28,JSON.stringify({scene,pacing}));
    assert.ok(perf.calls>10,JSON.stringify({scene,perf}));
    await page.screenshot({path:join(out,prefix+'-'+name+'.png')});
    results.push({name,scene,spawn,pose,hour,drawCalls:perf.calls,triangles:perf.triangles,...pacing});
  }
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),marker);
  await writeFile(join(out,prefix+'.json'),JSON.stringify({staged:true,profile:'mobile-low',renderer:'SwiftShader',results},null,2));
  console.log(JSON.stringify(results));
} finally { await browser.close(); }
