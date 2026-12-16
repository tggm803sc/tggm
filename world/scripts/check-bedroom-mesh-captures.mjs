/** Matched bedroom desk, pack gear and mesh-budget capture. Disposable browser contexts. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [before, after, out] = process.argv.slice(2);
for(const endpoint of [before,after]) assert.match(endpoint || '', /^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out);
await mkdir(out,{recursive:true});
const camera={x:-3.91,y:1.83,z:-4.46,tx:-3.94,ty:.88,tz:-5.86};
const hours=11;
const sentinel='bedroom-desk-budget-test-regular-save-untouched';
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const evidence=[];
try {
 for(const profile of ['pc-high','mobile-low']) {
  for(const [version,entry] of [['baseline',before],['candidate',after]]) {
   const mobile=profile==='mobile-low', url=new URL(entry);
   const ctx=await browser.newContext({viewport:{width:1080,height:750},hasTouch:true,
     isMobile:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
   const page=await ctx.newPage();
   page.setDefaultTimeout(85000);
   const errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   try {
    await page.route('**/*',route=>new URL(route.request().url()).origin===url.origin ? route.continue() : route.abort());
    url.searchParams.set('mission-preview','digital-mindset');
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.evaluate(v=>localStorage.setItem('tgg-world:saves:v1',v),sentinel);
    await page.getByRole('button',{name:/^start a new life/i}).first().click();
    await page.getByLabel('Character name').first().fill('Bedroom Desk QA');
    const next=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
    await next(); await page.locator('.w-card-choice').first().click();
    await next(); await next();
    await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
    await next(); await page.getByRole('button',{name:/^start career$/i}).first().click();
    await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
    await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-family-home');
    const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
    if(await skip.isVisible()) await skip.tap();
    await page.locator('.w-prompt-label').filter({hasText:/get out of bed/i}).waitFor();
    await page.locator('.w-touch-btn.interact').tap();
    await page.waitForFunction(()=>{
      const w=window.__TGG_WORLD__;
      return w?.save?.world?.entry?.movingDay?.done?.includes('wake') && !w.session.debugBody()?.cinematic;
    });
    const stage=await page.evaluate(({profile,camera,hours})=>{
      const w=window.__TGG_WORLD__,s=w.session;
      const selected=s.applyDisplayProfile(profile,{silent:true});
      s.debugSetDay(1); s.debugSetHour(hours);
      s.enterScene('scene-family-home',{spawn:{x:-6.4,z:-3.1,heading:Math.PI/2}});
      return {selected,camera:s.debugObserve(camera)};
    },{profile,camera,hours});
    assert.equal(stage.selected,profile);
    await page.evaluate(()=>new Promise(resolve=>{
      let n=0;const tick=()=>++n>=8?resolve():requestAnimationFrame(tick);requestAnimationFrame(tick);
    }));
    const proof=await page.evaluate(()=>{
      const w=window.__TGG_WORLD__,s=w.session, g=s.graphics();
      const scene=s.debugScene();
      return {scene:s.debugPose().scene,venue:s.debugState.venue,camera:s.debugPose().camera,
        hour:s.debugState.hour,light:s.debugState.timeOfDay,weather:s.debugState.weather.label,
        profile:g.profile,render:g.render,sceneMeshes:scene.meshes,colliders:scene.colliders,
        clocks:{drawCalls:g.stats.drawCalls,triangles:g.stats.triangles},textures:g.memory.textures};
    });
    assert.equal(proof.scene,'scene-family-home');
    assert.equal(proof.profile,profile);
    assert.ok(Math.abs(proof.hour-hours)<.25);
    assert.ok(proof.render.calls>10 && proof.render.triangles>100);
    assert.deepEqual(proof.camera,{x:camera.x,y:camera.y,z:camera.z});
    const label=version+'-'+profile;
    await page.screenshot({path:join(out,label+'-in-game.png'),timeout:35000});
    const fixed=await page.evaluate(({profile,camera,hours})=>{
      const s=window.__TGG_WORLD__.session;
      // Reapply the exact tier (including shadow eligibility and post) and
      // sample a synchronous real render. The prior rolling window can differ
      // by a whole shadow pass or an adaptive downshift unrelated to this art.
      s.applyDisplayProfile(profile,{silent:true});
      s.debugSetHour(hours);
      s.debugObserve(camera);
      const pre=s.graphics();
      const photo=s.captureFrame();
      const post=s.graphics();
      return {photo,flags:{profile:pre.profile,shadows:pre.shadows,post:pre.post,
          qualityStep:pre.qualityStep,pixelRatio:pre.pixelRatio},
        render:{calls:post.render.calls-pre.render.calls,triangles:post.render.triangles-pre.render.triangles,textures:post.memory.textures}};
    },{profile,camera,hours});
    assert.ok(fixed.photo?.startsWith('data:image/png;base64,'),'actual post pipeline frame required');
    assert.ok(fixed.render.calls>10 && fixed.render.triangles>100);
    assert.equal(fixed.flags.profile,profile);
    assert.equal(fixed.flags.qualityStep,0);
    await writeFile(join(out,label+'.png'),Buffer.from(fixed.photo.split(',')[1],'base64'));
    delete fixed.photo;
    // The real action still works after staging only the approach. No direct
    // calls to Moving Day progression or save APIs.
    const stages=[
      {name:'dress',x:-7.6,z:-3.2,prompt:/get dressed/i},
      {name:'pack',x:-6.0,z:-.9,prompt:/pack the boxes/i},
      {name:'gear',x:-4.2,z:-4.4,prompt:/pack the studio gear/i},
    ];
    for(const pos of stages){
      await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI/2),pos);
      await page.locator('.w-prompt-label').filter({hasText:pos.prompt}).waitFor({timeout:21000});
      await page.locator('.w-touch-btn.interact').tap();
      await page.waitForFunction(name=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes(name),pos.name,{timeout:21000});
    }
    const movingDay=await page.evaluate(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done);
    assert.ok(['wake','dress','pack','gear'].every(id=>movingDay.includes(id)));
    assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),sentinel);
    assert.deepEqual(errors,[]);
    evidence.push({version,profile,emulatedMobile:mobile,exactLens:stage.camera,proof,fixed,movingDay,filename:label+'.png'});
    console.log('BEDROOM FRAME '+JSON.stringify(evidence.at(-1)));
   } finally {await ctx.close();}
  }
 }
 const budgets=[];
 for(const profile of ['pc-high','mobile-low']){
   const a=evidence.find(x=>x.profile===profile&&x.version==='baseline');
   const b=evidence.find(x=>x.profile===profile&&x.version==='candidate');
   assert.deepEqual(a.exactLens,b.exactLens);
   assert.equal(a.proof.colliders,b.proof.colliders);
   assert.deepEqual(a.movingDay,b.movingDay);
   assert.equal(a.proof.light,b.proof.light);
   assert.equal(a.proof.weather,b.proof.weather);
   assert.deepEqual(a.fixed.flags,b.fixed.flags);
   const cost={profile,flags:a.fixed.flags,draws:[a.fixed.render.calls,b.fixed.render.calls],
     triangles:[a.fixed.render.triangles,b.fixed.render.triangles],textures:[a.fixed.render.textures,b.fixed.render.textures]};
   budgets.push(cost);
 }
 await writeFile(join(out,'bedroom-mesh-receipt.json'),JSON.stringify({baseline:process.env.BEDROOM_BASE,candidate:process.env.BEDROOM_HEAD,
   browser:browser.version(),staged:true,notPhysical:true,staticArtOnly:true,budgets,evidence},null,2)+'\n');
 for(const b of budgets){
   assert.ok(b.draws[1]<=b.draws[0],JSON.stringify(b));
   assert.ok(b.triangles[1]<=b.triangles[0],JSON.stringify(b));
   assert.ok(b.textures[1]<=b.textures[0],JSON.stringify(b));
 }
} finally {await browser.close();}
